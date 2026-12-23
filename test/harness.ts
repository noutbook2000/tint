import assert from 'node:assert/strict';

import { network } from 'hardhat';

import { reference } from './reference.js';

export const usd = (x: number) => Math.round(x * 10_000);

export async function setup() {
  const { fhevm, viem } = await network.create();
  const wallets = await viem.getWalletClients();
  const client = await viem.getPublicClient();
  const split = await viem.deployContract('FairSplit');
  let nextId = 0n;
  const takeId = () => nextId++;

  async function join(id: bigint, who: number, amount: number) {
    const userAddress = wallets[who].account.address;
    const e = await fhevm.helpers.encryptUint32({ value: amount, contractAddress: split.address, userAddress });
    return split.write.join([id, e.externalEuint32, e.inputProof], { account: wallets[who].account });
  }

  async function run(target: number, maximums: number[]) {
    const id = nextId++;
    await split.write.open([target, maximums.length]);
    for (let i = 0; i < maximums.length; i++) await join(id, i, maximums[i]);
    const hash = await split.write.settle([id]);
    const receipt = await client.getTransactionReceipt({ hash });
    const { globalHCU, maxHCUDepth } = await fhevm.computeTransactionHCU(hash);
    const enough = await fhevm.helpers.decryptPublicBool({ ebool: await split.read.enoughOf([id]) });
    const charges = [];
    for (let i = 0; i < maximums.length; i++) charges.push(await charge(id, i, i));
    return { id, enough, charges, globalHCU, maxHCUDepth, gas: receipt.gasUsed };
  }

  async function charge(id: bigint, whose: number, reader: number) {
    return fhevm.helpers.decryptUint32({
      euint32: await split.read.chargeOf([id, wallets[whose].account.address]),
      contractAddress: split.address,
      userAddress: wallets[reader].account.address,
    });
  }

  async function check(target: number, maximums: number[]) {
    const got = await run(target, maximums);
    const want = reference(target, maximums);
    const label = `target ${target}, maximums ${maximums.join(' ')}`;
    assert.equal(got.enough, want.enough, label);
    assert.deepEqual(got.charges, want.charges, label);
    const total = got.charges.reduce((s, x) => s + x, 0);
    got.charges.forEach((c, i) => assert.ok(c <= maximums[i], `${label}: charged above the maximum`));
    if (got.enough) assert.ok(total >= target && total < target + maximums.length, `${label}: total ${total}`);
    else assert.equal(total, 0, label);
    return got;
  }

  return { fhevm, viem, wallets, split, takeId, join, run, charge, check };
}
