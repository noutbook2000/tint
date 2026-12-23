// Everything that touches the network: reading a round, encrypting, sending, decrypting your own numbers.
import { createPublicClient, createWalletClient, custom, fallback, formatEther, getAddress, http, zeroHash } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { bscTestnet, hardhat } from 'viem/chains';
import { ZamaSDK } from '@zama-fhe/sdk';
import { createConfig } from '@zama-fhe/sdk/viem';
import { web } from '@zama-fhe/sdk/web';
import { bscTestnet as zamaBscTestnet } from '@zama-fhe/sdk/chains';

import { dollarsAbi, potAbi, tokenAbi } from './abi.js';
import deployments from './deployments.json';
import { joinData, sealNote, signSeat } from './invite.js';
import { switchTo, wallet } from './wallet.js';

/** `npm run local` works with a Hardhat node on this computer. */
export const local = import.meta.env.MODE === 'hardhat';
const network = import.meta.env.MODE === 'hardhat'
  ? { chain: hardhat, transport: http('http://127.0.0.1:8545') }
  : {
      chain: { ...bscTestnet, rpcUrls: { default: { http: ['https://bsc-testnet.bnbchain.org'] } } },
      transport: fallback([http('https://bsc-testnet.bnbchain.org'), http('https://bsc-testnet-rpc.publicnode.com'), http('https://bsc-testnet.drpc.org')]),
    };
export const { chain } = network;
const { zamaChain, relayer } = import.meta.env.MODE === 'hardhat' ? await import('./local-network.js') : { zamaChain: zamaBscTestnet, relayer: web() };
export const addresses = import.meta.env.MODE === 'hardhat' ? (await import('./deployments.local.json')).default : deployments[chain.id];
export const explorer = (address) => `${chain.blockExplorers?.default.url ?? 'https://testnet.bscscan.com'}/address/${address}`;

const UNIT = 10_000; // the contract counts in 0.0001 USD
const TOKEN = 1_000_000n; // the token has 6 decimals
export const TEST_DOLLARS = 1000;
export const Stage = { None: 0, Joining: 1, Settled: 2, PaidOut: 3 };

const reader = createPublicClient({ chain, transport: network.transport, pollingInterval: local ? 200 : 1500 });
const pot = { address: addresses.pot, abi: potAbi };

/* One SDK per account: it keeps the permit that lets this account read its own numbers. */
let sdk;
let sdkFor = null;
function fhe() {
  if (sdk && sdkFor === wallet.address) return sdk;
  sdk?.terminate();
  sdkFor = wallet.address;
  // Without a wallet the SDK can still open what the contract made public.
  const walletClient = wallet.address
    ? createWalletClient({ account: getAddress(wallet.address), chain, transport: custom(wallet.provider) })
    : createWalletClient({ chain, transport: network.transport });
  sdk = new ZamaSDK(createConfig({ chains: [zamaChain], publicClient: reader, walletClient, relayers: { [chain.id]: relayer } }));
  return sdk;
}

/** Our own fee: some wallets offer ten times the price BNB testnet needs, and a nearly empty test wallet cannot pay it. */
async function feeFor(account, estimate, value = 0n) {
  const [gas, gasPrice, balance] = await Promise.all([estimate, reader.getGasPrice(), reader.getBalance({ address: account })]);
  const fee = { gas: (gas * 12n) / 10n, gasPrice };
  const need = fee.gas * gasPrice + value;
  if (balance < need) throw Object.assign(new Error('insufficient funds for the network fee'), { need: formatEther(need), have: formatEther(balance) });
  return fee;
}

async function send(call, onSent) {
  await switchTo(chain);
  const account = getAddress(wallet.address);
  // A dry run first: a refusal comes back as a named error instead of a failed transaction.
  await reader.simulateContract({ ...call, account });
  const client = createWalletClient({ account, chain, transport: custom(wallet.provider) });
  const hash = await client.writeContract({ ...call, ...(await feeFor(account, reader.estimateContractGas({ ...call, account }))) });
  onSent?.();
  const receipt = await reader.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction failed');
  return hash;
}

export async function readRound(key) {
  const [r, notes] = await reader.readContract({ ...pot, functionName: 'roundOf', args: [key] });
  if (r.stage === Stage.None) return null;
  return { ...r, target: r.target / UNIT, notes };
}

export const feeMoney = () => reader.getBalance({ address: wallet.address });

export async function openRound(link, { recipient, target, seats, title }, onSent) {
  const note = await sealNote(link, title);
  return send({ ...pot, functionName: 'open', args: [link.key, getAddress(recipient), target * UNIT, seats, note] }, onSent);
}

export const hasDollars = async () =>
  (await reader.readContract({ address: addresses.token, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [wallet.address] })) !== zeroHash;

export const takeDollars = (onSent) => send({ address: addresses.dollars, abi: dollarsAbi, functionName: 'take' }, onSent);

/** A number that has just appeared on the network reaches Zama a few seconds later, so a refusal is not final. */
async function decrypt(list) {
  for (let left = 8; ; left--) {
    try {
      return await fhe().decryption.decryptValues(list);
    } catch (e) {
      if (!left) throw e;
      console.warn(e);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

/** Your balance in dollars. The wallet asks for a signature the first time. */
export async function balance(onSigned) {
  await switchTo(chain);
  const encryptedValue = await reader.readContract({
    address: addresses.token, abi: tokenAbi, functionName: 'confidentialBalanceOf', args: [wallet.address],
  });
  if (encryptedValue === zeroHash) return 0;
  await fhe().permits.grantPermit([addresses.token, addresses.pot]);
  onSigned?.();
  const values = await decrypt([{ encryptedValue, contractAddress: addresses.token }]);
  return Number(values[encryptedValue] / (TOKEN / 100n)) / 100;
}

export async function encryptAmount(dollars, who = wallet.address) {
  const { encryptedValues, inputProof } = await fhe().encrypt({
    values: [{ value: BigInt(dollars) * TOKEN, type: 'euint64' }],
    contractAddress: addresses.token,
    userAddress: getAddress(who),
  });
  return [encryptedValues[0], inputProof];
}

async function joinCall(link, encrypted, name, who) {
  const signature = await signSeat(link, { chainId: chain.id, pot: addresses.pot, who: getAddress(who) });
  const data = joinData(link.key, signature, await sealNote(link, name));
  return { address: addresses.token, abi: tokenAbi, functionName: 'confidentialTransferAndCall', args: [addresses.pot, ...encrypted, data] };
}

export const join = async (link, encrypted, name, onSent) => send(await joinCall(link, encrypted, name, wallet.address), onSent);

/** A stand-in for people who try Tint alone: a wallet made in this browser that really joins with its own envelope. */
export async function addTestFriend(link, name, dollars, { onSent, onFunded }) {
  const account = privateKeyToAccount(generatePrivateKey());
  await switchTo(chain);
  const sealed = encryptAmount(dollars, account.address);
  sealed.catch(() => {});
  // The friend sends two transactions and pays exactly this price: 1.6 million gas on BNB testnet, 1.9 set aside,
  // twice as much on a local node, where the encryption contracts are heavier.
  const gasPrice = await reader.getGasPrice();
  const value = gasPrice * (local ? 6_000_000n : 2_400_000n);
  const mine = createWalletClient({ account: getAddress(wallet.address), chain, transport: custom(wallet.provider) });
  const hash = await mine.sendTransaction({ to: account.address, value, ...(await feeFor(mine.account.address, 21_000n, value)) });
  onSent();
  await reader.waitForTransactionReceipt({ hash });
  onFunded();
  const friend = createWalletClient({ account, chain, transport: network.transport });
  const [encrypted] = await Promise.all([
    sealed,
    friend.writeContract({ address: addresses.dollars, abi: dollarsAbi, functionName: 'take', gasPrice }).then((h) => reader.waitForTransactionReceipt({ hash: h })),
  ]);
  const call = await joinCall(link, encrypted, name, account.address);
  await reader.simulateContract({ ...call, account });
  const joined = await reader.waitForTransactionReceipt({ hash: await friend.writeContract({ ...call, gasPrice }) });
  if (joined.status !== 'success') throw new Error('The test friend could not join');
}

export const leave = (link, onSent) => send({ ...pot, functionName: 'leave', args: [link.key] }, onSent);
export const settle = (link, onSent) => send({ ...pot, functionName: 'settle', args: [link.key] }, onSent);
export const payOut = (link, onSent) => send({ ...pot, functionName: 'payOut', args: [link.key] }, onSent);

/** What you wrote and, after the count, what you pay. Only your own wallet can ask for it. */
export async function myAmounts(link, onSigned) {
  await switchTo(chain);
  const [, maximum, charge] = await reader.readContract({ ...pot, functionName: 'amountsOf', args: [link.key, wallet.address] });
  await fhe().permits.grantPermit([addresses.token, addresses.pot]);
  onSigned?.();
  const wanted = [maximum, charge].filter((x) => x !== zeroHash);
  const values = await decrypt(wanted.map((encryptedValue) => ({ encryptedValue, contractAddress: addresses.pot })));
  const read = (x) => (x === zeroHash ? null : Number(values[x]) / UNIT);
  return { maximum: read(maximum), charge: read(charge) };
}

/** The only answer the contract opens for everyone. */
export async function readEnough(encryptedValue) {
  const values = await fhe().decryption.decryptPublicValues([encryptedValue], { proof: false });
  return Boolean(values[encryptedValue]);
}
