// How firmly an answer was given: 0 for one that could have gone either way,
// 1 for one without a doubt in it.
//
// It changes how the answer's part of the plant is drawn (coloured pencil: how
// hard what was there before is rubbed out), and nothing else: not what grows,
// not the next question, not the name or the journey text. The game does not
// claim to measure the player, so it does not say anything about this either.
//
// Where the answer has a place on a line, that place says it: an end is firm,
// the middle is not; something held or pulled is as firm as it was held or
// pulled. A choice between words has no such place, and there it is how long it
// took, once the words were read, against how long this player usually takes.

import { clamp01 } from './rng.js';

/** Seconds spent on a choice after reading it. */
export function thinking(prompt, seconds) {
  const words = [prompt.text, ...(prompt.options || []).map((o) => o.label)].join(' ').split(/\s+/).length;
  return Math.max(0.2, seconds - words / 5);
}

/** `pace`: what `thinking` came to for the choices before this one. Null when there is nothing to tell it by. */
export function firmness(prompt, response, pace = []) {
  if (prompt.type === 'slider') return Math.abs(clamp01(response.t) * 2 - 1);
  if (prompt.type === 'action') {
    const t = clamp01(response.t);
    return prompt.action.kind === 'scale' || prompt.action.kind === 'place' ? Math.abs(t * 2 - 1) : t;
  }
  if (!(response.seconds >= 0)) return null;
  // (three guesses to begin with, so that the first answers have something to stand against)
  const usual = [1.5, 3, 5, ...pace].sort((a, b) => a - b);
  return 1 / (1 + thinking(prompt, response.seconds) / usual[usual.length >> 1]);
}
