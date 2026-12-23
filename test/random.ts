import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { setup, usd } from './harness.js';

export function randomGroups(seed: number) {
  void describe(`FairSplit, random groups, seed ${seed}`, async function () {
    const { check } = await setup();
    void it('matches the reference for 3 to 10 people', async function () {
      // mulberry32
      const random = (n: number) => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * n);
      };
      let paid = 0;
      let refused = 0;
      for (let i = 0; i < 40; i++) {
        const size = 3 + (i % 8);
        const target = 1 + random(i % 3 === 0 ? 50 : usd(3000));
        // Average total is between 0.6 and 1.6 of the target, so both outcomes are common.
        const spread = 1.2 + random(1000) / 500;
        const maximums = Array.from({ length: size }, () => random(Math.ceil((target * spread) / size) + 1));
        if ((await check(target, maximums)).enough) paid++;
        else refused++;
      }
      console.log(`random groups: ${paid} collected, ${refused} refused`);
      assert.ok(paid >= 8 && refused >= 8, 'the random set must cover both outcomes');
    });
  });
}
