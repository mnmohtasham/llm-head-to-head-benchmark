import { codeBlocks } from './codeQuality';

/**
 * Graded packs: prompt presets made of many problems with known answers, raced one problem per
 * round so every machine answers the same problem at the same time, and graded by running the
 * answer. HumanEval (OpenAI, MIT licence) is the coding benchmark other tools and model cards
 * report as pass@1, so a number from here sits next to theirs. Its problems live on the server
 * (`server/src/presets/humaneval.json`); the ids and the subset are here, since they never change.
 */
export const PACK_IDS = ['humaneval', 'humaneval-quick'] as const;
export type PackId = (typeof PACK_IDS)[number];

export const HUMANEVAL_SIZE = 164;

/** Every fourth problem, from HumanEval/0: 41 problems, the same every time. */
export const HUMANEVAL_QUICK: readonly number[] = Array.from(
  { length: Math.ceil(HUMANEVAL_SIZE / 4) },
  (_, i) => i * 4,
);

export function isPack(preset: string): preset is PackId {
  return (PACK_IDS as readonly string[]).includes(preset);
}

/** The HumanEval problem numbers a pack asks, in the order its rounds ask them. */
export function packProblems(pack: PackId): readonly number[] {
  return pack === 'humaneval'
    ? Array.from({ length: HUMANEVAL_SIZE }, (_, i) => i)
    : HUMANEVAL_QUICK;
}

/** One HumanEval problem, as the server holds it. */
export interface CodeProblem {
  /** `HumanEval/0` … `HumanEval/163`. */
  id: string;
  /** The signature and docstring the model completes. */
  prompt: string;
  /** The function the tests call. */
  entryPoint: string;
  /** Defines `check(candidate)`, which asserts on the function. */
  test: string;
  /** The reference solution's body, which the grader's own tests run to prove the sandbox. */
  solution: string;
}

/**
 * The prompt a chat model gets for a problem: EvalPlus's instruction for chat models, so answers
 * come as a script in a code block, with the problem's signature and docstring in it.
 */
export function codePrompt(problem: Pick<CodeProblem, 'prompt'>): string {
  return `Please provide a self-contained Python script that solves the following problem in a markdown code block:\n\`\`\`python\n${problem.prompt.trim()}\n\`\`\``;
}

/** How an answer did against a problem's hidden tests. */
export type GradeStatus = 'pass' | 'fail' | 'error' | 'timeout' | 'no-code' | 'unavailable';

export interface RunGrade {
  pack: PackId;
  /** The problem, such as `HumanEval/12`. */
  item: string;
  status: GradeStatus;
  /** Counted towards the pass rate: false only when the grader itself could not run. */
  counted: boolean;
  passed: boolean;
  /** The end of the error, for a failure; why there was nothing to run, for no code. */
  detail: string | null;
  /** How long the code ran in the sandbox. */
  ms: number | null;
}

export const GRADE_LABELS: Readonly<Record<GradeStatus, string>> = {
  pass: 'Passed',
  fail: 'Failed a test',
  error: 'Did not run',
  timeout: 'Timed out',
  'no-code': 'No code',
  unavailable: 'Not graded',
};

const PYTHON_FENCE = /^(?:python3?|py)?$/i;

/** The import lines at the top of a problem, which a model's script often leaves out. */
export function problemImports(prompt: string): string[] {
  return prompt
    .split('\n')
    .filter((line) => /^(?:import\s+\w|from\s+[\w.]+\s+import\s)/.test(line))
    .map((line) => line.trimEnd());
}

/**
 * The program that grades an answer, in two parts: `setup`, the answer's code with the problem's
 * imports before it, and `check`, the problem's tests ending in `check(entry_point)`. The code is
 * the last Python code block that defines the function, else the last Python block, else the whole
 * answer when it defines the function bare. A block without the function's `def` is taken for its
 * body, after the signature. Null when the answer holds no code.
 */
export function gradingProgram(
  answer: string,
  problem: Pick<CodeProblem, 'prompt' | 'entryPoint' | 'test'>,
): { setup: string; check: string } | null {
  const defines = new RegExp(`^\\s*(?:async\\s+)?def\\s+${problem.entryPoint}\\s*\\(`, 'm');
  const blocks = codeBlocks(answer).filter(
    (block) => PYTHON_FENCE.test(block.lang) && block.code.trim(),
  );
  let code =
    [...blocks].reverse().find((block) => defines.test(block.code))?.code ??
    blocks[blocks.length - 1]?.code ??
    (defines.test(answer) ? answer : null);
  if (code === null || code.trim() === '') return null;
  if (!defines.test(code)) code = `${problem.prompt}${code}`;
  return {
    setup: [...problemImports(problem.prompt), '', code.trimEnd(), ''].join('\n'),
    check: [problem.test.trim(), '', `check(${problem.entryPoint})`, ''].join('\n'),
  };
}

/** The 95% Wilson interval of a pass rate, in percent; null with no answers. */
export function passInterval(passed: number, total: number): { low: number; high: number } | null {
  if (total <= 0) return null;
  const z = 1.959964;
  const p = passed / total;
  const denominator = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  return { low: Math.max(0, centre - half) * 100, high: Math.min(1, centre + half) * 100 };
}

/**
 * The exact two-sided McNemar test on paired answers: `onlyA` problems only machine A solved,
 * `onlyB` only machine B. The p-value of a split at least this uneven if the two were as good.
 */
export function mcnemarP(onlyA: number, onlyB: number): number {
  const n = onlyA + onlyB;
  if (n === 0) return 1;
  const k = Math.min(onlyA, onlyB);
  // Sum of the binomial(n, 1/2) tail up to k, doubled, in logs to stay finite for large n.
  let logChoose = 0;
  let tail = 0;
  for (let i = 0; i <= k; i += 1) {
    if (i > 0) logChoose += Math.log(n - i + 1) - Math.log(i);
    tail += Math.exp(logChoose - n * Math.LN2);
  }
  return Math.min(1, 2 * tail);
}
