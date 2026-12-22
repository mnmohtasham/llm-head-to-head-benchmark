import { ask, type AskProblem } from './ask';
import { seededRandom, type Random } from './random';

/** The spatial pack: five kinds of problem at four levels, made and solved here from fixed seeds. */
type Made = readonly [question: string, answer: string | number, format?: string];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const WINDS = ['north', 'east', 'south', 'west'] as const;
const STEPS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

function walk(r: Random, level: number): Made {
  let [x, y, facing] = [0, 0, r.int(0, 3)];
  const start = WINDS[facing];
  const lines = range(3 + level * 3).map(() => {
    const [name, by] = r.pick([
      ['left', 3],
      ['right', 1],
      ['around', 2],
    ] as const);
    const far = r.int(1, 9);
    facing = (facing + by) % 4;
    x += (STEPS[facing]?.[0] ?? 0) * far;
    y += (STEPS[facing]?.[1] ?? 0) * far;
    return `Turn ${name}, then walk ${far} m.`;
  });
  return [
    `You stand at (0, 0) facing ${start}. East is +x and north is +y, in metres. "Turn around" means 180 degrees.\n${lines.join('\n')}\nWhere are you, and which way do you face?`,
    `${x}, ${y}, ${WINDS[facing]}`,
    'x, y and the direction, for example 3, -4, north',
  ];
}

function die(r: Random, level: number): Made {
  // Top, north, east; the opposite faces make 7.
  let [top, north, east] = [1, 2, 3];
  const rolls = range(2 + level * 2).map(() => {
    const way = r.pick(WINDS);
    if (way === 'north') [top, north] = [7 - north, top];
    else if (way === 'south') [top, north] = [north, 7 - top];
    else if (way === 'east') [top, east] = [7 - east, top];
    else [top, east] = [east, 7 - top];
    return way;
  });
  // Back on 1 would be right by luck for a model that ignores the rolls.
  if (top === 1) return die(r, level);
  return [
    `A die lies on a table with 1 on top, 2 on the side facing north and 3 on the side facing east. Opposite faces add up to 7. It is rolled over its edge onto a neighbouring face, one quarter turn each time, in these directions: ${rolls.join(', ')}. Which number is on top at the end?`,
    top,
  ];
}

function map(r: Random, level: number): Made {
  const size = 5 + level;
  const letters = r.shuffle([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].flatMap((c) => [c, c, c, c]));
  const rows = range(size).map((y) => letters.slice(y * size, (y + 1) * size));
  let [x, y] = [r.int(0, size - 1), r.int(0, size - 1)];
  // The start is a mark of its own, so there is only one.
  (rows[y] as string[])[x] = '@';
  const lines: string[] = [];
  while (lines.length < 2 + level) {
    const w = r.int(0, 3);
    const far = r.int(1, size - 1);
    // North is up on the map, so y counts down the page.
    const [nx, ny] = [x + (STEPS[w]?.[0] ?? 0) * far, y - (STEPS[w]?.[1] ?? 0) * far];
    const landed = rows[ny]?.[nx];
    if (landed === undefined || landed === '@') continue;
    [x, y] = [nx, ny];
    lines.push(`${far} ${WINDS[w]}`);
  }
  return [
    `On this map north is up, and every character is one square.\n\n${rows.map((row) => row.join('')).join('\n')}\n\nStart on the @ and move: ${lines.join(', then ')}. Which letter do you stand on?`,
    rows[y]?.[x] ?? '',
    'the letter only',
  ];
}

function folds(r: Random, level: number): Made {
  // Cells are r1c1 to r4c4 seen from the front; a fold lays one half over the other.
  let layers = range(16).map((i) => ({ y: Math.floor(i / 4), x: i % 4, from: i }));
  let [top, bottom, left, right] = [0, 4, 0, 4];
  const lines: string[] = [];
  for (const _ of range(Math.min(level, 3))) {
    const across = right - left > 1 && (bottom - top === 1 || r.int(0, 1) === 0);
    const [low, high] = across ? [left, right] : [top, bottom];
    const middle = (low + high) / 2;
    const first = r.int(0, 1) === 0;
    layers = layers.map((cell) => {
      const at = across ? cell.x : cell.y;
      const moved = (first ? at < middle : at >= middle) ? low + high - 1 - at : at;
      return across ? { ...cell, x: moved } : { ...cell, y: moved };
    });
    if (across) [left, right] = first ? [middle, right] : [left, middle];
    else [top, bottom] = first ? [middle, bottom] : [top, middle];
    const [a, b] = across ? ['left', 'right'] : ['top', 'bottom'];
    lines.push(
      first
        ? `Fold the ${a} half over onto the ${b} half.`
        : `Fold the ${b} half over onto the ${a} half.`,
    );
  }
  const [py, px] = [r.int(top, bottom - 1), r.int(left, right - 1)];
  const cellName = (i: number) => `r${Math.floor(i / 4) + 1}c${(i % 4) + 1}`;
  const holes = layers
    .filter((cell) => cell.y === py && cell.x === px)
    .map((cell) => cell.from)
    .sort((a, b) => a - b);
  return [
    `A square sheet of paper is marked as a 4 by 4 grid of cells, r1c1 at the top left to r4c4 at the bottom right (row, then column).\n${lines.join('\n')}\nEach fold halves what is left; the part that is folded onto does not move. A hole is then punched through all layers at the place where cell ${cellName(py * 4 + px)} was on the flat sheet. The paper is unfolded. Which cells have a hole?`,
    holes.map(cellName).join(', '),
    'the cells row by row, separated by commas, for example r1c2, r3c4',
  ];
}

function towers(r: Random, level: number): Made {
  const size = 2 + Math.ceil(level / 2);
  const rows = range(size).map(() => range(size).map(() => r.int(0, 2 + level)));
  const at = (y: number, x: number) => rows[y]?.[x] ?? 0;
  let faces = 0;
  for (const y of range(size)) {
    for (const x of range(size)) {
      if (at(y, x) > 0) faces += 1;
      for (const [dx, dy] of STEPS) faces += Math.max(0, at(y, x) - at(y + dy, x + dx));
    }
  }
  return [
    `Unit cubes are stacked on a table. The grid shows, seen from above, how many cubes stand on each square:\n\n${rows.map((row) => row.join(' ')).join('\n')}\n\nThe whole pile is painted without moving it, everywhere except underneath. How many unit squares of surface are painted, counting every side face not covered by a neighbouring cube?`,
    faces,
  ];
}

const KINDS = { walk, die, map, folds, towers };

export const SPATIAL: readonly AskProblem[] = [1, 2, 3, 4].flatMap((level) =>
  Object.entries(KINDS).map(([name, make], k) => {
    const [question, answer, format] = make(seededRandom(63_000 + level * 10 + k), level);
    return ask('spatial', `${name}-${level}`, question, answer, format);
  }),
);
