// Real encryption for BNB testnet from Node, for the rehearsal and the checks.
import { ZamaSDK, memoryStorage } from '@zama-fhe/sdk';
import { bscTestnet as zamaBscTestnet } from '@zama-fhe/sdk/chains';
import { node } from '@zama-fhe/sdk/node';
import { createConfig } from '@zama-fhe/sdk/viem';
import { createPublicClient, createWalletClient, http } from 'viem';
import { bscTestnet } from 'viem/chains';

export async function encryptFor(list) {
  const at = { chain: bscTestnet, transport: http('https://bsc-testnet.bnbchain.org') };
  const publicClient = createPublicClient(at);
  const sdk = new ZamaSDK(createConfig({ chains: [zamaBscTestnet], publicClient, walletClient: createWalletClient(at), storage: memoryStorage, relayers: { 97: node() } }));
  const out = [];
  for (const { token, user, value } of list) {
    const { encryptedValues, inputProof } = await sdk.encrypt({ values: [{ value, type: 'euint64' }], contractAddress: token, userAddress: user });
    out.push([encryptedValues[0], inputProof]);
  }
  sdk.terminate();
  return out;
}
