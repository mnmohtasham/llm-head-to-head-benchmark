import { ask, type AskProblem } from './ask';
import { seededRandom, type Random } from './random';

/**
 * The pattern puzzles: a hidden rule turns one grid of digits into another; the examples show it,
 * and the model applies it to a new grid. The first ten use one rule, the other ten two in a row.
 * A problem is kept only when every rule or pair of rules here that fits its examples also gives
 * the same answer, so there is one answer to find.
 */
type Grid = number[][];
type Rule = (grid: Grid) => Grid;

const flipSides: Rule = (g) => g.map((row) => [...row].reverse());
const flipOver: Rule = (g) => [...g].reverse();
const turn: Rule = (g) => (g[0] ?? []).map((_, x) => g.map((row) => row[x] ?? 0).reverse());
const transpose: Rule = (g) => (g[0] ?? []).map((_, x) => g.map((row) => row[x] ?? 0));
const drop: Rule = (g) =>
  transpose(
    transpose(g).map((column) => [
      ...column.filter((cell) => cell === 0),
      ...column.filter((cell) => cell !== 0),
    ]),
  );
const slide: Rule = (g) => g.map((row) => [row.at(-1) ?? 0, ...row.slice(0, -1)]);
const cycle: Rule = (g) => g.map((row) => row.map((cell) => (cell === 0 ? 0 : (cell % 3) + 1)));
const sum = (row: readonly number[]) => row.reduce((a, b) => a + b, 0);
const sortRows: Rule = (g) => [...g].sort((a, b) => sum(a) - sum(b));
const counts = (g: Grid) => [1, 2, 3].map((d) => g.flat().filter((cell) => cell === d).length);
const keepCommon: Rule = (g) => {
  const all = counts(g);
  const top = all.indexOf(Math.max(...all)) + 1;
  return g.map((row) => row.map((cell) => (cell === top ? cell : 0)));
};
const clearEdge: Rule = (g) =>
  g.map((row, y) =>
    row.map((cell, x) => (y > 0 && x > 0 && y < g.length - 1 && x < row.length - 1 ? cell : 0)),
  );

const RULES = {
  flipSides,
  flipOver,
  turn,
  transpose,
  drop,
  slide,
  cycle,
  sortRows,
  keepCommon,
  clearEdge,
};
type RuleName = keyof typeof RULES;
const NAMES = Object.keys(RULES) as RuleName[];
const PAIRS: ReadonlyArray<readonly [RuleName, RuleName]> = [
  ['flipSides', 'cycle'],
  ['drop', 'flipOver'],
  ['cycle', 'slide'],
  ['turn', 'drop'],
  ['keepCommon', 'flipSides'],
  ['sortRows', 'slide'],
  ['clearEdge', 'turn'],
  ['drop', 'cycle'],
  ['transpose', 'sortRows'],
  ['slide', 'keepCommon'],
];

const show = (g: Grid) => g.map((row) => row.join('')).join('\n');
const apply = (names: readonly RuleName[], g: Grid) =>
  names.reduce((grid, name) => RULES[name](grid), g);

/** A grid whose row sums and digit counts have no ties, so sorting and counting are clear. */
function grid(r: Random, width: number, height: number): Grid {
  for (;;) {
    const g = Array.from({ length: height }, () =>
      Array.from({ length: width }, () => r.pick([0, 0, 1, 2, 3])),
    );
    const distinct = (values: readonly number[]) => new Set(values).size === values.length;
    if (distinct(g.map(sum)) && distinct(transpose(g).map(sum)) && distinct(counts(g))) return g;
  }
}

const CANDIDATES: ReadonlyArray<readonly RuleName[]> = [
  ...NAMES.map((name) => [name]),
  ...NAMES.flatMap((a) => NAMES.map((b) => [a, b])),
];

function puzzle(names: readonly RuleName[], index: number): AskProblem {
  const r = seededRandom(62_000 + index);
  for (;;) {
    const size = names.length === 1 ? 4 : 5;
    const inputs = Array.from({ length: names.length + 3 }, () => grid(r, size, size));
    const test = inputs.pop() as Grid;
    const answer = show(apply(names, test));
    const fits = CANDIDATES.filter((rule) =>
      inputs.every((g) => show(apply(rule, g)) === show(apply(names, g))),
    );
    if (answer === show(test) || fits.some((rule) => show(apply(rule, test)) !== answer)) continue;
    const examples = inputs.map(
      (g, i) => `Example ${i + 1}, before:\n${show(g)}\nafter:\n${show(apply(names, g))}`,
    );
    return ask(
      'patterns',
      `grid-${index + 1}`,
      `The same rule turns every "before" grid into its "after" grid. Find the rule and apply it to the last grid.\n\n${examples.join('\n\n')}\n\nLast grid, before:\n${show(test)}\nafter: ?`,
      answer.replaceAll('\n', '/'),
      `the rows of the grid from top to bottom, separated by slashes, for example ${show(test).replaceAll('\n', '/')}`,
    );
  }
}

export const PATTERNS: readonly AskProblem[] = [...NAMES.map((name) => [name]), ...PAIRS].map(
  puzzle,
);
