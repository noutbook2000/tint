// Finds wallets installed in the browser (EIP-6963) and keeps one of them connected.
const found = new Map();
addEventListener('eip6963:announceProvider', ({ detail }) => found.set(detail.info.rdns, detail));
dispatchEvent(new Event('eip6963:requestProvider'));

const KEY = 'tint-wallet';
const remember = (rdns) => { try { rdns ? localStorage.setItem(KEY, rdns) : localStorage.removeItem(KEY); } catch {} };
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function wallets() {
  if (!found.size && window.ethereum) {
    return [{ info: { rdns: 'injected', name: window.ethereum.isMetaMask ? 'MetaMask' : 'Browser wallet' }, provider: window.ethereum }];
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

/** The wallet refuses to sign for an account it no longer shares with this page (code 4100). */
export const isUnshared = (e) => {
  for (let x = e; x; x = x.cause) if (x.code === 4100) return true;
  return false;
};

/**
 * Asks the wallet which account it shares right now: silent when nothing changed, unlocks it when it is locked.
 * `pick` opens the wallet's own list of accounts. Returns false when the account is another one than before.
 */
export async function confirmAccount(pick = false) {
  const { provider, address: before } = wallet;
  if (pick) await provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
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
    await wallet.provider.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId,
        chainName: chain.name,
        nativeCurrency: chain.nativeCurrency,
        rpcUrls: chain.rpcUrls.default.http,
        blockExplorerUrls: [chain.blockExplorers.default.url],
      }],
    });
  }
}
