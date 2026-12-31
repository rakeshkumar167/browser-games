// The rules of a dive: air, hull, treasure, the combo, upgrades, and how the submarine moves. No rendering in here.
import { ZONES, LAST, clamp } from './world.js';
export const RELICS = [
  ['Coral Crown', 'Star Compass', "Diver's Idol"], ['Captain\'s Chalice', 'Black Pearl', 'Queen Anne\'s Mask'], ['Jade Heart', 'Moon Lantern', 'Song Shell'],
  ['Trident of the Gate', 'Oracle Eye', 'Sun Disc of the King'], ['Ember Crown', 'Leviathan Tooth', 'Heart of the Deep'],
  ['Winter Rose', 'Horn of the Longship', 'Prism of Dawn'], ['Drowned Bell', "Kraken's Ring", 'Second Eye'], ['Star Key', 'Orrery', 'First Light'],
];
export const WORTH = { coin: 10, gem: 50, chest: 100, relic: 500, air: 0, kit: 0 };
export const UPGRADES = {
  tank: ['Bigger tank', '30 more seconds of air'], plate: ['Steel plating', '35 more hull'], prop: ['Racing propeller', '14% faster'],
  magnet: ['Gold magnet', 'Treasure comes from further away'], coil: ['Tesla coil', 'Pulse reaches further and recharges faster'], scrub: ['Air scrubber', 'Air lasts a fifth longer'],
};
export const createRun = () => ({ zone: 0, air: 85, airMax: 85, hull: 100, hullMax: 100, score: 0, combo: 1, comboT: 0, best: 1, relics: ZONES.map(() => 0), subs: 2, coins: 0, chests: 0, up: { tank: 0, plate: 0, prop: 0, magnet: 0, coil: 0, scrub: 0 }, dashT: 0, pulseT: 0, sonarT: 0, safeT: 0, time: 0, lost: false });
export const magnetReach = r => 5.5 + r.up.magnet * 5, pulseReach = r => 38 + r.up.coil * 12, pulseWait = r => 7 * .68 ** r.up.coil, speedOf = r => 1 + r.up.prop * .14;

/** Time passes. venting: in a stream of bubbles. Returns what the player must be told. */
export function tick(r, dt, venting) {
  const said = []; r.time += dt; for (const k of ['dashT', 'pulseT', 'sonarT', 'safeT']) r[k] = Math.max(0, r[k] - dt);
  if (r.comboT > 0 && (r.comboT -= dt) <= 0) { r.combo = 1; r.comboT = 0; }
  const was = r.air; r.air = clamp(r.air + (venting ? r.airMax * .30 : -ZONES[r.zone].drain * .82 ** r.up.scrub) * dt, 0, r.airMax);
  if (was > 25 && r.air <= 25) said.push('low'); if (r.air <= 0) { r.hull -= 9 * dt; if (r.hull <= 0) { r.hull = 0; r.lost = true; } } return said;
}
/** Damage, unless the sub was hit a moment ago. */
export function hurt(r, n) { if (r.safeT > 0 || r.lost) return false; r.hull = Math.max(0, r.hull - n); r.safeT = .9; r.combo = 1; r.comboT = 0; if (r.hull <= 0) r.lost = true; return true; }
/** Picking things up in quick succession is worth more and more, up to eight times. */
export function collect(r, kind) {
  if (kind === 'air') { r.air = Math.min(r.airMax, r.air + 32); return 0; } if (kind === 'kit') { r.hull = Math.min(r.hullMax, r.hull + 35); return 0; }
  const n = Math.round(WORTH[kind] * Math.floor(r.combo)); r.score += n; r.combo = Math.min(8, r.combo + (kind === 'coin' ? .1 : .5)); r.comboT = 4.5; r.best = Math.max(r.best, Math.floor(r.combo)); if (kind === 'coin' || kind === 'gem') r.coins++; if (kind === 'chest') r.chests++; if (kind === 'relic') r.relics[r.zone]++; return n;
}
export const gateOpen = (r, zone = r.zone) => r.relics[zone] >= 3;
export function upgrade(r, k) { r.up[k]++; if (k === 'tank') r.airMax += 30; if (k === 'plate') r.hullMax += 35; r.air = r.airMax; r.hull = r.hullMax; }
/** Starting further down: the upgrades a diver would have fitted on the way. */
export function headStart(r, zone) { r.zone = clamp(zone, 0, LAST); ['tank', 'prop', 'plate', 'coil', 'magnet', 'scrub', 'tank'].slice(0, r.zone).forEach(k => upgrade(r, k)); return r; }
/** Three different offers, the least used first. */
export function offers(r, rnd = Math.random) { return Object.keys(r.up).filter(k => r.up[k] < 3).map(k => [r.up[k] + rnd() * 1.6, k]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]); }
/** A spare submarine, for a fifth of the haul. False when there are none left. */
export function salvage(r) { if (r.subs <= 0) return false; r.subs--; r.score = Math.round(r.score * .8); r.air = r.airMax; r.hull = r.hullMax; r.combo = 1; r.comboT = 0; r.lost = false; r.safeT = 3; r.dashT = r.pulseT = 0; return true; }

export const createSub = (x, y, z, yaw = 0) => ({ pos: [x, y, z], vel: [0, 0, 0], yaw, pitch: 0, roll: 0, spin: 0, turn: 0, dash: 0, engine: 0 });
/** i: fwd, turn, lift in -1..1. Water is thick: thrust fights drag, and the sideways slide dies fast. */
export function moveSub(s, i, dt, speed = 1) {
  s.turn += (i.turn - s.turn) * (1 - Math.exp(-dt * 6)); s.yaw -= s.turn * 1.75 * dt; s.dash = Math.max(0, s.dash - dt); const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  const top = 17 * speed * (s.dash > 0 ? 2.25 : 1), want = (s.dash > 0 ? 1 : i.fwd > 0 ? i.fwd : i.fwd * .55) * top, along = s.vel[0] * fx + s.vel[2] * fz, side = [s.vel[0] - along * fx, s.vel[2] - along * fz];
  const a = along + (want - along) * (1 - Math.exp(-dt * (s.dash > 0 ? 7 : i.fwd ? 1.9 : 1.05))), k = Math.exp(-dt * 2.6); s.vel[0] = a * fx + side[0] * k; s.vel[2] = a * fz + side[1] * k; s.vel[1] += (i.lift * 12.5 * speed - s.vel[1]) * (1 - Math.exp(-dt * 3));
  for (let j = 0; j < 3; j++) s.pos[j] += s.vel[j] * dt; const flat = Math.max(5, Math.abs(a)); s.pitch += (clamp(Math.atan2(s.vel[1], flat), -.62, .62) - s.pitch) * (1 - Math.exp(-dt * 4)); s.roll += (-s.turn * (.20 + .012 * Math.abs(a)) - s.roll) * (1 - Math.exp(-dt * 4)); s.engine += (Math.max(Math.abs(i.fwd), s.dash > 0 ? 1.8 : 0, Math.abs(i.lift) * .5) - s.engine) * (1 - Math.exp(-dt * 4)); s.spin += (a * .9 + s.engine * 9) * dt; return s;
}
