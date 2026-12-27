import { loadCore } from './load-core.mjs';
export const BW = loadCore();
export const DT = 1 / 60, idle = { throttle: 0, brake: 0, steer: 0, lean: 0, boost: false };
export const follow = r => { const h = r.route.at(r.s + 22), a = BW.attitude(r.craft).heading, d = Math.atan2(h.x - r.craft.pos.x, -(h.z - r.craft.pos.z)) - a; return { throttle: 1, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1) }; };
export const go = (r, sec, input = {}, each) => { for (let i = 0; i < Math.round(sec / DT); i++) { r.step({ ...idle, ...(typeof input === 'function' ? input(r) : input) }, DT); each?.(r); } return r; };
export const calm = (seed = 1, o = {}) => new BW.Run({ seed, sandbox: true, ...o });     // no rivals, hazards or pickups
export const place = (r, s, lat, c = r.craft) => { r.route.ensure(s); const p = r.route.place(s, lat); c.pos.x = p.x; c.pos.z = p.z; if (c === r.craft) r.s = s; r.field.recentre(s, true); c.pos.y = r.field.height(p.x, p.z) + .2; c.surf.fill(NaN); };
