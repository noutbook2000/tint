// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @dev Local network only. The same pair as on BNB testnet: a free USDCMock and its confidential wrapper.
contract LocalUSDC is ERC20("USD Coin (Mock)", "USDCMock") {
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract LocalConfidentialUSDC is ZamaMultiChainConfig, ERC7984ERC20Wrapper {
    constructor(IERC20 usdc) ERC7984("Confidential USDC (Mock)", "cUSDCMock", "") ERC7984ERC20Wrapper(usdc) {}

    /// @dev Tests set balances directly.
    function deal(address to, uint64 amount) external {
        _mint(to, FHE.asEuint64(amount));
    }
}
