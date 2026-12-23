// A dress rehearsal on a copy of BNB testnet: real token, real Zama contracts, real encryption, no real transactions.
import { network } from 'hardhat';
import { mnemonicToAccount } from 'viem/accounts';

import { joinData, newSecret, readSecret, sealNote, signSeat } from '../site/src/invite.js';
import { encryptFor } from '../site/scripts/encrypt.js';
import deployments from '../site/src/deployments.json' with { type: 'json' };

const people = Number(process.env.PEOPLE ?? 3);
const token = deployments['97'].token as `0x${string}`;
// Encryption first: the copy of the network should be fresh when the contracts run.
const accounts = Array.from({ length: people }, (_, addressIndex) =>
  mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex }),
);
const started = Date.now();
const halves = [accounts.filter((_, i) => i % 2 === 0), accounts.filter((_, i) => i % 2 === 1)];
const parts = await Promise.all(halves.map((h) => encryptFor(h.map((a) => ({ token, user: a.address, value: 300_000_000n })))));
const encrypted = accounts.map((_, i) => parts[i % 2][i >> 1]);
console.log(`${people} real encryptions: ${((Date.now() - started) / 1000).toFixed(1)} s`);

const { viem } = await network.create({ network: 'rehearsal' });
const wallets = await viem.getWalletClients();
const client = await viem.getPublicClient();
const users = wallets.slice(0, people);
const gas: Record<string, bigint> = {};
const spent = async (name: string, hash: `0x${string}`) => {
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error(`${name} failed`);
  gas[name] = receipt.gasUsed;
};

// LIVE=1 rehearses with the contracts that already are on the network instead of fresh ones.
const live = process.env.LIVE ? deployments['97'] : null;
const pot = live ? await viem.getContractAt('Pot', live.pot as unknown as `0x${string}`) : await viem.deployContract('Pot', [token]);
// The copy starts a little behind the network, so a contract deployed a minute ago may be missing from it.
if (live && !(await client.getCode({ address: pot.address }))) {
  console.log('The copy is older than the contracts. Try again in a few minutes.');
  process.exit(1);
}
const dollars = live ? await viem.getContractAt('TestDollars', live.dollars as unknown as `0x${string}`) : await viem.deployContract('TestDollars', [token]);
gas['deploy Pot'] = await client.estimateGas({ account: wallets[0].account, data: (await import('../artifacts/contracts/Pot.sol/Pot.json', { with: { type: 'json' } })).default.bytecode.concat(token.slice(2).padStart(64, '0')) as `0x${string}` });
gas['deploy TestDollars'] = await client.estimateGas({ account: wallets[0].account, data: (await import('../artifacts/contracts/TestDollars.sol/TestDollars.json', { with: { type: 'json' } })).default.bytecode.concat(token.slice(2).padStart(64, '0')) as `0x${string}` });

const link = readSecret(newSecret())!;
await spent('open', await pot.write.open([link.key, wallets[0].account.address, 6_000_000, people, await sealNote(link, 'Trip')]));

for (const [i, u] of users.entries()) {
  await spent('take test dollars', await dollars.write.take({ account: u.account }));
  const signature = await signSeat(link, { chainId: 97, pot: pot.address, who: u.account.address });
  const data = joinData(link.key, signature, await sealNote(link, `Friend ${i}`));
  const hash = await u.writeContract({
    address: token,
    abi: [{ type: 'function', name: 'confidentialTransferAndCall', stateMutability: 'nonpayable', outputs: [{ type: 'bytes32' }], inputs: [{ type: 'address' }, { type: 'bytes32' }, { type: 'bytes' }, { type: 'bytes' }] }] as const,
    functionName: 'confidentialTransferAndCall',
    args: [pot.address, encrypted[i][0], encrypted[i][1], data],
  });
  await spent('join', hash);
}
await spent('settle', await pot.write.settle([link.key]));
await spent('pay out', await pot.write.payOut([link.key]));
const [round] = await pot.read.roundOf([link.key]);
console.log('stage', round.stage, 'members', round.members.length);
const price = await client.getGasPrice().catch(() => 0n);
console.table(Object.fromEntries(Object.entries(gas).map(([k, v]) => [k, { gas: Number(v) }])));
console.log('gas price in the copy, gwei', Number(price) / 1e9);
process.exit(0);
