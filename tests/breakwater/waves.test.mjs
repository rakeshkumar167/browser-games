import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.mjs';
const BW = loadCore();

const sea = (seed, wind = 8, t = 3) => {
  const s = new BW.Swell({ seed });
  s.setWind(wind, 0.4);
  s.update(t);
  return s;
};
const rms = wind => {
  let sum = 0, n = 0;
  for (let seed = 1; seed <= 6; seed++) for (const h of sea(seed, wind).h) { sum += h * h; n++; }
  return Math.sqrt(sum / n);
};

test('ifft2 matches a direct wave sum', () => {
  const N = 8, r = BW.rng(1);
  const re = Float32Array.from({ length: 64 }, () => r() - .5), im = Float32Array.from({ length: 64 }, () => r() - .5);
  const a = re.slice(), b = im.slice();
  BW.ifft2(a, b, N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let sr = 0, si = 0;
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const p = 2 * Math.PI * (u * x + v * z) / N, c = Math.cos(p), s = Math.sin(p), i = v * N + u;
      sr += re[i] * c - im[i] * s; si += re[i] * s + im[i] * c;
    }
    assert.ok(Math.abs(a[z * N + x] - sr) < 1e-4 && Math.abs(b[z * N + x] - si) < 1e-4);
  }
});
test('no energy at zero wavenumber', () => assert.equal(BW.spectrum(0, 0, 8, 0), 0));
test('same seed gives the same sea', () => assert.deepEqual(sea(7).h, sea(7).h));
test('different seeds give different seas', () => assert.notDeepEqual(sea(7).h, sea(8).h));
test('sea moves', () => assert.notDeepEqual(sea(7, 8, 3).h, sea(7, 8, 4).h));
test('sea repeats after 200 s', () => {
  const a = sea(7, 8, 3).h, b = sea(7, 8, 203).h;
  assert.ok(a.every((h, i) => Math.abs(h - b[i]) < 1e-2));
});
test('stronger wind gives taller waves', () => assert.ok(rms(16) > 2 * rms(6), `${rms(16)} vs ${rms(6)}`));
test('wind of 8 m/s is rideable', () => { const s = 4 * rms(8); assert.ok(s > .6 && s < 2.5, `significant height ${s}`); });
test('heightAt inverts displacement', () => {
  const s = sea(5, 12), c = s.L / s.N;
  for (let i = 0; i < 200; i++) {
    const ix = (i * 37) % s.N, iz = (i * 11) % s.N, j = iz * s.N + ix;
    const got = s.heightAt(ix * c + s.dx[j], iz * c + s.dz[j]);
    assert.ok(Math.abs(got - s.h[j]) < .1, `cell ${j}: ${got} vs ${s.h[j]}`);
  }
});
test('update is fast enough', () => {
  const s = sea(1), t = [];
  for (let i = 0; i < 100; i++) { const a = performance.now(); s.update(i / 60); t.push(performance.now() - a); }
  t.sort((a, b) => a - b);
  assert.ok(t[50] < 3, `median ${t[50]} ms`);
});
