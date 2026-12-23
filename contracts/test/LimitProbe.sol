// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @dev Test only: proves that the local network enforces the same limits as BSC testnet.
contract LimitProbe is ZamaMultiChainConfig {
    function chain(uint256 steps) external {
        euint32 a = FHE.asEuint32(1);
        euint32 b = FHE.asEuint32(2);
        for (uint256 i = 0; i < steps; ++i) a = FHE.add(a, b);
    }

    function wide(uint256 steps) external {
        euint32 a = FHE.asEuint32(1);
        euint32 b = FHE.asEuint32(2);
        for (uint256 i = 0; i < steps; ++i) FHE.add(a, b);
    }
}
