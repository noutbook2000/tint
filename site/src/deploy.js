// Only for the person who runs Tint, only with `npm run dev`: puts both contracts on the network from a browser wallet.
// No key ever leaves the wallet. This page is not part of the built site.
import './style.css';
import './round.css';
import { concat, createPublicClient, createWalletClient, custom, formatEther, getAddress, http, pad } from 'viem';

import { $, el } from './bands.js';
import { addresses, chain, explorer } from './chain.js';
import { confirmAccount, connect, isUnshared, switchTo, wallet, wallets } from './wallet.js';

if (import.meta.env.MODE === 'hardhat') await import('./dev-wallet.js');

const reader = createPublicClient({ chain, transport: http(chain.rpcUrls.default.http[0]) });
const tokenOf = [{ type: 'function', name: 'token', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] }];
const found = { pot: addresses.pot, dollars: addresses.dollars };
const code = await (await fetch('/deploy-data')).json();

const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const say = (head, detail, buttons = []) => {
  $('#headline').textContent = head;
  $('#detail').textContent = detail;
  $('#acts').replaceChildren(
    ...buttons.map(([text, go]) => {
      const b = el('button', 'button', text);
      b.type = 'button';
      b.onclick = go;
      return b;
    }),
  );
};

const dataOf = (name) => concat([code[name], pad(addresses.token)]);
/** Our own fee: wallets add a wide margin, and a nearly empty test wallet cannot afford it. */
async function feeOf(name) {
  const [estimate, gasPrice] = await Promise.all([
    reader.estimateGas({ account: wallet.address, data: dataOf(name) }),
    reader.getGasPrice(),
  ]);
  return { gas: (estimate * 115n) / 100n, gasPrice };
}

/** One contract: ask the wallet, wait, check that it works with the right token, write the address down. */
async function put(name, title) {
  if (found[name]) return;
  say(title, 'Confirm in your wallet.');
  const client = createWalletClient({ account: getAddress(wallet.address), chain, transport: custom(wallet.provider) });
  const hash = await client.sendTransaction({ data: dataOf(name), ...(await feeOf(name)) });
  say(title, 'Sent. Waiting for the network.');
  const receipt = await reader.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error('The transaction failed');
  const token = await reader.readContract({ address: receipt.contractAddress, abi: tokenOf, functionName: 'token' });
  if (getAddress(token) !== getAddress(addresses.token)) throw new Error('The contract got a wrong token');
  found[name] = getAddress(receipt.contractAddress);
  const saved = await fetch('/deploy-data', { method: 'POST', body: JSON.stringify(found) });
  if (!saved.ok) throw new Error(`Could not write the address down: ${found[name]}`);
}

async function deploy() {
  try {
    // Another account than the one on the screen: show its balance first.
    if (!(await confirmAccount())) { await ready(); return; }
    await switchTo(chain);
    await put('pot', 'Contract 1 of 2');
    await put('dollars', 'Contract 2 of 2');
    done();
  } catch (e) {
    console.error(e);
    if (isUnshared(e)) say('Your wallet did not share this account.', `Tick ${short(wallet.address)} in the wallet window, or another account with test BNB. Nothing was sent.`, [['Choose the account', pick]]);
    else say('Not finished', e.shortMessage ?? e.message, [['Try again', deploy]]);
  }
}

async function pick() {
  try {
    await confirmAccount(chain);
    await ready();
  } catch (e) {
    console.error(e);
    say('Not finished', e.shortMessage ?? e.message, [['Choose the account', pick]]);
  }
}

const done = () => say('Both contracts are on the network.', `The round is at ${found.pot}, test dollars at ${found.dollars}.`, [
  ['Start a round', () => { location.href = './round.html'; }],
  ['Look at the contract', () => open(explorer(found.pot), '_blank', 'noopener')],
]);

async function ready() {
  const left = ['pot', 'dollars'].filter((n) => !found[n]);
  const [balance, ...fees] = await Promise.all([reader.getBalance({ address: wallet.address }), ...left.map(feeOf)]);
  const cost = fees.reduce((sum, { gas, gasPrice }) => sum + gas * gasPrice, 0n);
  const sums = `The fee is about ${Number(formatEther(cost)).toFixed(5)} test BNB. Account ${short(wallet.address)} has ${Number(formatEther(balance)).toFixed(5)}.`;
  if (balance < cost) say('This wallet needs test BNB.', sums, [['Check again', ready]]);
  else say(`Put Tint on ${chain.name}?`, sums, [['Put it on the network', deploy]]);
}

function choose() {
  const all = wallets();
  if (!all.length) return say('No wallet here.', 'Open this page in the browser where your wallet is installed.', [['Look again', choose]]);
  say('Which wallet?', 'The key stays in the wallet.', all.map((w) => [w.info.name, async () => {
    try { await connect(w); await ready(); } catch (e) { say('Not connected', e.shortMessage ?? e.message, [['Try again', choose]]); }
  }]));
}

if (found.pot && found.dollars && import.meta.env.MODE !== 'hardhat') done();
else {
  if (import.meta.env.MODE === 'hardhat') Object.assign(found, { pot: null, dollars: null });
  setTimeout(choose, 300);
}
