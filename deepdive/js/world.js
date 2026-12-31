// The shape of the sea floor and the eight regions. Pure functions: no rendering, so tests can run them in Node.
export const ZLEN = 620, WIDE = 150, NARROW = 46, SPAN = 235;       // region length, canyon half-widths, half-width of the mesh
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** Colours are linear light. dens and abs: how fast water hides things, and which colours it eats first. */
export const ZONES = [
  { name: 'The Sunlit Reef', line: 'Warm water, bright coral, easy gold.', floor: -44, water: [.012, .19, .27], up: [.10, .58, .66], down: [.008, .10, .15], sun: [3.5, 3.1, 2.4], dens: .0068, abs: [.010, .002, .001], glow: [.2, 1, .8], drain: 1, sand: [.66, .50, .30], rock: [.24, .20, .17] },
  { name: 'Graveyard of Ships', line: 'They all came for the same treasure.', floor: -105, water: [.010, .105, .110], up: [.06, .36, .32], down: [.004, .040, .046], sun: [1.7, 2.2, 1.7], dens: .0092, abs: [.009, .002, .003], glow: [.3, 1, .6], drain: 1.08, sand: [.36, .34, .25], rock: [.15, .16, .14] },
  { name: 'The Lantern Forest', line: 'Down here the living make their own light.', floor: -185, water: [.026, .020, .115], up: [.07, .09, .36], down: [.012, .008, .055], sun: [.50, .42, 1.25], dens: .0095, abs: [.008, .008, .002], glow: [.9, .25, 1], drain: 1.16, sand: [.17, .15, .27], rock: [.10, .09, .17] },
  { name: 'The Drowned City', line: 'Nobody remembers its name. Something still guards it.', floor: -275, water: [.006, .036, .110], up: [.04, .17, .40], down: [.004, .016, .048], sun: [1.25, 1.5, 1.9], dens: .0068, abs: [.004, .002, .001], glow: [.2, .8, 1], drain: 1.24, sand: [.42, .38, .30], rock: [.19, .19, .21] },
  { name: 'The Burning Abyss', line: 'The map ends here. The sea does not.', floor: -380, water: [.024, .009, .032], up: [.022, .022, .080], down: [.085, .018, .006], sun: [.10, .10, .26], dens: .0085, abs: [.003, .008, .009], glow: [1, .35, .08], drain: 1.3, sand: [.10, .085, .085], rock: [.085, .070, .078] },
  { name: 'The Crystal Caverns', line: 'The current knows the way. Ride it.', floor: -490, water: [.014, .080, .150], up: [.07, .30, .48], down: [.030, .13, .22], sun: [1.0, 1.45, 1.9], dens: .0066, abs: [.004, .002, .001], glow: [.4, .85, 1], drain: 1.32, sand: [.42, .50, .56], rock: [.17, .23, .30] },
  { name: "The Kraken's Garden", line: 'Those are not trees.', floor: -605, water: [.016, .040, .022], up: [.035, .10, .055], down: [.012, .030, .010], sun: [.36, .55, .30], dens: .0092, abs: [.004, .002, .006], glow: [.4, 1, .25], drain: 1.35, sand: [.16, .16, .11], rock: [.10, .10, .085] },
  { name: 'The Fallen Star', line: 'It came down before there were people. It is still warm.', floor: -725, water: [.050, .030, .082], up: [.10, .07, .24], down: [.16, .080, .050], sun: [1.15, .85, 1.35], dens: .0068, abs: [.002, .004, .002], glow: [1, .75, .3], drain: 1.38, sand: [.30, .26, .32], rock: [.17, .15, .21] },
];
export const LAST = ZONES.length - 1;

const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g); }
export const fbm = (x, y) => .5 * noise(x, y) + .27 * noise(x * 2.03 + 17, y * 2.03 + 5) + .15 * noise(x * 4.1 + 3, y * 4.1 + 31) + .08 * noise(x * 8.3 + 9, y * 8.3 + 2);

export const centre = z => 62 * Math.sin(z / 190) + 26 * Math.sin(z / 83 + 1);
export const zoneAt = z => clamp(Math.floor(-z / ZLEN), 0, LAST);
export const gateZ = i => -(i + 1) * ZLEN;
const toGate = z => { const k = Math.round(-z / ZLEN); return k < 1 ? 1e9 : Math.abs(-z - k * ZLEN); };
export const width = z => mix(WIDE, NARROW, Math.exp(-((toGate(z) / 58) ** 2)));
/** Floor level along the canyon: each region ends at a gate, and past the gate the ground falls away. */
export function base(z) { const t = -z / ZLEN, i = clamp(Math.floor(t), 0, LAST + 1), d = (t - i) * ZLEN, now = i > LAST ? ZONES[LAST].floor - 50 : ZONES[i].floor; return i === 0 ? now : mix(ZONES[i - 1].floor, now, smooth(12, 135, d)); }
export const ceiling = z => zoneAt(z) === 0 && -z < ZLEN ? -2.6 : base(z) + 88;

/** Level ground kept clear for wrecks and temples: along the canyon (0..1), across it (-1..1), radius. */
export const PADS = [
  [0, .30, -.42, 26], [0, .56, .45, 34], [0, .80, -.30, 24],
  [1, .27, -.12, 56], [1, .55, .32, 60], [1, .79, -.36, 40],
  [2, .30, .40, 34], [2, .54, -.42, 34], [2, .78, .30, 34],
  [3, .22, .0, 44], [3, .44, .40, 44], [3, .50, -.42, 48], [3, .74, .05, 58],
  [4, .28, -.35, 38], [4, .52, .30, 60], [4, .78, -.10, 44],
  [5, .28, .30, 38], [5, .53, -.30, 42], [5, .79, .12, 50],
  [6, .27, -.30, 44], [6, .53, .28, 44], [6, .79, 0, 62],
  [7, .25, .28, 42], [7, .52, -.26, 48], [7, .79, .05, 54],
].map(([zone, t, u, r]) => { const z = -(zone + t) * ZLEN; return { zone, x: centre(z) + u * width(z), z, r, y: 0 }; });
for (const p of PADS) p.y = base(p.z) - .5;

export function height(x, z) {
  const u = Math.abs(x - centre(z)) / width(z), b = base(z), g = toGate(z);
  let ground = (fbm(x / 62, z / 62) - .5) * 19 + (fbm(x / 15 + 40, z / 15) - .5) * 4;
  const spire = smooth(.625, .745, .8 * noise(x / 40 + 70, z / 40 + 11) + .2 * noise(x / 13, z / 13 + 5)); ground += spire * (16 + 34 * noise(x / 30, z / 30)) * (z > -ZLEN ? .5 : 1) * smooth(40, 90, g) * smooth(20, 70, -z);     // rock towers to weave between
  for (const p of PADS) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.5) ground = mix(p.y - b, ground, smooth(p.r * .8, p.r * 1.5, d)); }
  const wall = smooth(.74, 1.42, u + (fbm(x / 48 + 9, z / 48) - .5) * .55), ridge = 1 - Math.abs(fbm(x / 34, z / 34 + 60) * 2 - 1);
  return b + ground * (1 - wall * .5) + wall * (92 + 62 * ridge) + smooth(-12, 50, z) * 150;
}
