import { parseAbi } from 'viem';

const errors = [
  'error BadSeats()', 'error BadTarget()', 'error BadRecipient()', 'error BadKey()', 'error NoteTooLong()', 'error KeyTaken()',
  'error OnlyToken()', 'error OnlyHost()', 'error NotInvited()', 'error NoSeatLeft()', 'error AlreadyJoined()', 'error NotJoined()',
  'error WrongStage()', 'error NotReady()',
];

export const potAbi = parseAbi([
  'struct Round { address host; uint8 seats; uint8 stage; uint32 target; address recipient; bytes32 enough; bytes note; address[] members; }',
  'function open(address key, address recipient, uint32 target, uint8 seats, bytes note)',
  'function leave(address key)',
  'function settle(address key)',
  'function payOut(address key)',
  'function roundOf(address key) view returns (Round round, bytes[] notes)',
  'function amountsOf(address key, address who) view returns (bytes32 deposit, bytes32 maximum, bytes32 charge)',
  ...errors,
]);

export const tokenAbi = parseAbi([
  'function confidentialTransferAndCall(address to, bytes32 encryptedAmount, bytes inputProof, bytes data) returns (bytes32)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  ...errors,
]);

export const dollarsAbi = parseAbi(['function take()']);
