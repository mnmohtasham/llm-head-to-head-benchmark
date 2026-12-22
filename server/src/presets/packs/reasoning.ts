import { seededRandom, type Random } from './random';

/**
 * The reasoning pack: 40 problems made here from a fixed seed, eight families at five levels each.
 * They are generated rather than collected, so no model has seen them, every answer is computed
 * by the code that made the problem, and the levels run from a few steps to more than a model can
 * do without working carefully. The hash of the pack is pinned by a test: change a family and it
 * is a new pack, with a new id.
 */
export interface ReasoningProblem {
  id: string;
  family: string;
  level: number;
  prompt: string;
  expected: string;
}

const PEOPLE = ['Ada', 'Bruno', 'Chidi', 'Dana', 'Emil', 'Farah', 'Goran', 'Hana'] as const;
const LEVELS = [1, 2, 3, 4, 5] as const;

interface Made {
  question: string;
  expected: string;
  /** What to write after "ANSWER:". */
  format: string;
}

/** Follow a small program on one number. */
function program(r: Random, level: number): Made {
  const steps = 3 + level * 2;
  const even = r.int(1, 9);
  const odd = r.int(1, 9);
  const limit = r.int(60, 90);
  const start = r.int(11, 49);
  let x = start;
  for (let i = 0; i < steps; i += 1) {
    if (x > limit) x -= limit;
    else if (x % 2 === 0) x = x / 2 + even;
    else x = x * 3 + odd;
  }
  return {
    question: [
      `Start with x = ${start}. Then do the following step exactly ${steps} times, using the first rule that applies each time:`,
      `1. If x is greater than ${limit}, subtract ${limit} from x.`,
      `2. Otherwise, if x is even, halve x and add ${even}.`,
      `3. Otherwise, multiply x by 3 and add ${odd}.`,
      `What is x after the last step?`,
    ].join('\n'),
    expected: String(x),
    format: 'the number',
  };
}

/** Keep track of what moved where. */
function swaps(r: Random, level: number): Made {
  const boxes = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].slice(0, 3 + Math.ceil(level * 0.8));
  const things = r
    .shuffle(['key', 'coin', 'ring', 'shell', 'stamp', 'button', 'marble'])
    .slice(0, boxes.length);
  const inside = [...things];
  const lines: string[] = [];
  const moves = 3 + level * 3;
  for (let i = 0; i < moves; i += 1) {
    const [a, b, c] = r.shuffle(boxes.map((_, index) => index)) as [number, number, number];
    if (level >= 3 && r.int(0, 2) === 0) {
      // A turns to B, B to C, C to A.
      const held = inside[c] as string;
      inside[c] = inside[b] as string;
      inside[b] = inside[a] as string;
      inside[a] = held;
      lines.push(
        `${i + 1}. At the same time, move what is in ${boxes[a]} to ${boxes[b]}, what is in ${boxes[b]} to ${boxes[c]}, and what is in ${boxes[c]} to ${boxes[a]}.`,
      );
    } else {
      [inside[a], inside[b]] = [inside[b] as string, inside[a] as string];
      lines.push(`${i + 1}. Swap the contents of ${boxes[a]} and ${boxes[b]}.`);
    }
  }
  return {
    question: [
      `${boxes.length} boxes each hold one thing: ${boxes.map((box, i) => `${box} holds the ${things[i]}`).join(', ')}. These moves are made in order:`,
      ...lines,
      `What does each box hold at the end, from box ${boxes[0]} to box ${boxes[boxes.length - 1]}?`,
    ].join('\n'),
    expected: inside.join(', '),
    format: `the ${boxes.length} things in box order, separated by commas, for example ${things.join(', ')}`,
  };
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

/** Work out the one order that fits every clue. */
function queue(r: Random, level: number): Made {
  const people = PEOPLE.slice(0, level + 2);
  const truth = r.shuffle(people);
  const at = (order: readonly string[], name: string) => order.indexOf(name);
  type Clue = { text: string; holds: (order: readonly string[]) => boolean };
  const pool: Clue[] = [];
  for (const a of people) {
    for (const b of people) {
      if (a === b) continue;
      const gap = at(truth, b) - at(truth, a);
      if (gap > 1) {
        pool.push({
          text: `${a} is somewhere ahead of ${b}, but not directly ahead.`,
          holds: (o) => at(o, b) - at(o, a) > 1,
        });
        pool.push({
          text: `Exactly ${gap - 1} ${gap === 2 ? 'person stands' : 'people stand'} between ${a} and ${b}.`,
          holds: (o) => Math.abs(at(o, b) - at(o, a)) === gap,
        });
      }
      if (Math.abs(gap) === 1 && a < b) {
        pool.push({
          text: `${a} and ${b} stand next to each other.`,
          holds: (o) => Math.abs(at(o, b) - at(o, a)) === 1,
        });
      }
      if (Math.abs(gap) > 1 && a < b) {
        pool.push({
          text: `${a} and ${b} do not stand next to each other.`,
          holds: (o) => Math.abs(at(o, b) - at(o, a)) !== 1,
        });
      }
    }
    const place = at(truth, a);
    if (place !== 0 && place !== people.length - 1) {
      pool.push({
        text: `${a} is neither first nor last.`,
        holds: (o) => at(o, a) !== 0 && at(o, a) !== o.length - 1,
      });
    }
    if (place !== 0) pool.push({ text: `${a} is not first.`, holds: (o) => at(o, a) !== 0 });
  }
  let left = permutations(people);
  const clues: Clue[] = [];
  for (const clue of r.shuffle(pool)) {
    if (left.length === 1) break;
    const next = left.filter((order) => clue.holds(order));
    if (next.length === left.length) continue;
    clues.push(clue);
    left = next;
  }
  // Drop the clues that turned out not to be needed.
  const all = permutations(people);
  for (let i = clues.length - 1; i >= 0; i -= 1) {
    const rest = clues.filter((_, j) => j !== i);
    if (all.filter((order) => rest.every((c) => c.holds(order))).length === 1) clues.splice(i, 1);
  }
  const fits = all.filter((order) => clues.every((c) => c.holds(order)));
  if (fits.length !== 1) throw new Error('A queue problem has more than one answer.');
  return {
    question: [
      `${people.length} people stand in a queue: ${people.join(', ')}. The first in the queue is at the front.`,
      ...clues.map((clue, i) => `${i + 1}. ${clue.text}`),
      'In what order do they stand, from first to last?',
    ].join('\n'),
    expected: (fits[0] as string[]).join(', '),
    format: 'the names from first to last, separated by commas',
  };
}

/** The shortest time to finish jobs that wait for each other. */
function project(r: Random, level: number): Made {
  const count = 3 + level * 2;
  const names = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
  const needs: number[][] = names.map(() => []);
  const days = names.map(() => r.int(2, 9));
  for (let i = 1; i < count; i += 1) {
    const wanted = r.int(i < 2 ? 0 : 1, Math.min(3, i));
    needs[i] = r
      .shuffle(Array.from({ length: i }, (_, j) => j))
      .slice(0, wanted)
      .sort((a, b) => a - b);
  }
  const done: number[] = [];
  names.forEach((_, i) => {
    done[i] = (days[i] ?? 0) + Math.max(0, ...(needs[i] ?? []).map((j) => done[j] ?? 0));
  });
  const order = r.shuffle(names.map((_, i) => i));
  return {
    question: [
      'A project has these jobs. A job starts as soon as every job it waits for is finished, and any number of jobs can run at the same time.',
      ...order.map((i) => {
        const waits = (needs[i] ?? []).map((j) => names[j]);
        return `- Job ${names[i]} takes ${days[i]} days and ${waits.length === 0 ? 'waits for nothing' : `waits for ${waits.join(' and ')}`}.`;
      }),
      'How many days does the whole project take?',
    ].join('\n'),
    expected: String(Math.max(...done)),
    format: 'the number of days',
  };
}

const FACING = ['north', 'east', 'south', 'west'] as const;

/** Walk a robot over a grid with walls that stop it. */
function robot(r: Random, level: number): Made {
  const size = 6 + level;
  let x = r.int(2, size - 1);
  let y = r.int(2, size - 1);
  let facing = r.int(0, 3);
  const start = `(${x}, ${y})`;
  const startFacing = FACING[facing];
  const lines: string[] = [];
  for (let i = 0; i < 3 + level * 2; i += 1) {
    const turn = r.int(0, 2);
    const steps = r.int(1, size - 2);
    const turning =
      turn === 0
        ? 'turn left'
        : turn === 1
          ? 'turn right'
          : i % 2 === 0
            ? 'turn around'
            : 'do not turn';
    if (turning === 'turn left') facing = (facing + 3) % 4;
    if (turning === 'turn right') facing = (facing + 1) % 4;
    if (turning === 'turn around') facing = (facing + 2) % 4;
    const dx = facing === 1 ? 1 : facing === 3 ? -1 : 0;
    const dy = facing === 0 ? 1 : facing === 2 ? -1 : 0;
    x = Math.min(size, Math.max(1, x + dx * steps));
    y = Math.min(size, Math.max(1, y + dy * steps));
    lines.push(
      `${i + 1}. ${turning[0]?.toUpperCase()}${turning.slice(1)}, then go forward ${steps}.`,
    );
  }
  return {
    question: [
      `A robot stands on a grid of ${size} by ${size} squares. Its position is (x, y), with x from 1 in the west to ${size} in the east, and y from 1 in the south to ${size} in the north. It starts at ${start}, facing ${startFacing}. When a wall is in the way it stops at the wall and drops the rest of that move.`,
      ...lines,
      'Where does it end, and which way does it face?',
    ].join('\n'),
    expected: `${x}, ${y}, ${FACING[facing]}`,
    format: 'x, y and the direction, separated by commas, for example 3, 4, north',
  };
}

/** The cheapest way between two towns, which is never the direct road and takes several roads. */
function roads(r: Random, level: number): Made {
  const towns = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gorse', 'Hazel', 'Ivy'].slice(
    0,
    4 + level,
  );
  const n = towns.length;
  const last = n - 1;
  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const edges: Array<[number, number, number]> = [];
    const add = (a: number, b: number, toll: number) => {
      const known = edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
      const ends = Math.min(a, b) === 0 && Math.max(a, b) === last;
      if (a !== b && !ends && !known) edges.push([a, b, toll]);
    };
    // A chain that joins every town, then shortcuts; no road joins the two ends directly.
    const chain = [0, ...r.shuffle(towns.map((_, i) => i).slice(1, last)), last];
    for (let i = 1; i < n; i += 1) add(chain[i - 1] as number, chain[i] as number, r.int(3, 9));
    for (let i = 0; i < n + level; i += 1) add(r.int(0, last), r.int(0, last), r.int(5, 19));
    // The lowest toll to each town, and the fewest roads that cost it.
    const best = towns.map((_, i) => ({ toll: i === 0 ? 0 : Infinity, hops: 0 }));
    for (let pass = 0; pass < n; pass += 1) {
      for (const [x, y, toll] of edges) {
        for (const [from, to] of [
          [x, y],
          [y, x],
        ] as const) {
          const a = best[from];
          const b = best[to];
          if (!a || !b) continue;
          const through = { toll: a.toll + toll, hops: a.hops + 1 };
          if (through.toll < b.toll || (through.toll === b.toll && through.hops < b.hops)) {
            best[to] = through;
          }
        }
      }
    }
    const answer = best[last];
    if (!answer || answer.hops < 2 + Math.floor(level / 2)) continue;
    return {
      question: [
        'These roads join towns, and each can be driven both ways for the toll given:',
        ...r.shuffle(edges).map(([a, b, toll]) => `- ${towns[a]} to ${towns[b]}: ${toll}`),
        `What is the lowest total toll for a trip from ${towns[0]} to ${towns[last]}?`,
      ].join('\n'),
      expected: String(answer.toll),
      format: 'the number',
    };
  }
  throw new Error('No roads problem with a long enough way was found.');
}

/** Who always tells the truth and who always lies. */
function liars(r: Random, level: number): Made {
  const people = PEOPLE.slice(0, 2 + level);
  const n = people.length;
  type Statement = { text: string; holds: (t: readonly boolean[]) => boolean };
  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const truth = people.map(() => r.int(0, 1) === 1);
    if (truth.every((t) => t) || truth.every((t) => !t)) continue;
    const said = people.map((_, who): Statement => {
      const others = r.shuffle(people.map((__, i) => i).filter((i) => i !== who));
      const a = others[0] as number;
      const b = others[1] as number;
      const options: Statement[] = [
        { text: `${people[a]} always lies.`, holds: (t) => !t[a] },
        { text: `${people[a]} always tells the truth.`, holds: (t) => t[a] === true },
        {
          text: `${people[a]} and ${people[b]} are of the same kind.`,
          holds: (t) => t[a] === t[b],
        },
        {
          text: `${people[a]} and ${people[b]} are of different kinds.`,
          holds: (t) => t[a] !== t[b],
        },
        {
          text: `At least one of ${people[a]} and ${people[b]} always lies.`,
          holds: (t) => !t[a] || !t[b],
        },
        {
          text: `Exactly ${truth.filter(Boolean).length} of the ${n} people always tell the truth.`,
          holds: (t) => t.filter(Boolean).length === truth.filter(Boolean).length,
        },
      ];
      const fitting = options.filter((option) => option.holds(truth) === truth[who]);
      return r.pick(fitting.length > 0 ? fitting : options);
    });
    const fits: boolean[][] = [];
    for (let mask = 0; mask < 1 << n; mask += 1) {
      const t = people.map((_, i) => ((mask >> i) & 1) === 1);
      if (said.every((statement, i) => statement.holds(t) === t[i])) fits.push(t);
    }
    const only = fits[0];
    if (fits.length !== 1 || !only) continue;
    const honest = people.filter((_, i) => only[i]);
    if (honest.length === 0) continue;
    return {
      question: [
        `Each of these ${n} people either always tells the truth or always lies. They say:`,
        ...said.map((statement, i) => `- ${people[i]}: "${statement.text}"`),
        'Who always tells the truth?',
      ].join('\n'),
      expected: honest.join(', '),
      format:
        'the names of everyone who always tells the truth, in alphabetical order, separated by commas',
    };
  }
  throw new Error('No liars problem with one answer was found.');
}

/** Pack a bag for the most value. */
function bag(r: Random, level: number): Made {
  const things = r
    .shuffle(['lamp', 'rope', 'stove', 'tent', 'radio', 'axe', 'kettle', 'blanket', 'map case'])
    .slice(0, 4 + level);
  const weights = things.map(() => r.int(2, 11));
  const values = things.map((_, i) => (weights[i] ?? 0) * 3 + r.int(-4, 7));
  const limit = Math.round(weights.reduce((a, b) => a + b, 0) * 0.5);
  let best = 0;
  for (let mask = 0; mask < 1 << things.length; mask += 1) {
    let weight = 0;
    let value = 0;
    things.forEach((_, i) => {
      if ((mask >> i) & 1) {
        weight += weights[i] ?? 0;
        value += values[i] ?? 0;
      }
    });
    if (weight <= limit) best = Math.max(best, value);
  }
  return {
    question: [
      `A bag carries at most ${limit} kg. There is one of each of these things, and each is either packed whole or left behind:`,
      ...things.map((thing, i) => `- ${thing}: ${weights[i]} kg, worth ${values[i]} points`),
      'What is the highest total worth the bag can carry?',
    ].join('\n'),
    expected: String(best),
    format: 'the number of points',
  };
}

const FAMILIES: ReadonlyArray<readonly [string, (r: Random, level: number) => Made]> = [
  ['program', program],
  ['swaps', swaps],
  ['queue', queue],
  ['project', project],
  ['robot', robot],
  ['roads', roads],
  ['liars', liars],
  ['bag', bag],
];

/** Level by level, each family in turn, so a race stopped early has still asked every kind. */
export const REASONING: readonly ReasoningProblem[] = LEVELS.flatMap((level) =>
  FAMILIES.map(([family, make], f): ReasoningProblem => {
    const made = make(seededRandom(28_000 + level * 100 + f), level);
    return {
      id: `reasoning/${family}-${level}`,
      family,
      level,
      prompt: `${made.question}\n\nWork it out, then end with one line that says ANSWER: followed by ${made.format}.`,
      expected: made.expected,
    };
  }),
);
