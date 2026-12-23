import { trimEndOf } from './text';

/** The one call a tool-calling problem wants, or null when no call is right. */
export type WantedCall = { name: string; arguments: Readonly<Record<string, unknown>> } | null;

/** The text after the last "CALL:" of a reply, or null when it has none. */
export function finalCall(reply: string): string | null {
  const marks = [...reply.matchAll(/(?:^|\n)(?:[^\S\n]|[>*_#`-])*call[\s*_`]*:[\s*_`]*/gi)];
  const last = marks.at(-1);
  if (!last) return null;
  const said = reply.slice(last.index + last[0].length).replace(/^json\s*/i, '');
  return trimEndOf(said, '*_`', true).trim() || null;
}

/** Equal but for the case of strings, spaces around them and the order of keys. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'string' && typeof b === 'string') {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => same(item, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) || Array.isArray(b)) return false;
    const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
    const keys = Object.keys(x);
    return (
      keys.length === Object.keys(y).length &&
      keys.every((key) => Object.hasOwn(y, key) && same(x[key], y[key]))
    );
  }
  return a === b;
}

/** Why a call is wrong, or null when it is the one wanted. */
export function callProblem(said: string, wanted: WantedCall): string | null {
  const want = wanted ? JSON.stringify(wanted) : 'NONE';
  if (/^none\b/i.test(said)) return wanted ? `made no call; expected ${want}` : null;
  let call: unknown;
  try {
    call = JSON.parse(said);
  } catch {
    return `wrote a call that is not JSON; expected ${want}`;
  }
  if (!wanted) return 'made a call; expected NONE';
  return same(call, wanted) ? null : `made another call; expected ${want}`;
}
