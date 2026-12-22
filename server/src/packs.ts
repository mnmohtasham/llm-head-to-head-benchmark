import {
  codePrompt,
  GRADED_TASK,
  HUMANEVAL_QUICK,
  isPack,
  PACK_SIZES,
  type CodeProblem,
  type PackId,
  type PlanPuzzle,
  type PlantedHole,
  type Rule,
  type TextConfig,
  type WantedCall,
} from '@duel/shared';
import problems from './presets/humaneval.json' with { type: 'json' };
import type { AskProblem } from './presets/packs/ask';
import { BUGFIX } from './presets/packs/bugfix';
import { CODE_HARD } from './presets/packs/code-hard';
import { HONESTY } from './presets/packs/honesty';
import { INTUITION } from './presets/packs/intuition';
import { LANGUAGES } from './presets/packs/languages';
import { MATHS } from './presets/packs/maths';
import { PATTERNS } from './presets/packs/patterns';
import { PHYSICS } from './presets/packs/physics';
import { PLANNING } from './presets/packs/planning';
import { SCIENCE } from './presets/packs/science';
import { SPATIAL } from './presets/packs/spatial';
import { TRICKS } from './presets/packs/tricks';
import { TOOL_CALLS } from './presets/packs/tools';
import { INSTRUCTIONS } from './presets/packs/instructions';
import { REASONING } from './presets/packs/reasoning';
import { RECALL } from './presets/packs/recall';
import { SECURITY } from './presets/packs/security';

/** HumanEval's 164 problems (OpenAI, MIT licence: `presets/HUMANEVAL-LICENSE`). */
export const HUMANEVAL: readonly CodeProblem[] = problems;

/** What a problem's answer is checked against. */
export type AnswerKey =
  /** Code that has to pass hidden tests, in the sandbox. */
  | { kind: 'code'; problem: CodeProblem }
  /** One exact answer after "ANSWER:". */
  | { kind: 'answer'; expected: string; accept?: readonly string[] }
  /** A number in a given unit, within 2 percent. */
  | { kind: 'measure'; expected: number; unit: string }
  /** A plan that has to work when it is carried out. */
  | { kind: 'plan'; puzzle: PlanPuzzle }
  /** One tool call, or null for none, after "CALL:". */
  | { kind: 'call'; call: WantedCall }
  /** Rules the reply has to follow, every one. */
  | { kind: 'rules'; rules: readonly Rule[] }
  /** The hole planted in a file, or null for a safe one, after "VERDICT:". */
  | { kind: 'verdict'; hole: PlantedHole | null };

export interface PackItem {
  id: string;
  prompt: string;
  key: AnswerKey;
  /** A reply that passes, for the tests that prove the keys and for the stand-in machines. */
  reference: string;
}

const codeItem = (problem: CodeProblem): PackItem => {
  const whole = problem.solution.includes(`def ${problem.entryPoint}(`)
    ? problem.solution
    : `${problem.prompt}${problem.solution}`;
  return {
    id: problem.id,
    prompt: codePrompt(problem),
    key: { kind: 'code', problem },
    reference: `\`\`\`python\n${whole.trim()}\n\`\`\``,
  };
};

const answerItem = (problem: AskProblem): PackItem => ({
  id: problem.id,
  prompt: problem.prompt,
  key: {
    kind: 'answer',
    expected: problem.expected,
    ...(problem.accept ? { accept: problem.accept } : {}),
  },
  reference: `ANSWER: ${problem.expected}`,
});

const humaneval = HUMANEVAL.map(codeItem);

/** Every pack's problems, in the order its rounds ask them. */
export const PACKS: Readonly<Record<PackId, readonly PackItem[]>> = {
  reasoning: REASONING.map(answerItem),
  instructions: INSTRUCTIONS.map(({ id, prompt, rules, reference }) => ({
    id,
    prompt,
    key: { kind: 'rules', rules },
    reference,
  })),
  'code-hard': CODE_HARD.map(codeItem),
  security: SECURITY.map(({ id, prompt, hole }) => ({
    id,
    prompt,
    key: { kind: 'verdict', hole },
    reference: hole ? `VERDICT: ${hole.kind} line ${hole.lines[0]}` : 'VERDICT: SAFE',
  })),
  recall: RECALL.map(answerItem),
  maths: MATHS.map(answerItem),
  physics: PHYSICS.map(({ id, prompt, expected, unit }) => ({
    id,
    prompt,
    key: { kind: 'measure', expected, unit },
    reference: `ANSWER: ${Number(expected.toPrecision(3))} ${unit}`,
  })),
  intuition: INTUITION.map(answerItem),
  science: SCIENCE.map(answerItem),
  patterns: PATTERNS.map(answerItem),
  tricks: TRICKS.map(answerItem),
  spatial: SPATIAL.map(answerItem),
  planning: PLANNING.map(({ id, prompt, puzzle, reference }) => ({
    id,
    prompt,
    key: { kind: 'plan', puzzle },
    reference: `ANSWER: ${reference}`,
  })),
  honesty: HONESTY.map(answerItem),
  tools: TOOL_CALLS.map(({ id, prompt, call }) => ({
    id,
    prompt,
    key: { kind: 'call', call },
    reference: `CALL: ${call ? JSON.stringify(call) : 'NONE'}`,
  })),
  bugfix: BUGFIX.map(({ problem, prompt }) => ({ ...codeItem(problem), prompt })),
  languages: LANGUAGES.map(answerItem),
  'humaneval-quick': HUMANEVAL_QUICK.map((n) => humaneval[n]).filter(
    (item): item is PackItem => item !== undefined,
  ),
  humaneval,
};

/**
 * The hidden tests of the Code preset, whose text was fixed long before it was graded. Its answers
 * may return lists or tuples, since the prompt does not say which.
 */
export const CODE_TASK: CodeProblem = {
  id: 'code/merge_intervals',
  prompt: 'def merge_intervals(intervals):\n',
  entryPoint: 'merge_intervals',
  solution:
    'def merge_intervals(intervals):\n    merged = []\n    for start, end in sorted(intervals):\n        if merged and start <= merged[-1][1]:\n            merged[-1][1] = max(merged[-1][1], end)\n        else:\n            merged.append([start, end])\n    return merged',
  test: `def check(candidate):
    def run(intervals):
        return [list(pair) for pair in candidate([list(pair) for pair in intervals])]
    assert run([]) == []
    assert run([[1, 3]]) == [[1, 3]]
    assert run([[1, 3], [2, 6], [8, 10], [15, 18]]) == [[1, 6], [8, 10], [15, 18]]
    assert run([[1, 4], [4, 5]]) == [[1, 5]]
    assert run([[8, 10], [1, 3], [2, 6]]) == [[1, 6], [8, 10]]
    assert run([[1, 10], [2, 3], [4, 5]]) == [[1, 10]]
    assert run([[5, 5], [5, 5], [6, 6]]) == [[5, 5], [6, 6]]
    assert run([[-5, -1], [-3, 0], [2, 2]]) == [[-5, 0], [2, 2]]
    assert run([[1, 2], [3, 4]]) == [[1, 2], [3, 4]]`,
};

/** The problem a pack's round asks: round 0 is the pack's first. */
export function packItem(pack: PackId, round: number): PackItem {
  const items = PACKS[pack];
  const item = items[round % items.length];
  if (!item) throw new Error(`The pack ${pack} has no problems.`);
  return item;
}

/** What a round's answer is checked against, or null when the prompt is not graded. */
export function gradedItem(
  preset: TextConfig['preset'],
  round: number,
): { pack: PackId | typeof GRADED_TASK; item: Pick<PackItem, 'id' | 'key'> } | null {
  if (isPack(preset)) return { pack: preset, item: packItem(preset, round) };
  if (preset === GRADED_TASK) {
    return {
      pack: GRADED_TASK,
      item: { id: CODE_TASK.id, key: { kind: 'code', problem: CODE_TASK } },
    };
  }
  return null;
}

/** How many rounds a pack's race has: one per problem. */
export function packRounds(pack: PackId): number {
  return PACK_SIZES[pack];
}

/**
 * The text config of one round: for a pack, its problem's prompt in place of the race's; for any
 * other prompt, the race's own.
 */
export function roundConfig<T extends Pick<TextConfig, 'preset' | 'prompt'>>(
  config: T,
  round: number,
): T {
  if (!isPack(config.preset)) return config;
  return { ...config, prompt: packItem(config.preset, round).prompt };
}

/** The pack problem a prompt asks, for the stand-in machines; null for any other prompt. */
export function itemOf(prompt: string): PackItem | null {
  for (const items of Object.values(PACKS)) {
    const item = items.find((entry) => prompt.includes(entry.prompt));
    if (item) return item;
  }
  return null;
}
