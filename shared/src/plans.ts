/**
 * The planning pack's puzzles. A plan is checked by carrying it out, so any plan that keeps the
 * rules and reaches the goal within the limit passes, not only the one its author had in mind.
 */
export type PlanPuzzle =
  | { puzzle: 'jugs'; sizes: readonly number[]; target: number; limit: number }
  | {
      puzzle: 'blocks';
      start: ReadonlyArray<readonly string[]>;
      goal: ReadonlyArray<readonly string[]>;
      limit: number;
    }
  | { puzzle: 'maze'; rows: readonly string[]; limit: number }
  | {
      puzzle: 'lamps';
      on: readonly boolean[];
      wires: ReadonlyArray<readonly number[]>;
      limit: number;
    };

const JUGS = 'ABCD';
/** A state is a string, so a search can remember where it has been. */
type Step = (state: string, move: string) => string | null;

interface Game {
  start: string;
  step: Step;
  done: (state: string) => boolean;
  moves: (state: string) => string[];
}

const stacksText = (stacks: ReadonlyArray<readonly string[]>) =>
  stacks
    .filter((stack) => stack.length > 0)
    .map((stack) => stack.join(''))
    .sort()
    .join('|');

function mazeGame(rows: readonly string[]): Game {
  const find = (mark: string) => {
    const y = rows.findIndex((row) => row.includes(mark));
    return `${rows[y]?.indexOf(mark)},${y}`;
  };
  const by: Record<string, readonly [number, number]> = {
    U: [0, -1],
    D: [0, 1],
    L: [-1, 0],
    R: [1, 0],
  };
  return {
    start: `${find('S')},0`,
    moves: () => ['U', 'D', 'L', 'R'],
    step: (state, move) => {
      const [x = 0, y = 0, key = 0] = state.split(',').map(Number);
      const delta = by[move];
      if (!delta) return null;
      const [nx, ny] = [x + delta[0], y + delta[1]];
      const cell = rows[ny]?.[nx];
      if (cell === undefined || cell === '#' || (cell === 'O' && key === 0)) return null;
      return `${nx},${ny},${cell === 'K' ? 1 : key}`;
    },
    done: (state) => state.startsWith(`${find('G')},`),
  };
}

function gameOf(p: PlanPuzzle): Game {
  switch (p.puzzle) {
    case 'jugs': {
      const names = [...JUGS].slice(0, p.sizes.length);
      return {
        start: p.sizes.map(() => 0).join(','),
        moves: () =>
          names.flatMap((a) => [
            `FILL ${a}`,
            `EMPTY ${a}`,
            ...names.filter((b) => b !== a).map((b) => `POUR ${a} ${b}`),
          ]),
        step: (state, move) => {
          const now = state.split(',').map(Number);
          const [verb, a = '', b = ''] = move.split(' ');
          const i = names.indexOf(a);
          if (i < 0) return null;
          if (verb === 'FILL' && !b) now[i] = p.sizes[i] ?? 0;
          else if (verb === 'EMPTY' && !b) now[i] = 0;
          else if (verb === 'POUR') {
            const j = names.indexOf(b);
            if (j < 0 || j === i) return null;
            const moved = Math.min(now[i] ?? 0, (p.sizes[j] ?? 0) - (now[j] ?? 0));
            now[i] = (now[i] ?? 0) - moved;
            now[j] = (now[j] ?? 0) + moved;
          } else return null;
          return now.join(',');
        },
        done: (state) => state.split(',').map(Number).includes(p.target),
      };
    }
    case 'blocks': {
      const goal = stacksText(p.goal);
      return {
        start: stacksText(p.start),
        moves: (state) => {
          const tops = state.split('|').map((stack) => stack.slice(-1));
          return tops.flatMap((a) => [
            `MOVE ${a} TABLE`,
            ...tops.filter((b) => b !== a).map((b) => `MOVE ${a} ${b}`),
          ]);
        },
        step: (state, move) => {
          const [verb, block = '', to = ''] = move.split(' ');
          const stacks = state.split('|').map((stack) => [...stack]);
          const from = stacks.find((stack) => stack.at(-1) === block);
          if (verb !== 'MOVE' || !from) return null;
          const target = to === 'TABLE' ? null : stacks.find((stack) => stack.at(-1) === to);
          if (target === undefined || target === from) return null;
          from.pop();
          if (target) target.push(block);
          else stacks.push([block]);
          return stacksText(stacks);
        },
        done: (state) => state === goal,
      };
    }
    case 'maze':
      return mazeGame(p.rows);
    case 'lamps':
      return {
        start: p.on.map((on) => (on ? '1' : '0')).join(''),
        moves: () => p.wires.map((_, i) => String(i + 1)),
        step: (state, move) => {
          const wires = /^\d+$/.test(move) ? p.wires[Number(move) - 1] : undefined;
          if (!wires) return null;
          return [...state]
            .map((lamp, i) => (wires.includes(i + 1) ? (lamp === '1' ? '0' : '1') : lamp))
            .join('');
        },
        done: (state) => !state.includes('0'),
      };
  }
}

/** The moves of a plan as written: words split at commas, a maze's as single letters. */
function movesOf(p: PlanPuzzle, plan: string): string[] {
  const text = plan.toUpperCase().trim();
  if (p.puzzle === 'maze') return [...text.replace(/[\s,]+/g, '')];
  return text
    .split(/[,;]/)
    .map((move) => move.trim())
    .filter(Boolean)
    .map((move) => move.replace(/\s+/g, ' ').replace(/ (?:TO|INTO|ONTO|ON) (?:THE )?/, ' '));
}

/** Why a plan fails, or null when it reaches the goal within the limit. */
export function planProblem(p: PlanPuzzle, plan: string): string | null {
  const game = gameOf(p);
  const moves = movesOf(p, plan);
  let state = game.start;
  if (moves.length > p.limit) return `it takes ${moves.length} moves; the limit is ${p.limit}`;
  for (const [i, move] of moves.entries()) {
    const next = game.step(state, move);
    if (next === null) return `move ${i + 1}, ${move.slice(0, 40)}, is not possible`;
    state = next;
    if (game.done(state)) {
      return i === moves.length - 1 || p.puzzle === 'jugs' ? null : 'it goes on after the goal';
    }
  }
  return 'it does not reach the goal';
}

/** A shortest plan by breadth-first search, or null when there is none. */
export function shortestPlan(p: PlanPuzzle): string[] | null {
  const game = gameOf(p);
  const from = new Map<string, { state: string; move: string } | null>([[game.start, null]]);
  const queue = [game.start];
  for (const state of queue) {
    if (game.done(state)) {
      const moves: string[] = [];
      for (let at = from.get(state); at; at = from.get(at.state)) moves.unshift(at.move);
      return moves;
    }
    for (const move of game.moves(state)) {
      const next = game.step(state, move);
      if (next !== null && !from.has(next)) {
        from.set(next, { state, move });
        queue.push(next);
      }
    }
  }
  return null;
}
