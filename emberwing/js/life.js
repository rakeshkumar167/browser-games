// The player's health and lives. No drawing here, so it runs in plain Node tests.
export const FULL = 100, LIVES = 3, SHIELD = 5;
const REST = 9, MEND = 1.6;      // after REST seconds without a wound, MEND health comes back each second

export function createLife() {
  const life = { health: FULL, lives: LIVES, state: 'well', shield: 0, since: 99 };
  /** Takes health. Returns 'none' (shielded or already falling), 'hurt' or 'fall'. */
  life.wound = amount => {
    if (life.state !== 'well' || life.shield > 0) return 'none'; life.since = 0; life.health = Math.max(0, life.health - amount);
    if (life.health > 0) return 'hurt'; life.lives--; life.state = life.lives > 0 ? 'falling' : 'lost'; return 'fall';
  };
  life.heal = amount => { if (life.state === 'well') life.health = Math.min(FULL, life.health + amount); };
  life.step = dt => { life.shield = Math.max(0, life.shield - dt); life.since += dt; if (life.since > REST) life.heal(MEND * dt); };
  /** The next life: whole again, and safe for a few seconds. */
  life.rise = () => { life.health = FULL; life.state = 'well'; life.shield = SHIELD; life.since = 99; };
  life.reset = () => { life.rise(); life.lives = LIVES; life.shield = 0; };
  return life;
}
