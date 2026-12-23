// Puts everything on a Hardhat node on this computer and tells the site where it is.
import { writeFileSync } from 'node:fs';

import { network } from 'hardhat';

const { viem } = await network.create({ network: 'localhost' });
const usdc = await viem.deployContract('LocalUSDC');
const token = await viem.deployContract('LocalConfidentialUSDC', [usdc.address]);
const pot = await viem.deployContract('Pot', [token.address]);
const dollars = await viem.deployContract('TestDollars', [token.address]);
const out = { pot: pot.address, token: token.address, dollars: dollars.address };
writeFileSync(new URL('../site/src/deployments.local.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(out);
