// Finds wallets installed in the browser (EIP-6963) and keeps one of them connected.
const found = new Map();
addEventListener('eip6963:announceProvider', ({ detail }) => found.set(detail.info.rdns, { info: detail.info, provider: named(detail.provider) }));
dispatchEvent(new Event('eip6963:requestProvider'));

/** The same wallet, but its errors say which request they answer. */
function named(provider) {
  return {
    on: (...x) => provider.on?.(...x),
    removeListener: (...x) => provider.removeListener?.(...x),
    request: async (args) => {
      // viem tries this one when a wallet refuses a transaction. MetaMask passes it on to the network, and the
      // network's "no such method" would then cover the real reason.
      if (args.method === 'wallet_sendTransaction') throw Object.assign(new Error('Not used here'), { code: -32601 });
      try {
        return await provider.request(args);
      } catch (e) {
        throw Object.assign(new Error(e?.message ?? String(e)), { code: e?.code, data: e?.data, request: args.method });
      }
    },
  };
}
let injected;

const KEY = 'tint-wallet';
const remember = (rdns) => { try { rdns ? localStorage.setItem(KEY, rdns) : localStorage.removeItem(KEY); } catch {} };
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function wallets() {
  if (!found.size && window.ethereum) {
    return [{ info: { rdns: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet' }, provider: (injected ??= named(window.ethereum)) }];
  }
  return [...found.values()];
}

export const wallet = { provider: null, address: null, name: '' };
const listeners = new Set();
export const onWallet = (f) => listeners.add(f);
const tell = () => listeners.forEach((f) => f());

function use({ info, provider }, address) {
  if (wallet.provider !== provider) {
    provider.on?.('accountsChanged', ([next]) => {
      if (wallet.provider !== provider) return;
      if (next) wallet.address = next;
      else forget();
      tell();
    });
    provider.on?.('chainChanged', () => wallet.provider === provider && tell());
  }
  Object.assign(wallet, { provider, address, name: info.name });
  remember(info.rdns);
  tell();
}

function forget() {
  Object.assign(wallet, { provider: null, address: null, name: '' });
  remember(null);
}
export const disconnect = () => { forget(); tell(); };

export async function connect(choice) {
  const [address] = await choice.provider.request({ method: 'eth_requestAccounts' });
  use(choice, address);
}

/**
 * The wallet refuses to sign for an account it does not share with this page (code 4100). MetaMask on a phone answers
 * -32602 instead, and does so on every network this page has just added: it forgets to let the account in there.
 */
const SIGNING = ['eth_sendTransaction', 'eth_signTypedData_v4', 'personal_sign'];
export const isUnshared = (e) => {
  for (let x = e; x; x = x.cause) {
    if (x.code === 4100 || (x.code === -32602 && SIGNING.includes(x.request))) return true;
  }
  return false;
};

/** The wallet reaches the network through a server of its own, and that server refused (code -32603). */
export const isCutOff = (e) => {
  for (let x = e; x; x = x.cause) if (x.request && x.code === -32603) return true;
  return false;
};

/** Opens the wallet's own list of accounts and asks for the one network this page uses. */
async function pickAccount(provider, chain) {
  const ask = (permissions) => provider.request({ method: 'wallet_requestPermissions', params: [permissions] });
  const caveats = [{ type: 'restrictNetworkSwitching', value: [`0x${chain.id.toString(16)}`] }];
  try {
    await ask({ eth_accounts: {}, 'endowment:permitted-chains': { caveats } });
  } catch (e) {
    if (e.code === 4001) throw e;
    await ask({ eth_accounts: {} }); // not every wallet knows permissions for networks
  }
}

/**
 * Asks the wallet which account it shares right now: silent when nothing changed, unlocks it when it is locked.
 * With `pickFor` the wallet opens its list of accounts for that network. Returns false when the account is another one than before.
 */
export async function confirmAccount(pickFor = null) {
  const { provider, address: before } = wallet;
  if (pickFor) await pickAccount(provider, pickFor);
  const [address] = await provider.request({ method: 'eth_requestAccounts' });
  if (address?.toLowerCase() === before?.toLowerCase()) return true;
  wallet.address = address;
  tell();
  return false;
}

/** Comes back to the wallet used last time, without opening any window. */
export async function restore() {
  const last = remembered();
  if (!last) return;
  for (let i = 0; i < 10 && !wallets().some((w) => w.info.rdns === last); i++) await new Promise((r) => setTimeout(r, 50));
  const choice = wallets().find((w) => w.info.rdns === last);
  const [address] = (await choice?.provider.request({ method: 'eth_accounts' }).catch(() => [])) ?? [];
  if (address) use(choice, address);
}

export async function switchTo(chain) {
  const chainId = `0x${chain.id.toString(16)}`;
  if (Number(await wallet.provider.request({ method: 'eth_chainId' })) === chain.id) return;
  try {
    await wallet.provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (e) {
    if (e.code !== 4902 && e.data?.originalError?.code !== 4902) throw e;
    await offerNetwork(chain);
  }
}

/** Gives the wallet this network with a server that works. A wallet that already uses it changes nothing. */
export const offerNetwork = (chain) =>
  wallet.provider.request({
    method: 'wallet_addEthereumChain',
    params: [{
      chainId: `0x${chain.id.toString(16)}`,
      chainName: chain.name,
      nativeCurrency: chain.nativeCurrency,
      rpcUrls: chain.rpcUrls.default.http,
      blockExplorerUrls: [chain.blockExplorers.default.url],
    }],
  });
