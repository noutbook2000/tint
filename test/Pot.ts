import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';

import { joinData, newSecret, openNote, readSecret, sealNote, signSeat } from '../site/src/invite.js';
import { usd } from './harness.js';
import { reference } from './reference.js';

type Link = NonNullable<ReturnType<typeof readSecret>>;

void describe('Pot, with a confidential token', async function () {
  const { fhevm, viem } = await network.create();
  const wallets = await viem.getWalletClients();
  const usdc = await viem.deployContract('LocalUSDC');
  const token = await viem.deployContract('LocalConfidentialUSDC', [usdc.address]);
  const pot = await viem.deployContract('Pot', [token.address]);
  const address = (i: number) => wallets[i].account.address;
  const recipient = 15;
  const start = 5_000_000_000n; // 5000 USD
  const newLink = () => readSecret(newSecret())!;

  async function balance(who: number) {
    const euint64 = await token.read.confidentialBalanceOf([address(who)]);
    if (BigInt(euint64) === 0n) return 0n;
    return fhevm.helpers.decryptUint64({ euint64, contractAddress: token.address, userAddress: address(who) });
  }

  async function open(target: number, seats: number, title = 'Trip') {
    const link = newLink();
    await pot.write.open([link.key, address(recipient), target, seats, await sealNote(link, title)]);
    return link;
  }

  async function join(link: Link, who: number, tokens: bigint, change: { signedFor?: number; with?: Link; pot?: `0x${string}`; chainId?: number; name?: string } = {}) {
    const e = await fhevm.helpers.encryptUint64({
      value: tokens,
      contractAddress: token.address,
      userAddress: address(who),
    });
    const signature = await signSeat(change.with ?? link, {
      chainId: change.chainId ?? 31337,
      pot: change.pot ?? pot.address,
      who: address(change.signedFor ?? who),
    });
    const data = joinData(link.key, signature, await sealNote(link, change.name ?? `Friend ${who}`));
    return token.write.confidentialTransferAndCall([pot.address, e.externalEuint64, e.inputProof, data], {
      account: wallets[who].account,
    });
  }

  async function load(hash: `0x${string}`) {
    const { globalHCU, maxHCUDepth } = await fhevm.computeTransactionHCU(hash);
    assert.ok(globalHCU <= 20_000_000 && maxHCUDepth <= 5_000_000);
    return `${(globalHCU / 1e6).toFixed(2)} / ${(maxHCUDepth / 1e6).toFixed(2)}`;
  }

  const enoughOf = async (link: Link) =>
    fhevm.helpers.decryptPublicBool({ ebool: (await pot.read.roundOf([link.key]))[0].enough });

  async function run(target: number, deposits: bigint[], seats = deposits.length) {
    await token.write.deal([address(recipient), 1n]);
    const before = [];
    for (let i = 0; i < deposits.length; i++) {
      await token.write.deal([address(i), start]);
      before.push(await balance(i));
    }
    const recipientBefore = await balance(recipient);
    const link = await open(target, seats);
    let joined: `0x${string}` = '0x';
    for (let i = 0; i < deposits.length; i++) joined = await join(link, i, deposits[i]);
    const settled = await pot.write.settle([link.key]);
    const paid = await pot.write.payOut([link.key], { account: wallets[14].account });

    const spent = [];
    for (let i = 0; i < deposits.length; i++) spent.push(before[i] - (await balance(i)));
    const received = (await balance(recipient)) - recipientBefore;
    const enough = await enoughOf(link);
    const want = reference(target, deposits.map((d) => Number(d / 100n)));
    assert.equal(enough, want.enough);
    assert.deepEqual(spent, want.charges.map((c) => BigInt(c) * 100n));
    assert.equal(received, spent.reduce((s, x) => s + x, 0n), 'no money appears or disappears');
    if (enough) assert.ok(received >= BigInt(target) * 100n);
    return { link, enough, spent, received, joined, settled, paid };
  }

  const dollars = (list: number[]) => list.map((x) => BigInt(Math.round(x * 1_000_000)));

  void it('collects 1200 USD from six friends and returns the rest', async function () {
    const r = await run(usd(1200), dollars([80, 150, 300, 400, 500, 1000]));
    assert.deepEqual(r.spent, dollars([80, 150, 242.5, 242.5, 242.5, 242.5]));
    assert.equal(r.received, 1_200_000_000n);
  });

  void it('shows a member only their own amounts, and strangers nothing', async function () {
    const { link } = await run(usd(1200), dollars([80, 150, 300, 400, 500, 1000]));
    const [deposit, maximum, charge] = await pot.read.amountsOf([link.key, address(0)]);
    const read = (euint32: `0x${string}`, who: number) =>
      fhevm.helpers.decryptUint32({ euint32, contractAddress: pot.address, userAddress: address(who) });
    assert.equal(await read(charge, 0), usd(80));
    assert.equal(await read(maximum, 0), usd(80));
    for (const who of [1, 5, 14, recipient]) {
      await assert.rejects(read(charge, who));
      await assert.rejects(read(maximum, who));
    }
    await assert.rejects(fhevm.helpers.decryptPublicUint32({ euint32: charge }));
    await assert.rejects(fhevm.helpers.decryptPublicUint64({ euint64: deposit }));
  });

  void it('returns everything when the maximums do not reach the target', async function () {
    const r = await run(usd(1200), dollars([80, 100, 100, 150, 200, 300]));
    assert.equal(r.enough, false);
    assert.deepEqual(r.spent, dollars([0, 0, 0, 0, 0, 0]));
  });

  void it('returns amounts finer than one unit', async function () {
    await run(usd(1200), [80_000_099n, 150_000_001n, 300_000_050n, 400_000_000n, 500_000_000n, 999_999_999n]);
  });

  void it('does not wait for a friend who never comes', async function () {
    const r = await run(usd(300), dollars([50, 200, 200]), 5);
    assert.deepEqual(r.spent, dollars([50, 125, 125]));
  });

  void it('a transfer above the balance counts as zero', async function () {
    const link = await open(usd(300), 3);
    await token.write.deal([address(0), 1_000_000n]);
    const had = await balance(0);
    await join(link, 0, had + 1n);
    assert.equal(await balance(0), had);
    const [, euint32] = await pot.read.amountsOf([link.key, address(0)]);
    assert.equal(await fhevm.helpers.decryptUint32({ euint32, contractAddress: pot.address, userAddress: address(0) }), 0);
  });

  void it('a member can leave and join again until the count', async function () {
    const link = await open(usd(300), 3);
    for (const i of [0, 1, 2]) await token.write.deal([address(i), start]);
    const before = await balance(0);
    await join(link, 0, 100_000_000n);
    await join(link, 1, 100_000_000n);
    await pot.write.leave([link.key]);
    assert.equal(await balance(0), before);
    await assert.rejects(pot.write.leave([link.key]), /NotJoined/);
    await assert.rejects(pot.write.settle([link.key]), /NotReady/);
    await join(link, 2, 100_000_000n);
    await join(link, 0, 100_000_000n);
    await pot.write.settle([link.key]);
    await assert.rejects(pot.write.leave([link.key]), /WrongStage/);
    await pot.write.payOut([link.key]);
    await assert.rejects(pot.write.payOut([link.key]), /WrongStage/);
    assert.equal(await balance(0), before - 100_000_000n);
  });

  void it('only the link gives a seat, and only to the wallet it was signed for', async function () {
    const link = await open(usd(300), 3);
    for (const i of [0, 1, 2, 3, 4]) await token.write.deal([address(i), start]);
    await assert.rejects(join(link, 0, 1n, { with: newLink() }));
    await assert.rejects(join(link, 0, 1n, { signedFor: 1 }));
    await assert.rejects(join(link, 0, 1n, { pot: token.address }));
    await assert.rejects(join(link, 0, 1n, { chainId: 97 }));
    await assert.rejects(join(newLink(), 0, 1n));
    await join(link, 0, 1n);
    await assert.rejects(join(link, 0, 1n));
    await join(link, 1, 1n);
    await join(link, 2, 1n);
    await assert.rejects(join(link, 3, 1n));
  });

  void it('only the host counts, and only once', async function () {
    const link = await open(usd(300), 3);
    for (const i of [1, 2, 3]) await token.write.deal([address(i), start]);
    for (const i of [1, 2, 3]) await join(link, i, 100_000_000n);
    await assert.rejects(pot.write.payOut([link.key]), /WrongStage/);
    await assert.rejects(pot.write.settle([link.key], { account: wallets[1].account }), /OnlyHost/);
    await pot.write.settle([link.key]);
    await assert.rejects(pot.write.settle([link.key]), /WrongStage/);
  });

  void it('names and the title open only with the link', async function () {
    const link = await open(usd(300), 3, 'New Year at Zoë’s');
    await token.write.deal([address(1), start]);
    await join(link, 1, 1n, { name: 'Søren' });
    const [round, notes] = await pot.read.roundOf([link.key]);
    assert.equal(await openNote(link, round.note), 'New Year at Zoë’s');
    assert.equal(await openNote(link, notes[0]), 'Søren');
    assert.equal(await openNote(newLink(), notes[0]), '');
    assert.equal((await sealNote(link, 'A')).length, (await sealNote(link, 'Alexandra')).length);
  });

  void it('rejects a wrong token and bad rounds', async function () {
    const link = await open(usd(300), 3);
    const other = await viem.deployContract('LocalConfidentialUSDC', [usdc.address]);
    await other.write.deal([address(1), start]);
    const e = await fhevm.helpers.encryptUint64({ value: 1n, contractAddress: other.address, userAddress: address(1) });
    const signature = await signSeat(link, { chainId: 31337, pot: pot.address, who: address(1) });
    await assert.rejects(
      other.write.confidentialTransferAndCall(
        [pot.address, e.externalEuint64, e.inputProof, joinData(link.key, signature, '0x')],
        { account: wallets[1].account },
      ),
    );
    const zero = '0x0000000000000000000000000000000000000000';
    const key = newLink().key;
    await assert.rejects(pot.write.open([link.key, address(9), 1, 3, '0x']), /KeyTaken/);
    await assert.rejects(pot.write.open([zero, address(9), 1, 3, '0x']), /BadKey/);
    await assert.rejects(pot.write.open([key, address(9), 1, 2, '0x']), /BadSeats/);
    await assert.rejects(pot.write.open([key, address(9), 1, 11, '0x']), /BadSeats/);
    await assert.rejects(pot.write.open([key, address(9), 0, 3, '0x']), /BadTarget/);
    await assert.rejects(pot.write.open([key, address(9), 4_294_967_295, 3, '0x']), /BadTarget/);
    await assert.rejects(pot.write.open([key, zero, 1, 3, '0x']), /BadRecipient/);
    await assert.rejects(pot.write.open([key, pot.address, 1, 3, '0x']), /BadRecipient/);
    await assert.rejects(pot.write.open([key, address(9), 1, 3, `0x${'00'.repeat(257)}`]), /NoteTooLong/);
  });

  void it('gives everybody the same test dollars in one transaction', async function () {
    const tap = await viem.deployContract('TestDollars', [token.address]);
    const before = await balance(12);
    await tap.write.take({ account: wallets[12].account });
    await tap.write.take({ account: wallets[12].account });
    assert.equal((await balance(12)) - before, 2_000_000_000n);
  });

  void it('load with money, total / longest chain, millions', async function () {
    const rows = [];
    for (const size of [3, 6, 8, 10]) {
      const r = await run(usd(1200), dollars(Array.from({ length: size }, (_, i) => 1200 - 100 * i)));
      rows.push({
        people: size,
        'last join': await load(r.joined),
        settle: await load(r.settled),
        payOut: await load(r.paid),
      });
    }
    console.table(rows);
  });
});
