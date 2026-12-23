import fhevmPlugin from '@fhevm/hardhat-plugin-v3';
import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { defineConfig } from 'hardhat/config';

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin, fhevmPlugin],
  solidity: {
    profiles: {
      default: {
        version: '0.8.27',
        settings: { optimizer: { enabled: true, runs: 200 } },
      },
      production: {
        version: '0.8.27',
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    hardhatMainnet: {
      type: 'edr-simulated',
      chainType: 'l1',
    },
    // A copy of BNB testnet on this computer: real Zama contracts, nothing is sent to the network.
    rehearsal: {
      type: 'edr-simulated',
      chainType: 'l1',
      chainId: 97,
      hardfork: 'cancun',
      forking: { url: process.env.BSC_TESTNET_RPC ?? 'https://bsc-testnet-rpc.publicnode.com' },
    },
    localhost: {
      type: 'http',
      chainType: 'l1',
      chainId: 31337,
      url: 'http://127.0.0.1:8545',
    },
  },
});
