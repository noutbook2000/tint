// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

import {FairLevel} from "./FairLevel.sol";

/// @title A pot where nobody learns who gave less
/// @notice A member joins by sending their secret maximum in a confidential token. When everyone is in,
/// `settle` finds the fair split on encrypted numbers, then `payOut` sends the total to the recipient
/// and returns the rest to each member. If the maximums do not reach the target, everything goes back.
///
/// Friends are invited by one link. The link holds a private key made for this round only: its address
/// names the round, and whoever has the link signs their own address with it to take a seat.
///
/// The split works in units of 0.0001 USD; the token has 6 decimals, so one unit is 100 token units.
contract Pot is ZamaMultiChainConfig, IERC7984Receiver {
    uint256 public constant MIN_MEMBERS = 3;
    uint256 public constant MAX_MEMBERS = 10;
    uint256 public constant MAX_NOTE = 256;
    uint64 public constant TOKEN_PER_UNIT = 100;

    enum Stage {
        None,
        Joining,
        Settled,
        PaidOut
    }

    struct Round {
        address host;
        uint8 seats;
        Stage stage;
        uint32 target;
        address recipient;
        ebool enough;
        bytes note;
        address[] members;
    }

    struct Member {
        euint64 deposit;
        euint32 maximum;
        euint32 charge;
        bytes note;
    }

    IERC7984 public immutable token;
    mapping(address key => Round) private _rounds;
    mapping(address key => mapping(address who => Member)) private _members;

    error BadSeats();
    error BadTarget();
    error BadRecipient();
    error BadKey();
    error NoteTooLong();
    error KeyTaken();
    error OnlyToken();
    error OnlyHost();
    error NotInvited();
    error NoSeatLeft();
    error AlreadyJoined();
    error NotJoined();
    error WrongStage();
    error NotReady();

    event Opened(address indexed key, address indexed host, address indexed recipient, uint32 target, uint8 seats);
    event Joined(address indexed key, address indexed who);
    event Left(address indexed key, address indexed who);
    event Settled(address indexed key);
    event PaidOut(address indexed key);

    constructor(IERC7984 token_) {
        token = token_;
    }

    /// @param key The address of the private key inside the invitation link.
    /// @param note What the money is for, encrypted in the browser with the same link.
    function open(address key, address recipient, uint32 target, uint8 seats, bytes calldata note) external {
        if (key == address(0)) revert BadKey();
        if (seats < MIN_MEMBERS || seats > MAX_MEMBERS) revert BadSeats();
        // Keeps every sum of the clamped amounts inside 32 bits.
        if (target == 0 || target > type(uint32).max / seats) revert BadTarget();
        if (recipient == address(0) || recipient == address(this)) revert BadRecipient();
        if (note.length > MAX_NOTE) revert NoteTooLong();
        Round storage r = _rounds[key];
        if (r.stage != Stage.None) revert KeyTaken();
        r.host = msg.sender;
        r.seats = seats;
        r.stage = Stage.Joining;
        r.target = target;
        r.recipient = recipient;
        r.note = note;
        emit Opened(key, msg.sender, recipient, target, seats);
    }

    /// @notice What the key from the link signs to let `who` in.
    function invitation(address key, address who) public view returns (bytes32) {
        return MessageHashUtils.toEthSignedMessageHash(keccak256(abi.encode(block.chainid, address(this), key, who)));
    }

    /// @notice Joining: the token calls this when a member sends their maximum.
    /// @param data The round, the invitation signed by its key, and the member's name encrypted with the link.
    function onConfidentialTransferReceived(
        address,
        address from,
        euint64 amount,
        bytes calldata data
    ) external returns (ebool accepted) {
        if (msg.sender != address(token)) revert OnlyToken();
        (address key, bytes memory signature, bytes memory note) = abi.decode(data, (address, bytes, bytes));
        Round storage r = _rounds[key];
        Member storage m = _members[key][from];
        if (r.stage != Stage.Joining) revert WrongStage();
        if (r.members.length == r.seats) revert NoSeatLeft();
        if (FHE.isInitialized(m.deposit)) revert AlreadyJoined();
        if (note.length > MAX_NOTE) revert NoteTooLong();
        (address signer, , ) = ECDSA.tryRecover(invitation(key, from), signature);
        if (signer != key) revert NotInvited();

        // More than the whole target is never needed, and the clamp makes 32 bits enough.
        euint64 capped = FHE.min(amount, uint64(r.target) * TOKEN_PER_UNIT);
        euint32 maximum = FHE.asEuint32(FHE.div(capped, TOKEN_PER_UNIT));
        FHE.allowThis(amount);
        FHE.allowThis(maximum);
        FHE.allow(maximum, from);
        m.deposit = amount;
        m.maximum = maximum;
        m.note = note;
        r.members.push(from);
        emit Joined(key, from);

        accepted = FHE.asEbool(true);
        FHE.allowTransient(accepted, msg.sender);
    }

    /// @notice Takes the deposit back before the split, for example when the others never show up.
    function leave(address key) external {
        Round storage r = _rounds[key];
        if (r.stage != Stage.Joining) revert WrongStage();
        euint64 amount = _members[key][msg.sender].deposit;
        if (!FHE.isInitialized(amount)) revert NotJoined();
        delete _members[key][msg.sender].note;
        _members[key][msg.sender].deposit = euint64.wrap(0);
        _members[key][msg.sender].maximum = euint32.wrap(0);
        uint256 last = r.members.length - 1;
        for (uint256 i = 0; i < last; ++i) {
            if (r.members[i] == msg.sender) {
                r.members[i] = r.members[last];
                break;
            }
        }
        r.members.pop();
        _send(msg.sender, amount);
        emit Left(key, msg.sender);
    }

    /// @notice Only the host, who first checks that every seat is taken by somebody they know.
    /// They need not wait for a friend who never comes, as long as three people are in.
    function settle(address key) external {
        Round storage r = _rounds[key];
        if (r.stage != Stage.Joining) revert WrongStage();
        if (msg.sender != r.host) revert OnlyHost();
        uint256 n = r.members.length;
        if (n < MIN_MEMBERS) revert NotReady();
        r.stage = Stage.Settled;

        euint32[] memory amounts = new euint32[](n);
        for (uint256 i = 0; i < n; ++i) amounts[i] = _members[key][r.members[i]].maximum;

        (ebool enough, euint32[] memory charges) = FairLevel.split(amounts, r.target);
        for (uint256 i = 0; i < n; ++i) {
            address who = r.members[i];
            _members[key][who].charge = charges[i];
            FHE.allowThis(charges[i]);
            FHE.allow(charges[i], who);
        }
        r.enough = enough;
        FHE.allowThis(enough);
        FHE.makePubliclyDecryptable(enough);
        emit Settled(key);
    }

    /// @notice Sends the total to the recipient and the unused part back to every member. Anyone may call it.
    function payOut(address key) external {
        Round storage r = _rounds[key];
        if (r.stage != Stage.Settled) revert WrongStage();
        r.stage = Stage.PaidOut;

        uint256 n = r.members.length;
        euint32[] memory charges = new euint32[](n);
        for (uint256 i = 0; i < n; ++i) {
            address who = r.members[i];
            charges[i] = _members[key][who].charge;
            euint64 paid = FHE.mul(FHE.asEuint64(charges[i]), TOKEN_PER_UNIT);
            _send(who, FHE.sub(_members[key][who].deposit, paid));
        }
        _send(r.recipient, FHE.mul(FHE.asEuint64(FHE.sum(charges)), TOKEN_PER_UNIT));
        emit PaidOut(key);
    }

    function _send(address to, euint64 amount) private {
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(to, amount);
    }

    /// @notice Everything the public can see about a round.
    /// @return round The round itself, with the addresses of its members.
    /// @return notes The members' names, encrypted with the link.
    function roundOf(address key) external view returns (Round memory round, bytes[] memory notes) {
        round = _rounds[key];
        notes = new bytes[](round.members.length);
        for (uint256 i = 0; i < notes.length; ++i) notes[i] = _members[key][round.members[i]].note;
    }

    /// @notice Encrypted amounts of one member: the deposit, the maximum and the final charge.
    function amountsOf(
        address key,
        address who
    ) external view returns (euint64 deposit, euint32 maximum, euint32 charge) {
        Member storage m = _members[key][who];
        return (m.deposit, m.maximum, m.charge);
    }
}
