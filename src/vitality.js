// Vitality.
//
// The rule the whole system is built around: no single answer can kill the
// plant. Damage is capped per turn (MAX_DAMAGE), so collapse takes at least ten
// consecutive turns of accumulated strain, and any of them can be walked back.
//
// Stress comes from what the organism has *become*, not from what was chosen:
//   overload  - more mass than the base laid down early can carry
//   topple    - that mass hanging out to one side
//   sprawl    - too many growing tips for the structure supporting them
//   oscillation - changing direction again and again, with no time to adapt
//   fixation  - one value held at an extreme for a long time
//
// A change of direction is not in that list. It unsettles the plant: `sway`
// comes off its vitality for a few answers and is given back whole as the
// answers keep to the new way. It never becomes stress, so on its own it leaves
// nothing behind and can never be what a plant dies of.
//
// The player is never shown any of this. They see the plant.

import { clamp01 } from './rng.js';

export const TUNING = {
  MAX_DAMAGE: 0.105,   // per turn. 1.0 / 0.105 => at least 10 turns to die.
  RECOVERY: 0.062,     // per turn when nothing is straining the plant
  HEAL_CEILING: 0.42,  // load above which no healing happens at all
  DEATH_GRACE: 2,      // turns at zero before it is actually over
  // Thresholds. Each is the ratio at which that strain starts to count at all;
  // it reaches full weight at twice the value. Set from the distributions
  // printed by `node tools/tune.js`, not by feel.
  K_OVERLOAD: 6.2,     // mass carried per unit of base strength
  K_TOPPLE: 5.5,       // centre of mass offset per unit of base width (lower since growth climbs: a lean is rarer, and still costs)
  SWAY: 0.10,          // the most a change of direction takes off, for a while
  ADAPT: 1.6,          // healing while the answers keep to a new direction
  ENABLED: true,       // tools/tune.js turns this off to see structure alone
};

export const CONDITIONS = ['healthy', 'strained', 'wilting', 'failing', 'dead'];

export function createVitality() {
  return { stress: 0, sway: 0, vitality: 1, condition: 'healthy', zeroTurns: 0, lastInputs: null, dead: false };
}

export function conditionFor(vitality, dead) {
  if (dead) return 'dead';
  if (vitality > 0.72) return 'healthy';
  if (vitality > 0.45) return 'strained';
  if (vitality > 0.15) return 'wilting';
  return 'failing';
}

/**
 * Advance vitality one turn.
 * @param {object} vit    vitality state (mutated)
 * @param {object} struct measureStructure() output
 * @param {object} derived value system derived metrics
 */
export function stepVitality(vit, struct, derived) {
  const T = TUNING;

  // Each strain is a ratio, zeroed at its threshold and full at twice it.
  const ramp = (ratio, k) => clamp01(ratio / k - 1);

  const overload = ramp(struct.mass / Math.max(1, struct.strength), T.K_OVERLOAD);

  // Lean, not size: how far the centre of mass sits off the axis relative to
  // the width of the base. A tall straight plant scores low here however big
  // it gets; a lopsided one scores high even when small.
  const topple = ramp(struct.comX / struct.baseWidth, T.K_TOPPLE);

  // A thin plant cannot feed many tips at once. The constant term keeps a
  // seedling from reading as overextended simply because its base is new.
  const sustainable = 1.2 + struct.baseWidth * 0.13;
  const sprawl = clamp01((struct.tipCount - sustainable) / 4.5);

  const oscillation = derived.oscillation;
  const fixation = clamp01((derived.heldAtEdge - 2) / 8) * derived.extremity;

  const load =
    overload * 0.40 +
    topple * 0.34 +
    sprawl * 0.16 +
    oscillation * 0.62 +
    fixation * 0.20;

  const inputs = { overload, topple, sprawl, oscillation, fixation, load };
  if (!T.ENABLED) { vit.lastInputs = inputs; return inputs; }

  // Damage and healing both apply every turn, so there is an equilibrium load
  // rather than a cliff. A previous version only healed below a fixed load,
  // which meant a plant that had reduced its strain but not eliminated it could
  // never get better, however long the player spent putting it right.
  const damage = Math.min(T.MAX_DAMAGE, load * T.MAX_DAMAGE * 1.35);
  const heal = T.RECOVERY * (derived.adapting ? T.ADAPT : 1) * clamp01(1 - load / T.HEAL_CEILING);
  vit.stress = clamp01(vit.stress + damage - heal);

  vit.sway = T.SWAY * derived.unsettled;
  // (the cap holds for the two together: no answer costs more than MAX_DAMAGE)
  vit.vitality = clamp01(Math.max(vit.vitality - T.MAX_DAMAGE, 1 - vit.stress - vit.sway));
  if (vit.stress >= 0.98) vit.zeroTurns++;
  else vit.zeroTurns = 0;
  if (vit.zeroTurns >= T.DEATH_GRACE) vit.dead = true;

  vit.condition = conditionFor(vit.vitality, vit.dead);
  vit.lastInputs = inputs;
  return inputs;
}

/**
 * A short, non-diagnostic line for the moment the plant's condition changes.
 * Deliberately describes, never explains, and never says what to do about it.
 */
export function conditionNote(from, to) {
  if (from === to) return null;
  const notes = {
    strained: 'Something in it is holding more than it was built to hold.',
    wilting: 'It is turning away from the light.',
    failing: 'It has stopped reaching.',
    dead: 'It has stopped.',
    healthy: from === 'healthy' ? null : 'It is carrying itself again.',
  };
  return notes[to] ?? null;
}
