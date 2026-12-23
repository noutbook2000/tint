// Local mode only, never part of the built site: ?as=2 acts as the third account of a Hardhat node.
import { createWalletClient, http } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { hardhat } from 'viem/chains';

const account = mnemonicToAccount('test test test test test test test test test test test junk', {
  addressIndex: Number(new URLSearchParams(location.search).get('as') ?? 0),
});
const client = createWalletClient({ account, chain: hardhat, transport: http('http://127.0.0.1:8545') });
const methods = {
  eth_requestAccounts: () => [account.address],
  eth_accounts: () => [account.address],
  wallet_requestPermissions: () => [{ parentCapability: 'eth_accounts' }],
  eth_chainId: () => '0x7a69',
  personal_sign: ([raw]) => account.signMessage({ message: { raw } }),
  eth_signTypedData_v4: ([, data]) => account.signTypedData(typeof data === 'string' ? JSON.parse(data) : data),
  eth_sendTransaction: ([{ to, data, value, gas, gasPrice }]) =>
    client.sendTransaction({ to, data, value: BigInt(value ?? 0), ...(gas && { gas: BigInt(gas) }), ...(gasPrice && { gasPrice: BigInt(gasPrice) }) }),
};
const provider = {
  on() {},
  removeListener() {},
  request: async ({ method, params }) => (methods[method] ? methods[method](params) : client.request({ method, params })),
};
const announce = () =>
  dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { rdns: 'dev', uuid: 'dev', name: 'Test wallet' }, provider } }));
addEventListener('eip6963:requestProvider', announce);
announce();
