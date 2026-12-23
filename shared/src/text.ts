/**
 * Text helpers for what a model wrote. Model output can be anything, such as a hundred thousand
 * line breaks in a row, so reading it must take time in proportion to its length: a pattern like
 * `\s+$` takes the square of it, and would hold up the server in the middle of a race.
 */

/** Text without the characters of `drop`, and white space when asked, at its end. */
export function trimEndOf(text: string, drop: string, spaces = false): string {
  let end = text.length;
  while (end > 0) {
    const char = text[end - 1] ?? '';
    if (!drop.includes(char) && !(spaces && char.trim() === '')) break;
    end -= 1;
  }
  return text.slice(0, end);
}

/** HTML without its comments; one that never closes stays. */
export function withoutHtmlComments(html: string): string {
  const parts: string[] = [];
  let at = 0;
  for (;;) {
    const open = html.indexOf('<!--', at);
    const close = open === -1 ? -1 : html.indexOf('-->', open + 4);
    if (close === -1) break;
    parts.push(html.slice(at, open));
    at = close + 3;
  }
  parts.push(html.slice(at));
  return parts.join('');
}
