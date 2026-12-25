// The summary: a few plain sentences about how this plant came to be.
//
// Written by rule, from the game itself: no AI, no server, the same game always
// gets the same words. Every sentence points at something the player did or the
// plant became. Nothing here says what any of it means about anyone; that is
// the one question the player is left with.

import { PROMPTS_BY_ID } from './prompts.js';
import { cultivarName } from './names.js';
import { NODE_KINDS } from './growth.js';

/** The one question everybody is asked, word for word. */
export const LAST_QUESTION = 'What do you see of yourself in what you grew?';
/** Told only at the end, and only to someone who began from a seed. */
export const INHERITED_LINE = "Your first question was someone else's last.";

const LEAVES = new Set(NODE_KINDS.slice(NODE_KINDS.indexOf('leaf')));

const quote = (s) => `“${s}”`;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n) => NUMBERS[n] ?? String(n);

/** What was done at one answer, as a clause that can follow "you" */
export function said(h) {
  const p = PROMPTS_BY_ID[h.promptId];
  if (p.options) return `answered ${quote(h.label)}`;
  const t = h.t ?? 0.5;
  if (p.type === 'slider') {
    if (t < 0.2) return `answered ${quote(p.poles[0])}`;
    if (t > 0.8) return `answered ${quote(p.poles[1])}`;
    if (t >= 0.45 && t <= 0.55) return `stayed halfway between ${quote(p.poles[0])} and ${quote(p.poles[1])}`;
    return `leaned towards ${quote(p.poles[t < 0.5 ? 0 : 1])}`;
  }
  const third = t < 1 / 3 ? 0 : t > 2 / 3 ? 2 : 1;
  switch (p.action.kind) {
    case 'hold': return ['let go almost at once', 'held on for a while', 'held on for a long time'][third];
    case 'drag': return ['hardly moved it', 'moved it part of the way', 'moved it a long way'][third];
    case 'scale': return ['made it small', 'gave it a middling size', 'made it large'][third];
    case 'rotate': return ['hardly turned it', 'turned it part of the way', 'turned it nearly all the way'][third];
    default: return third === 1 ? `put it halfway between ${quote(p.action.poles[0])} and ${quote(p.action.poles[1])}`
      : `put it near ${quote(p.action.poles[third ? 1 : 0])}`;
  }
}

export function journeySummary(engine) {
  const h = engine.history;
  if (!h.length) return '';
  const asked = (x) => quote(PROMPTS_BY_ID[x.promptId].text);
  const out = [];

  out.push(`It began with ${asked(h[0])} You ${said(h[0])}.`);

  // the change of direction that went hardest against what came before it
  const turns = engine.values.course.turns.filter((t) => h[t.answer - 1]?.turned && t.answer > 1);
  let turnAt = null;
  if (turns.length) {
    const t = turns.reduce((a, b) => (b.align < a.align ? b : a));
    const at = turnAt = h[t.answer - 1];
    out.push(turns.length === 1
      ? `Once, you changed direction. At ${asked(at)} you ${said(at)}, and the stem still has the bend.`
      : `You changed direction ${count(turns.length)} times. The sharpest was at ${asked(at)} You ${said(at)}, and the stem still has the bend.`);
  } else if (h.length > 3) {
    out.push('You never went sharply against your own answers.');
  }

  const low = Math.min(...h.map((x) => x.vitality));
  const end = h[h.length - 1].vitality;
  if (engine.ending !== 'death') {
    if (low < 0.72 && end - low > 0.12) out.push('It weakened on the way, and got some of its strength back.');
    else if (end < 0.72) out.push('It was carrying more than it could easily hold by the end.');
  } else if (low < 0.72) out.push('It weakened, and did not get its strength back.');

  const parts = engine.plant.sections.flatMap((s) => s.nodes);
  const leaves = parts.filter((n) => LEAVES.has(n.kind)).length;
  const flowers = parts.length - leaves;
  const some = (n, one, many) => `${count(n)} ${n === 1 ? one : many}`;
  out.push(`It put out ${some(flowers, 'flower', 'flowers')} and ${some(leaves, 'leaf', 'leaves')}.`);

  const { genus } = cultivarName(engine);
  out.push(`Its kind is ${genus.name} (${genus.gloss}).`);

  const last = h[h.length - 1];
  const n = `${count(h.length)} answer${h.length === 1 ? '' : 's'}`;
  const close = engine.ending === 'death' ? `After ${n}, it died.` : `After ${n}, you decided it was finished.`;
  if (last === turnAt) out.push(`${close} ${turns.length === 1 ? 'That' : 'The sharpest'} turn was also the last thing it heard.`);
  else out.push(h.length > 1 ? `${close} The last thing it heard was ${asked(last)} You ${said(last)}.` : close);
  return out.join(' ');
}
