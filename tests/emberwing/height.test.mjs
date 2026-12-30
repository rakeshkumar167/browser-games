import test from 'node:test';
import assert from 'node:assert/strict';
import { terrainHeight } from '../../emberwing/js/height.js';

test('terrain has water, valleys and high peaks, and no spikes', () => {
  let wet = 0, high = 0, n = 0, top = 0, steep = 0;
  for (let x = -60000; x < 60000; x += 1370) for (let z = -60000; z < 60000; z += 1370) {
    const h = terrainHeight(x, z); assert.ok(Number.isFinite(h) && h > -260 && h < 2200, `${h} at ${x},${z}`);
    n++; wet += h < 0; high += h > 700; top = Math.max(top, h); steep += Math.abs(terrainHeight(x + 1, z) - h) > 6;
  }
  assert.ok(wet / n > .06 && wet / n < .45, `water share ${wet / n}`); assert.ok(high / n > .02, `peaks ${high / n}`); assert.ok(top > 1000, `top ${top}`);
  assert.equal(steep, 0);
});
