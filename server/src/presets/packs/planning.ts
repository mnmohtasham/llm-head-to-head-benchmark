import { shortestPlan, type PlanPuzzle } from '@duel/shared';
import { ending } from './ask';
import { seededRandom, type Random } from './random';

/**
 * The planning pack: four kinds of puzzle at five levels. A plan passes when it works, whatever
 * its order; the limit is the shortest possible plus two, except in a maze, where it is the
 * shortest. `reference` is a shortest plan, found by searching every state.
 */
export interface PlanProblem {
  id: string;
  prompt: string;
  puzzle: PlanPuzzle;
  reference: string;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
type Unlimited<T> = T extends unknown ? Omit<T, 'limit'> : never;

function jugs(r: Random, level: number): Unlimited<PlanPuzzle> {
  const sizes = [r.int(3, 6 + level), r.int(5, 9 + level)];
  if (level > 3) sizes.push(r.int(7, 16));
  return { puzzle: 'jugs', sizes, target: r.int(1, Math.max(...sizes)) };
}

function blocks(r: Random, level: number): Unlimited<PlanPuzzle> {
  const names = [...'ABCDEFG'].slice(0, 3 + Math.ceil(level / 2));
  const deal = () => {
    const stacks: string[][] = [[], [], []];
    for (const name of r.shuffle(names)) stacks[r.int(0, 2)]?.push(name);
    return stacks.filter((stack) => stack.length > 0);
  };
  return { puzzle: 'blocks', start: deal(), goal: deal() };
}

function maze(r: Random, level: number): Unlimited<PlanPuzzle> {
  const size = 4 + level;
  const cells = r.shuffle(range(size * size));
  const marks = [...(level > 2 ? 'SGKO' : 'SG'), ...'#'.repeat(Math.floor(size * size * 0.3))];
  const flat = range(size * size).map(() => '.');
  marks.forEach((mark, i) => (flat[cells[i] ?? 0] = mark));
  return {
    puzzle: 'maze',
    rows: range(size).map((y) => flat.slice(y * size, (y + 1) * size).join('')),
  };
}

function lamps(r: Random, level: number): Unlimited<PlanPuzzle> {
  const n = 4 + level;
  return {
    puzzle: 'lamps',
    on: range(n).map(() => r.int(0, 1) === 1),
    wires: range(n).map(() =>
      r
        .shuffle(range(n).map((i) => i + 1))
        .slice(0, r.int(2, 3 + (level > 2 ? 1 : 0)))
        .sort((a, b) => a - b),
    ),
  };
}

const stackText = (stacks: ReadonlyArray<readonly string[]>) =>
  stacks.map((stack) => `- ${stack.join(', ')}`).join('\n');

function describe(p: PlanPuzzle): string {
  switch (p.puzzle) {
    case 'jugs':
      return `You have a tap, a drain and these empty, unmarked jugs: ${p.sizes.map((size, i) => `${'ABCD'[i]} holds ${size} litres`).join(', ')}. The moves are FILL A (fill jug A to the brim), EMPTY A (pour it all away) and POUR A B (pour from A into B until A is empty or B is full), with any jugs. Get exactly ${p.target} litres into one of the jugs, in at most ${p.limit} moves.\n\n${ending('the moves in order, separated by commas, for example FILL A, POUR A B')}`;
    case 'blocks':
      return `Blocks stand in stacks on a table, each stack written from bottom to top:\n${stackText(p.start)}\nThe moves are MOVE X Y (put block X on top of block Y) and MOVE X TABLE (put X on the table). Only a block with nothing on it can be moved, and only onto a block with nothing on it. There is always room on the table. Reach exactly these stacks, in any order on the table, in at most ${p.limit} moves:\n${stackText(p.goal)}\n\n${ending('the moves in order, separated by commas, for example MOVE A B, MOVE C TABLE')}`;
    case 'maze':
      return `A robot stands on S in this grid and must reach G:\n\n${p.rows.join('\n')}\n\nIt moves one square at a time: U (up), D (down), L (left), R (right). It cannot leave the grid or enter a # square.${p.rows.some((row) => row.includes('K')) ? ' The square O is a locked door: the robot can enter it only after it has been on K, where the key lies.' : ''} Its battery lasts for ${p.limit} moves, which is just enough.\n\n${ending('the moves as letters without spaces, for example RRDL')}`;
    case 'lamps':
      return `${p.on.length} lamps are numbered 1 to ${p.on.length}. ${p.on.map((on, i) => `Lamp ${i + 1} is ${on ? 'on' : 'off'}`).join(', ')}. Each switch flips some lamps, from on to off or from off to on:\n${p.wires.map((wire, i) => `- switch ${i + 1} flips lamps ${wire.join(', ')}`).join('\n')}\nTurn all the lamps on with at most ${p.limit} presses.\n\n${ending('the switches to press in order, separated by commas, for example 2, 5')}`;
  }
}

const KINDS = { jugs, blocks, maze, lamps };

export const PLANNING: readonly PlanProblem[] = [1, 2, 3, 4, 5].flatMap((level) =>
  Object.entries(KINDS).map(([name, make], k): PlanProblem => {
    const r = seededRandom(64_000 + level * 10 + k);
    // The fewest moves a puzzle of this kind and level must need.
    const least = {
      jugs: 1 + level,
      blocks: 2 + level,
      maze: 4 + level * 2,
      lamps: 1 + Math.ceil(level / 2),
    }[name as keyof typeof KINDS];
    for (;;) {
      const made = { ...make(r, level), limit: 99 } as PlanPuzzle;
      const plan = shortestPlan(made);
      if (!plan || plan.length < least || plan.length > least + 3) continue;
      // With a door on the map, the way must lead through it.
      if (made.puzzle === 'maze' && level > 2) {
        const shut = { ...made, rows: made.rows.map((row) => row.replace('O', '#')) };
        if (shortestPlan(shut)) continue;
      }
      const puzzle = { ...made, limit: plan.length + (made.puzzle === 'maze' ? 0 : 2) };
      return {
        id: `planning/${name}-${level}`,
        prompt: describe(puzzle),
        puzzle,
        reference: plan.join(made.puzzle === 'maze' ? '' : ', '),
      };
    }
  }),
);
