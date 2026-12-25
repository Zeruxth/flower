// The words a plant is given when its player leaves none.
//
// The rule from docs/meaning.md: every sentence points at something the player
// actually did, and nothing in it would be true of just anyone. So it quotes
// the questions and the answers, says where the turn came, says whether the
// plant weakened, and says how it ended. It does not say what any of it means.
//
// It is written without "you", because it is read by the player on the card and
// by strangers in the gallery. Nothing is random: the same game always gets the
// same words.

import { PROMPTS_BY_ID } from './prompts.js';
import { findTurn } from './names.js';

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n) => COUNT[n] ?? String(n);
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const ordinal = (n) => {
  if (ORDINAL[n]) return ORDINAL[n];
  const tail = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return n + tail;
};
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** One question and what was answered: “…” Then the answer, in the game's own words. */
function exchange(entry) {
  const text = PROMPTS_BY_ID[entry.promptId]?.text;
  const answer = String(entry.label || '').replace(/[.\s]+$/, '');
  if (!text) return null;
  return `“${text}” The answer: ${answer}${/[?!…]$/.test(answer) ? '' : '.'}`;
}

/** Did it fall ill, and did it come back? Read from the vitality after each answer. */
function healthLine(history, ending) {
  let low = 0;
  history.forEach((h, i) => { if (h.vitality < history[low].vitality) low = i; });
  const least = history[low].vitality;
  const last = history.at(-1).vitality;
  if (least > 0.8 || ending === 'natural') return null;
  if (last - least > 0.12) return `It was weakest after the ${ordinal(low + 1)} answer, and it recovered.`;
  return 'It had been weakening by the end.';
}

export function journeyText(engine) {
  const { history } = engine;
  if (!history.length) return '';
  const out = [];
  const n = history.length;

  const first = exchange(history[0]);
  if (first) out.push(`It began with a question. ${first}`);

  const turn = findTurn(engine.values.log, engine.values.deltaLog);
  // (the last answer is told by the ending)
  if (turn && turn.index > 0 && turn.index < n - 1) {
    const at = exchange(history[turn.index]);
    if (at) out.push(`The ${ordinal(turn.index + 1)} answer went against the ones before it. ${at}`);
  }

  const health = healthLine(history, engine.ending);
  if (health) out.push(health);

  const last = n > 1 ? exchange(history[n - 1]) : null;
  if (last) out.push(`The last question was this. ${last}`);

  const answers = `${count(n)} ${n === 1 ? 'answer' : 'answers'}`;
  out.push(engine.ending === 'grounded' ? `After ${answers} it was back on the ground it started from.`
    : engine.ending === 'natural' ? `${capital(answers)}, and then it stopped growing.`
    : `After ${answers} it was declared finished.`);

  return out.join('\n');
}
