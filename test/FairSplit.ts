import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { setup, usd } from './harness.js';

void describe('FairSplit', async function () {
  const { fhevm, viem, wallets, split, takeId, join, run, charge, check } = await setup();

  void it('trip from the pitch: 1200 USD, one friend can give 80, another 150', async function () {
    const got = await check(usd(1200), [80, 150, 300, 400, 500, 1000].map(usd));
    assert.deepEqual(got.charges, [80, 150, 242.5, 242.5, 242.5, 242.5].map(usd));
  });

  const cases: [string, number, number[]][] = [
    ['everyone can afford the equal share', usd(1200), [200, 200, 300, 400, 500, 600].map(usd)],
    ['exactly enough, everyone gives the maximum', usd(1200), [50, 100, 150, 200, 300, 400].map(usd)],
    ['one unit short: nobody pays', usd(1200) + 1, [50, 100, 150, 200, 300, 400].map(usd)],
    ['someone gives zero', usd(1200), [0, 300, 300, 300, 300, 300].map(usd)],
    ['one person carries everything', usd(1200), [0, 0, 0, 0, 0, 1200].map(usd)],
    ['all zeros', usd(1200), [0, 0, 0, 0, 0, 0]],
    ['maximums far above the target', usd(1200), Array<number>(6).fill(4_294_967_295)],
    ['largest target for six', Math.floor(4_294_967_295 / 6), Array<number>(6).fill(4_294_967_295)],
    ['does not divide evenly', usd(100) + 1, [7, 13, 40, 40, 40, 40].map(usd)],
    ['order of joining does not matter', usd(1200), [1000, 80, 500, 300, 150, 400].map(usd)],
    ['target of one unit', 1, [0, 0, 1, 0, 0, 5]],
  ];
  for (const [name, target, maximums] of cases) {
    void it(name, async function () {
      await check(target, maximums);
    });
  }

  void it('cost is the same whatever the amounts are', async function () {
    const a = await run(usd(1200), [80, 150, 300, 400, 500, 1000].map(usd));
    const b = await run(usd(1200), [0, 0, 0, 0, 0, 0]);
    assert.equal(a.globalHCU, b.globalHCU);
    assert.equal(a.maxHCUDepth, b.maxHCUDepth);
  });

  void it('nobody else can read a charge or a maximum', async function () {
    const { id } = await run(usd(300), [50, 200, 200].map(usd));
    await assert.rejects(charge(id, 0, 1));
    const euint32 = await split.read.maximumOf([id, wallets[0].account.address]);
    await assert.rejects(
      fhevm.helpers.decryptUint32({ euint32, contractAddress: split.address, userAddress: wallets[1].account.address }),
    );
    await assert.rejects(fhevm.helpers.decryptPublicUint32({ euint32 }));
  });

  void it('rejects double joining, extra members, early and repeated settling', async function () {
    const id = takeId();
    await split.write.open([usd(300), 3]);
    await join(id, 0, usd(100));
    await assert.rejects(join(id, 0, usd(100)), /AlreadyJoined/);
    await assert.rejects(split.write.settle([id]), /NotReady/);
    await join(id, 1, usd(100));
    await join(id, 2, usd(100));
    await assert.rejects(join(id, 3, usd(100)), /RoundFull/);
    await split.write.settle([id]);
    await assert.rejects(split.write.settle([id]), /AlreadySettled/);
    await assert.rejects(split.write.open([usd(300), 2]), /BadSize/);
    await assert.rejects(split.write.open([0, 3]), /BadTarget/);
  });

  void it('load by group size', async function () {
    const rows = [];
    for (let size = 3; size <= 10; size++) {
      const r = await check(usd(1200), Array.from({ length: size }, (_, i) => usd(1200 - 100 * i)));
      rows.push({
        people: size,
        'total, M': +(r.globalHCU / 1e6).toFixed(2),
        'of 20M, %': Math.round(r.globalHCU / 2e5),
        'chain, M': +(r.maxHCUDepth / 1e6).toFixed(2),
        'of 5M, %': Math.round(r.maxHCUDepth / 5e4),
        gas: Number(r.gas),
      });
      assert.ok(r.globalHCU <= 20_000_000 && r.maxHCUDepth <= 5_000_000);
    }
    console.table(rows);
  });

  void it('the local network really enforces both limits', async function () {
    const probe = await viem.deployContract('LimitProbe');
    await probe.write.chain([39n]); // 39 * 125k = 4.875M
    await assert.rejects(probe.write.chain([41n]), /DepthLimitExceeded/);
    await probe.write.wide([155n]); // 155 * 125k = 19.375M
    await assert.rejects(probe.write.wide([165n]), /TransactionLimitExceeded/);
  });
});
