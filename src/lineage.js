// What an unfinished plant leaves behind, and how the next one starts from it.
//
// Nobody chooses where they begin. A player who walks away in the middle leaves
// a seed, and the next player's plant starts from it: the same ground and
// colour, the direction the stem was heading, the material it was made of, and
// half of the way its hidden values had gone, which then fades like any answer
// does (DRIFT in values.js). And one question: the one that was on the table
// when they left.
//
// The heir is told the name of the plant the seed came from, and at the end
// that the first question was one somebody else left open. They are never told
// what that person answered. A seed does not carry the answers, so nothing
// downstream can show them by mistake.
//
// Only unfinished plants leave seeds. A finished one goes to the gallery.

import { cultivarName } from './names.js';

export const SEEDS_KEY = 'flower.seeds.v1';

/** How much of the values' distance from the middle a seed carries on. */
const CARRIED = 0.5;
/** How many generations of names a seed remembers. */
const LINE_LENGTH = 6;
const MOST_SEEDS = 200;

/** Which way the stem was going when it was left: 1 right, -1 left. */
function leanOf(plant) {
  for (let i = plant.sections.length - 1; i >= 0; i--) {
    const seg = plant.sections[i].segments.at(-1);
    if (!seg?.points.length) continue;
    const dx = seg.points.at(-1).x - seg.points[0].x;
    if (Math.abs(dx) > 8) return Math.sign(dx);
  }
  return 1;
}

/** The seed an unfinished game leaves, or null if there is nothing to leave. */
export function seedFrom(engine) {
  if (engine.finished || !engine.history.length || !engine.prompt) return null;
  const values = {};
  for (const [k, v] of Object.entries(engine.values.values)) values[k] = 0.5 + (v - 0.5) * CARRIED;
  const name = cultivarName(engine).text;
  return {
    name,
    line: [name, ...(engine.inheritance?.line || [])].slice(0, LINE_LENGTH),
    promptId: engine.prompt.id,
    lean: leanOf(engine.plant),
    baseHue: engine.plant.baseHue,
    materialId: engine.scene.materialId,
    envId: engine.scene.envId,
    values,
  };
}

/**
 * The seeds waiting for somebody, longest-waiting first. `storage` is
 * localStorage or anything like it; null keeps them for this visit only.
 */
export class SeedQueue {
  constructor(storage = null) {
    this.storage = storage;
    this.held = [];
  }

  _read() {
    if (!this.storage) return this.held;
    try {
      const list = JSON.parse(this.storage.getItem(SEEDS_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch { return this.held; }
  }

  _write(list) {
    this.held = list;
    try { this.storage?.setItem(SEEDS_KEY, JSON.stringify(list)); } catch { /* full or blocked */ }
  }

  get size() { return this._read().length; }

  leave(seed) {
    if (seed) this._write([...this._read(), seed].slice(-MOST_SEEDS));
  }

  /** The seed that has waited longest, or null: then the plant starts wild. */
  take() {
    const [first, ...rest] = this._read();
    if (first) this._write(rest);
    return first || null;
  }
}
