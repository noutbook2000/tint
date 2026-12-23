// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {IERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/interfaces/IERC7984ERC20Wrapper.sol";

interface IMintable is IERC20 {
    function mint(address to, uint256 amount) external;
}

/// @title Test dollars in one click
/// @notice Testnet only. Mints free test dollars and wraps them into the confidential token in one transaction.
/// Everybody gets the same amount, so taking them says nothing about what somebody will give.
contract TestDollars {
    uint256 public constant AMOUNT = 1000e6;

    IERC7984ERC20Wrapper public immutable token;
    IMintable public immutable underlying;

    constructor(IERC7984ERC20Wrapper token_) {
        token = token_;
        underlying = IMintable(token_.underlying());
        underlying.approve(address(token_), type(uint256).max);
    }

    function take() external {
        underlying.mint(address(this), AMOUNT);
        token.wrap(msg.sender, AMOUNT);
    }
}
