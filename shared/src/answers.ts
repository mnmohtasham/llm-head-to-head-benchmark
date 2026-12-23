/**
 * Reads the final answer out of a reply and compares it with the key, for the packs whose
 * problems end in "ANSWER: …". It is forgiving about how the answer is dressed (Markdown, a
 * \boxed{}, a unit after a number, spaces after commas, capitals) and strict about what it says.
 */

import { trimEndOf } from './text';

const ANSWER_LINE = /^[\s>*_#`-]*(?:final\s+)?answer[\s*_`]*[:：]([^\n]*)$/i;

/** Takes the dressing off an answer: Markdown marks, quotes, \boxed{}, a full stop at the end. */
function undress(text: string): string {
  // Persian and Arabic digits, and the Arabic forms of two Persian letters.
  let out = text
    .normalize('NFC')
    .replace(/[\u06f0-\u06f9\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) & 15))
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .trim();
  const boxed = /\\boxed\{([^{}]*)\}/.exec(out);
  if (boxed) out = boxed[1] ?? '';
  out = out.replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '$1');
  out = out.replace(/[*_`$"“”„«»]/g, '').trim();
  return trimEndOf(out, '.;。').trim();
}

/** What the last "ANSWER:" line of a reply says, or null when it has none. */
export function finalAnswer(reply: string): string | null {
  const lines = reply.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = ANSWER_LINE.exec(lines[i] ?? '');
    if (!match) continue;
    const said = undress(match[1] ?? '');
    if (said) return said;
    // The answer on the line after its label.
    const next = lines.slice(i + 1).find((line) => undress(line) !== '');
    return next === undefined ? null : undress(next);
  }
  return null;
}

const NUMBER = /^[-+]?\d+(?:\.\d+)?$/;

/** Lower case, one space between words, none around commas, no brackets around a list. */
function canonical(text: string): string {
  return trimEndOf(text.toLowerCase().replace(/^[([{]+/, ''), ')]}')
    .replace(/[()]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ?(?:,| -> |→) ?(?:and )?/g, ',')
    .trim();
}

/**
 * Whether an answer says what the key says. A number may carry a thousands separator and a unit
 * after it ("1,250 points"), but no second number, so "12 or 13" is not 12.
 */
export function answerMatches(said: string, expected: string): boolean {
  if (NUMBER.test(expected)) {
    const text = undress(said).replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');
    const match = /^(?:x\s*=\s*)?([-+]?\d+(?:\.\d+)?)[^\d]*$/i.exec(text);
    return !!match && Number(match[1]) === Number(expected);
  }
  // The rows of a grid, however they are spaced.
  if (/^\d+(?:\/\d+)+$/.test(expected)) return undress(said).replace(/\s+/g, '') === expected;
  return canonical(undress(said)) === canonical(expected);
}

/**
 * Whether a measured number is within 2 percent of the key. The unit was given in the question, so
 * it may be left out, but another unit is wrong. Powers of ten may be written 1.2e3 or 1.2 × 10^3.
 */
export function measureMatches(said: string, expected: number, unit: string): boolean {
  const text = undress(said)
    .replace(/\s+/g, ' ')
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/ ?(?:×|x|\\times|\\cdot|·) ?10 ?\^? ?\{?([-+]?\d+)\}?/i, 'e$1');
  const match = /^(?:[a-z]\s*)?[=≈~]?\s*([-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\s*(.*)$/i.exec(text);
  if (!match) return false;
  const plain = (u: string) =>
    u
      .replace(/²/g, '^2')
      .replace(/\\?degrees?|\\circ|º/gi, '°')
      .replace(/minutes?|mins?/gi, 'min')
      .replace(/days?/gi, 'd')
      .replace(/[\s^\\{}]/g, '');
  const given = plain(match[2] ?? '');
  const units = [plain(unit), ...(unit === '°C' ? ['C', '°'] : [])];
  return (
    (given === '' || units.includes(given)) &&
    Math.abs(Number(match[1]) - expected) <= Math.abs(expected) * 0.02
  );
}
