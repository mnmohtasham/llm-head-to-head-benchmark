import { seededRandom } from './random';

/** A problem with one exact answer; `accept` holds other ways to say it. */
export interface AskProblem {
  id: string;
  prompt: string;
  expected: string;
  accept?: readonly string[];
}

/** A problem whose answer is a measured number, right within a share of itself. */
export interface MeasureProblem {
  id: string;
  prompt: string;
  expected: number;
  unit: string;
}

/** The last line every such problem asks for. */
export const ending = (format: string) =>
  `Work it out, then end with one line that says ANSWER: followed by ${format}.`;

export const ask = (
  pack: string,
  name: string,
  question: string,
  expected: string | number,
  format = 'the number only',
  accept?: readonly string[],
): AskProblem => ({
  id: `${pack}/${name}`,
  prompt: `${question}\n\n${ending(format)}`,
  expected: String(expected),
  ...(accept ? { accept } : {}),
});

/** A question with four options in a shuffled order, answered by letter. The right one is first. */
export function choice(
  pack: string,
  name: string,
  seed: number,
  question: string,
  options: readonly [string, string, string, string],
): AskProblem {
  const order = seededRandom(seed).shuffle(options);
  const lines = order.map((option, i) => `${'ABCD'[i]}. ${option}`);
  return ask(
    pack,
    name,
    `${question}\n${lines.join('\n')}`,
    'ABCD'[order.indexOf(options[0])] ?? '',
    'the letter only',
  );
}
