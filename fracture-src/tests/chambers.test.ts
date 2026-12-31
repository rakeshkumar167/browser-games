import { describe, expect, test } from 'vitest';
import { LEVELS } from '../src/levels/temple';
import { ROUTES } from './bot';
import { play } from './play';
describe.concurrent('every chamber can be finished', () => {
  for (const l of LEVELS) {
    test(`${l.name}: the way out, with the artefact`, async () => {
      const { sim } = await play(l, ROUTES[l.id].main); console.log(l.id, sim.run);
      expect(sim.done).toBe(true); expect(sim.run.artefact).toBe(true); expect(sim.run.deaths).toBe(0);
      expect(sim.run.time).toBeLessThan(l.target.time); expect(sim.run.moves).toBeLessThanOrEqual(l.target.moves);
    });
    if (l.secret) test.skipIf(!ROUTES[l.id].secret)(`${l.name}: the secret way`, async () => { const { sim } = await play(l, ROUTES[l.id].secret!); console.log(l.id, 'secret', sim.run); expect(sim.done).toBe(true); expect(sim.run.secret).toBe(true); });
  }
});
