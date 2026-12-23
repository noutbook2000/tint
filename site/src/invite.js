// One link is the whole invitation. It holds a private key made for this round only:
// its address names the round, its signature gives a seat, and it encrypts names and the title.
import { bytesToHex, encodeAbiParameters, hexToBytes, keccak256, toBytes } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const toLink = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromLink = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const newSecret = () => toLink(hexToBytes(generatePrivateKey()));

/** Opens a secret from a link; returns null when the link is damaged. */
export function readSecret(secret) {
  try {
    const bytes = fromLink(secret);
    if (bytes.length !== 32) return null;
    const account = privateKeyToAccount(bytesToHex(bytes));
    return { secret, bytes, account, key: account.address };
  } catch {
    return null;
  }
}

/** Lets `who` into the round. Works only for this contract on this chain. */
export function signSeat({ account, key }, { chainId, pot, who }) {
  const raw = keccak256(
    encodeAbiParameters(
      [{ type: 'uint256' }, { type: 'address' }, { type: 'address' }, { type: 'address' }],
      [BigInt(chainId), pot, key, who],
    ),
  );
  return account.signMessage({ message: { raw } });
}

export const joinData = (key, signature, note) =>
  encodeAbiParameters([{ type: 'address' }, { type: 'bytes' }, { type: 'bytes' }], [key, signature, note]);

const noteKey = async (bytes) =>
  crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: toBytes('tint note') },
    await crypto.subtle.importKey('raw', bytes, 'HKDF', false, ['deriveKey']),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

/** Text is padded, so its length says nothing either. */
export async function sealNote({ bytes }, text) {
  const plain = new TextEncoder().encode(text);
  const padded = new Uint8Array(Math.max(1, Math.ceil(plain.length / 64)) * 64);
  padded.set(plain);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await noteKey(bytes), padded));
  return bytesToHex(new Uint8Array([...iv, ...sealed]));
}

export async function openNote({ bytes }, note) {
  try {
    const data = hexToBytes(note);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, await noteKey(bytes), data.slice(12));
    return new TextDecoder().decode(plain).replace(/\0+$/, '');
  } catch {
    return '';
  }
}
