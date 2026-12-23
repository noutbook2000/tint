// Local mode only: the Zama test contracts that Hardhat puts on its node, version 0.14.
import { cleartext } from '@zama-fhe/sdk';
import { hardhat } from '@zama-fhe/sdk/chains';

export const zamaChain = {
  ...hardhat,
  gatewayChainId: 100733346448153,
  verifyingContractAddressDecryption: '0xEaaA2FC6BC259dF015Aa7Dc8e59e0B67df622721',
  verifyingContractAddressInputVerification: '0x6189F6c0c3E40B4a3c72ec86262295D78d845297',
};
export const relayer = cleartext();
