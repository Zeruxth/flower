// Does changing direction cost what it should?  node tools/course.js [runs]
//
// Players here answer towards or against one fixed tendency, picked off the
// effects themselves, so "changing direction" means what the rules mean by it:
//   steady       the same way for the whole game
//   one turn     one way for ten answers, then the other for good
//   oscillating  the other way every answer
//   random       no idea
import { Engine } from '../src/engine.js';
import { VALUE_KEYS, resolveEffects } from '../src/values.js';
import { makeRng } from '../src/rng.js';

const RUNS = Number(process.argv[2] || 40);
const TURNS = 26;

/** The answer to `prompt` that goes furthest along `way` (or, negated, against it). */
export function answerAlong(prompt, way) {
  const score = (e) => VALUE_KEYS.reduce((n, k) => n + (e[k] || 0) * way[k], 0);
  const choices = prompt.options
    ? prompt.options.map((o, index) => [{ index }, score(resolveEffects(o.effects))])
    : [0.05, 0.95].map((t) => [{ t }, score(resolveEffects(prompt.effects, t))]);
  return choices.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

export const WAY = { expansion: 1, stability: -0.7, openness: 0.8, attachment: -0.9, intensity: 0.2, order: -0.5 };
const flip = (w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, -v]));

export const COURSES = {
  steady: () => WAY,
  'one turn': (i) => (i < 10 ? WAY : flip(WAY)),
  oscillating: (i) => (i % 2 ? WAY : flip(WAY)),
};

export function playCourse(name, seed, turns = TURNS, each = null) {
  const e = new Engine('course' + seed, 'courseg' + seed);
  e.start();
  const rng = makeRng('r' + seed);
  for (let i = 0; i < turns && !e.finished; i++) {
    e.answer(name === 'random'
      ? (e.prompt.options ? { index: rng.int(0, e.prompt.options.length - 1) } : { t: rng() })
      : answerAlong(e.prompt, COURSES[name](i)));
    each?.(e, i);
  }
  return e;
}

if (process.argv[1]?.endsWith('course.js')) {
  console.log('\n  player        died   turns made   lowest   last vitality   oscillation strain');
  for (const name of [...Object.keys(COURSES), 'random']) {
    let died = 0, made = 0, low = 0, last = 0, osc = 0;
    for (let s = 0; s < RUNS; s++) {
      let min = 1, o = 0, n = 0;
      const e = playCourse(name, s, TURNS, (g) => { min = Math.min(min, g.vit.vitality); o += g.vit.lastInputs.oscillation; n++; });
      if (e.ending === 'death') died++;
      made += e.values.course.turns.length; low += min; last += e.vit.vitality; osc += o / n;
    }
    console.log('  ' + name.padEnd(12) + `${Math.round(100 * died / RUNS)}%`.padStart(6)
      + (made / RUNS).toFixed(1).padStart(13) + (low / RUNS).toFixed(2).padStart(9)
      + (last / RUNS).toFixed(2).padStart(16) + (osc / RUNS).toFixed(2).padStart(21));
  }
}
