import {
  codePrompt,
  isPack,
  packProblems,
  type CodeProblem,
  type PackId,
  type TextConfig,
} from '@duel/shared';
import problems from './presets/humaneval.json' with { type: 'json' };

/** HumanEval's 164 problems (OpenAI, MIT licence: `presets/HUMANEVAL-LICENSE`). */
export const HUMANEVAL: readonly CodeProblem[] = problems;

/** The problem a pack's round asks: round 0 is the pack's first problem. */
export function packProblem(pack: PackId, round: number): CodeProblem {
  const order = packProblems(pack);
  const index = order[round % order.length] ?? 0;
  const problem = HUMANEVAL[index];
  if (!problem) throw new Error(`HumanEval has no problem ${index}.`);
  return problem;
}

/** How many rounds a pack's race has: one per problem. */
export function packRounds(pack: PackId): number {
  return packProblems(pack).length;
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
  return { ...config, prompt: codePrompt(packProblem(config.preset, round)) };
}
