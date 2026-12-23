// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {FairLevel} from "../FairLevel.sol";

/// @dev Test only: the split without money, to check the arithmetic and the load on their own.
/// Amounts are in units of 0.0001 USD.
contract FairSplit is ZamaMultiChainConfig {
    uint256 public constant MIN_MEMBERS = 3;
    uint256 public constant MAX_MEMBERS = 10;

    struct Round {
        uint32 target;
        uint8 size;
        bool settled;
        ebool enough;
        address[] members;
    }

    Round[] private _rounds;
    mapping(uint256 id => mapping(address who => euint32)) private _maximum;
    mapping(uint256 id => mapping(address who => euint32)) private _charge;

    error BadSize();
    error BadTarget();
    error RoundFull();
    error AlreadyJoined();
    error NotReady();
    error AlreadySettled();

    function open(uint32 target, uint8 size) external returns (uint256 id) {
        if (size < MIN_MEMBERS || size > MAX_MEMBERS) revert BadSize();
        // Keeps every sum of `size` clamped amounts inside 32 bits.
        if (target == 0 || target > type(uint32).max / size) revert BadTarget();
        id = _rounds.length;
        Round storage r = _rounds.push();
        r.target = target;
        r.size = size;
    }

    function join(uint256 id, externalEuint32 encrypted, bytes calldata proof) external {
        Round storage r = _rounds[id];
        if (r.members.length == r.size) revert RoundFull();
        if (euint32.unwrap(_maximum[id][msg.sender]) != 0) revert AlreadyJoined();

        // More than the whole target is never needed, and the clamp rules out overflow later.
        euint32 amount = FHE.min(FHE.fromExternal(encrypted, proof), r.target);
        _maximum[id][msg.sender] = amount;
        FHE.allowThis(amount);
        FHE.allow(amount, msg.sender);
        r.members.push(msg.sender);
    }

    function settle(uint256 id) external {
        Round storage r = _rounds[id];
        uint256 n = r.size;
        if (r.members.length != n) revert NotReady();
        if (r.settled) revert AlreadySettled();
        r.settled = true;

        euint32[] memory amounts = new euint32[](n);
        for (uint256 i = 0; i < n; ++i) amounts[i] = _maximum[id][r.members[i]];

        (ebool enough, euint32[] memory charges) = FairLevel.split(amounts, r.target);

        for (uint256 i = 0; i < n; ++i) {
            address who = r.members[i];
            euint32 charge = charges[i];
            _charge[id][who] = charge;
            FHE.allowThis(charge);
            FHE.allow(charge, who);
        }

        r.enough = enough;
        FHE.allowThis(enough);
        FHE.makePubliclyDecryptable(enough);
    }

    function round(uint256 id) external view returns (uint32 target, uint8 size, uint256 joined, bool settled) {
        Round storage r = _rounds[id];
        return (r.target, r.size, r.members.length, r.settled);
    }

    function enoughOf(uint256 id) external view returns (ebool) {
        return _rounds[id].enough;
    }

    function maximumOf(uint256 id, address who) external view returns (euint32) {
        return _maximum[id][who];
    }

    function chargeOf(uint256 id, address who) external view returns (euint32) {
        return _charge[id][who];
    }
}
