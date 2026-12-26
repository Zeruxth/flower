// The journey text.
//
// At the end the game offers a short account of the journey, and a cultivar
// name that comes out of it (names.js). The player can keep the text, or leave
// it off the specimen card. It is written from fragments, after narrative
// identity research (docs/meaning.md): an opening, a turning point told as a
// redemption or a contamination, a close, and where the name came from.
//
// One rule: every sentence points at something the player actually did, an
// answer given to a question asked, quoted. Nothing here would be true of
// anyone. When the history has nothing to say, the text says less.
//
// Nothing is random, nothing feeds back into the game, and it needs only the
// engine's history, so it runs under node like the rest (tools/test.js).

import { PROMPTS_BY_ID } from './prompts.js';
import { cultivarName, CLOSINGS } from './names.js';

const VITALITY_DIP = 0.08;     // how far vitality has to move to count as falling or recovering
const AFTER_TURN = 4;          // answers after the turn that are looked at

const SEASON_WORDS = {
  reaching: 'reaching',
  opening: 'opening',
  giving: 'giving',
  shedding: 'shedding',
};

/** “The question”, “the answer”, as the player met them. */
function said(entry) {
  const p = PROMPTS_BY_ID[entry.promptId];
  const q = p ? p.text : null;
  const a = String(entry.label || '').replace(/[.?!]+$/, '');
  return { q, a };
}

/** `asked “Q” you answered “A”`, or just the answer if the question is gone. */
function quote(entry) {
  const { q, a } = said(entry);
  return q ? `asked \u201c${q}\u201d, you answered \u201c${a}\u201d` : `you answered \u201c${a}\u201d`;
}

/** How the vitality ran across the turning point: 'redemption', 'contamination', or null. */
export function turnShape(history, index) {
  const before = history[Math.max(0, index - 1)].vitality;
  const after = history.slice(index, index + AFTER_TURN + 1).map((h) => h.vitality);
  if (!after.length) return null;
  const low = Math.min(...after);
  const last = after[after.length - 1];
  if (before - low >= VITALITY_DIP && last - low >= VITALITY_DIP / 2) return 'redemption';
  if (before - last >= VITALITY_DIP) return 'contamination';
  return null;
}

/**
 * The account of a finished (or any) game: { paragraphs: string[], name }.
 * `name` is cultivarName(engine), so the reflection screen can offer both.
 */
export function journeyText(engine) {
  const history = engine.history;
  const name = cultivarName(engine);
  if (!history.length) {
    return { paragraphs: ['It was never asked anything, and so it never became anything.'], name };
  }
  const paragraphs = [];

  // The opening: the first answers, quoted.
  const first = history[0];
  const f = said(first);
  let opening = f.q
    ? `You began with \u201c${f.q}\u201d and answered \u201c${f.a}\u201d.`
    : `You began by answering \u201c${f.a}\u201d.`;
  if (history.length > 1) {
    const second = said(history[1]);
    opening += second.q
      ? ` Then, \u201c${second.q}\u201d: \u201c${second.a}\u201d.`
      : ` Then \u201c${second.a}\u201d.`;
  }
  paragraphs.push(opening);

  // The turn.
  const turn = name.moments.turn;
  if (turn) {
    const h = history[turn.index];
    const shape = turnShape(history, turn.index);
    let t = `At answer ${turn.index + 1}, ${quote(h)}, and that went against the way everything before it had been leaning.`;
    if (shape === 'redemption') t += ' The plant had been failing, and it came back.';
    else if (shape === 'contamination') t += ' It had been going well, and from there something gave.';
    paragraphs.push(t);
  } else if (history.length >= 6) {
    paragraphs.push('Nothing turned it. Each answer carried on from the last, and no single one pushed hard against the rest.');
  }

  // The returns: a question asked a second time, and what was said each time.
  const returns = [];
  history.forEach((h, i) => {
    if (!h.returning) return;
    const first = history.findIndex((x) => x.promptId === h.promptId);
    if (first >= 0 && first < i) returns.push({ first, i });
  });
  const changed = returns.filter((r) => said(history[r.first]).a !== said(history[r.i]).a);
  if (changed.length) {
    const lines = changed.slice(0, 2).map((r) => {
      const a = said(history[r.first]), b = said(history[r.i]);
      return `\u201c${a.q}\u201d At answer ${r.first + 1} you said \u201c${a.a}\u201d. At answer ${r.i + 1}, \u201c${b.a}\u201d.`;
    });
    paragraphs.push(lines.join(' '));
  } else if (returns.length) {
    const r = returns[0];
    paragraphs.push(`Asked again at answer ${r.i + 1}, \u201c${said(history[r.i]).q}\u201d, you said the same as at answer ${r.first + 1}: \u201c${said(history[r.i]).a}\u201d.`);
  }

  // The close.
  const last = history[history.length - 1];
  const n = history.length;
  const count = `${n} ${n === 1 ? 'answer' : 'answers'}`;
  const stats = engine.stats();
  const made = stats.materialNames.length ? stats.materialNames.map((m) => m.toLowerCase()).join(', ') : null;
  if (engine.ending === 'natural') {
    paragraphs.push(
      `It stopped growing after ${count}, on the answer \u201c${said(last).a}\u201d.`
      + (made ? ` It is kept as it was, made of ${made}.` : ' It is kept as it was.'));
  } else if (engine.ending === 'grounded') {
    paragraphs.push(`After ${count} it came back down to the ground it started from, and the circle closed.`);
  } else if (engine.ending === 'voluntary') {
    paragraphs.push(
      `You ended it yourself, after ${count}, on the answer \u201c${said(last).a}\u201d.`
      + (made ? ` It was made of ${made}.` : ''));
  }

  // The name, and where it came from.
  if (name.epithet) {
    const parts = [];
    const start = name.moments.start;
    if (start) parts.push(`\u201c${start.words[1]}\u201d is from your first answer, \u201c${said(history[start.index]).a}\u201d`);
    if (turn) parts.push(`\u201c${turn.words[0]}\u201d from answer ${turn.index + 1}, \u201c${said(history[turn.index]).a}\u201d`);
    else parts.push(`\u201c${name.epithet.split(' ')[0]}\u201d because nothing turned it`);
    if (name.closing) {
      const season = Object.keys(CLOSINGS).find((k) => CLOSINGS[k] === name.closing);
      parts.push(`\u201c${name.closing}\u201d because it ended in its ${SEASON_WORDS[season] || season} season`);
    }
    const why = name.genus.keys.length ? ', from the two values that ran strongest in it' : '';
    let s = `${name.genus.name}: ${name.genus.gloss}${why}. ${parts.join('; ')}.`;
    s = s.replace(/\.\./g, '.');
    paragraphs.push(s);
  }

  return { paragraphs, name };
}
