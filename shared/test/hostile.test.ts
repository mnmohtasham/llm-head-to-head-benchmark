import { describe, expect, it } from 'vitest';
import {
  answerMatches,
  checkCode,
  extractHtml,
  finalAnswer,
  finalCall,
  gradingProgram,
  ISLAND_DAY_NIGHT_PROMPT,
  measureMatches,
  parseVerdict,
  planProblem,
  previewDocument,
} from '../src/index';
import { trimEndOf, withoutHtmlComments } from '../src/text';

/**
 * A model can get stuck and repeat itself until Max tokens, and a server can send anything. The
 * controller reads answers between races on the thread that also keeps their time, so no answer may
 * hold it up: each of these once took the square of its length, many seconds at this size.
 */
const SIZE = 200_000;
const LIMIT_MS = 1500;
const again = (text: string) => text.repeat(Math.ceil(SIZE / text.length));

const readers: Record<string, (text: string) => unknown> = {
  finalAnswer,
  finalCall,
  parseVerdict,
  extractHtml,
  previewDocument: (text) => previewDocument(text),
  checkCode: (text) => checkCode(text),
  checkIsland: (text) => checkCode(text, { prompt: ISLAND_DAY_NIGHT_PROMPT }),
  gradingProgram: (text) => gradingProgram(text, { prompt: '', entryPoint: 'f', test: '' }),
  answerMatches: (text) => [answerMatches(text, '12'), answerMatches(text, 'a, b')],
  measureMatches: (text) => measureMatches(text, 12, 'm/s'),
  planProblem: (text) => planProblem({ puzzle: 'jugs', sizes: [3, 5], target: 4, limit: 8 }, text),
};

describe('an answer that repeats itself', () => {
  const starts = ['', 'ANSWER: 12 ', 'CALL: ', 'VERDICT: line ', '```html\n<html>', '```js\n'];
  const bits = ['\n', ' ', '\t', '.', ')', '```\n', '//', '<!--', '<script', '<html ', 'src= '];
  it.each(Object.keys(readers))('is read in good time by %s', (name) => {
    for (const start of starts) {
      for (const bit of bits) {
        const text = `${start}${again(bit)}!`;
        const from = performance.now();
        readers[name]?.(text);
        const took = performance.now() - from;
        expect(took, `${JSON.stringify([start, bit])} took ${took} ms`).toBeLessThan(LIMIT_MS);
      }
    }
  });
});

describe('the text helpers', () => {
  it('drop characters from the end only', () => {
    expect(trimEndOf('.a.b.;', '.;')).toBe('.a.b');
    expect(trimEndOf('a ** \n', '*')).toBe('a ** \n');
    expect(trimEndOf('a ** \n', '*', true)).toBe('a');
    expect(trimEndOf('...', '.')).toBe('');
  });

  it('take comments out, and leave one that never closes', () => {
    expect(withoutHtmlComments('a<!-- x -->b<!---->c')).toBe('abc');
    expect(withoutHtmlComments('a<!-- x --><!-- y')).toBe('a<!-- y');
  });
});
