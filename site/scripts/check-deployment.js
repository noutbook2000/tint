// Compares what is on BNB testnet with what was compiled here, and that both contracts know the right token.
import { readFile } from 'node:fs/promises';
import { createPublicClient, getAddress, http, maxUint256 } from 'viem';
import { bscTestnet } from 'viem/chains';

const near = (p) => new URL(p, import.meta.url);
const { pot, token, dollars } = JSON.parse(await readFile(near('../src/deployments.json'), 'utf8'))['97'];
const client = createPublicClient({ chain: bscTestnet, transport: http('https://bsc-testnet-rpc.publicnode.com') });
const view = (name, type, inputs = []) => ({ type: 'function', name, stateMutability: 'view', inputs: inputs.map((t) => ({ type: t })), outputs: [{ type }] });
const read = (address, name, type, inputs, args) => client.readContract({ address, abi: [view(name, type, inputs)], functionName: name, args });
const results = [];
const check = (what, ok) => results.push([ok ? 'ok ' : 'BAD', what]);

for (const [name, address] of [['Pot', pot], ['TestDollars', dollars]]) {
  const built = JSON.parse(await readFile(near(`../../artifacts/contracts/${name}.sol/${name}.json`), 'utf8'));
  const live = (await client.getCode({ address })) ?? '0x';
  // Immutable values are zeros in the compiled code and real in the live code.
  const blank = [...built.deployedBytecode];
  const seen = [...live];
  for (const { start, length } of Object.values(built.immutableReferences ?? {}).flat()) for (let i = 2 + start * 2; i < 2 + (start + length) * 2; i++) seen[i] = '0';
  check(`${name} code is the compiled one (${(live.length - 2) / 2} bytes)`, seen.join('') === blank.join('').toLowerCase());
  check(`${name} uses cUSDCMock`, getAddress(await read(address, 'token', 'address')) === getAddress(token));
}
const underlying = await read(dollars, 'underlying', 'address');
check('test dollars may wrap', (await read(underlying, 'allowance', 'uint256', ['address', 'address'], [dollars, token])) > maxUint256 / 2n);
await client.simulateContract({ address: dollars, abi: [{ type: 'function', name: 'take', stateMutability: 'nonpayable', inputs: [], outputs: [] }], functionName: 'take', account: '0x000000000000000000000000000000000000dEaD' })
  .then(() => check('anybody can take test dollars', true), (e) => check(`anybody can take test dollars: ${e.shortMessage}`, false));
console.log(results.map((r) => r.join(' ')).join('\n'));
process.exit(results.some(([r]) => r === 'BAD') ? 1 : 0);
