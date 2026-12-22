import { codeBlocks } from './codeQuality';

/**
 * Graded packs: prompts made of many problems with known answers, raced one problem per round so
 * every machine answers the same problem at the same time, and graded by a program, never by
 * another model. Each of this project's own packs tests one skill, with problems written or
 * generated here, so no model has seen them, from easy to hard enough that a strong model still
 * misses some. HumanEval (OpenAI, MIT licence) is the coding benchmark other tools and model cards
 * report as pass@1; it is kept for that comparison, and strong models solve nearly all of it. The
 * problems and their keys live on the server (`server/src/presets`); a pack never changes under
 * its id.
 */
export const PACK_IDS = [
  'reasoning',
  'instructions',
  'code-hard',
  'security',
  'recall',
  'maths',
  'physics',
  'intuition',
  'science',
  'patterns',
  'tricks',
  'spatial',
  'planning',
  'honesty',
  'tools',
  'bugfix',
  'languages',
  'humaneval-quick',
  'humaneval',
] as const;
export type PackId = (typeof PACK_IDS)[number];

/** The skills the Scorecard suites test, each by one pack; the Deep suites test all of `SKILLS`. */
const CORE = [
  { pack: 'reasoning', label: 'Reasoning' },
  { pack: 'instructions', label: 'Instructions' },
  { pack: 'code-hard', label: 'Code' },
  { pack: 'security', label: 'Security review' },
  { pack: 'recall', label: 'Long recall' },
] as const satisfies ReadonlyArray<{ pack: PackId; label: string }>;

/** Every skill a quality score can be made of. */
export const SKILLS = [
  ...CORE,
  { pack: 'maths', label: 'Maths' },
  { pack: 'physics', label: 'Physics' },
  { pack: 'intuition', label: 'Physical intuition' },
  { pack: 'science', label: 'Science' },
  { pack: 'patterns', label: 'Patterns' },
  { pack: 'tricks', label: 'Trick questions' },
  { pack: 'spatial', label: 'Spatial' },
  { pack: 'planning', label: 'Planning' },
  { pack: 'honesty', label: 'Honesty' },
  { pack: 'tools', label: 'Tool calling' },
  { pack: 'bugfix', label: 'Bug fixing' },
  { pack: 'languages', label: 'Languages' },
] as const satisfies ReadonlyArray<{ pack: PackId; label: string }>;
export const CORE_PACKS = CORE.map((skill) => skill.pack);
export type SkillPack = (typeof SKILLS)[number]['pack'];

export const HUMANEVAL_SIZE = 164;

/** Every fourth problem, from HumanEval/0: 41 problems, the same every time. */
export const HUMANEVAL_QUICK: readonly number[] = Array.from(
  { length: Math.ceil(HUMANEVAL_SIZE / 4) },
  (_, i) => i * 4,
);

/** How many problems, and so rounds, each pack has. */
export const PACK_SIZES: Readonly<Record<PackId, number>> = {
  reasoning: 40,
  instructions: 30,
  'code-hard': 20,
  security: 30,
  recall: 20,
  maths: 20,
  physics: 20,
  intuition: 20,
  science: 20,
  patterns: 20,
  tricks: 20,
  spatial: 20,
  planning: 20,
  honesty: 20,
  tools: 20,
  bugfix: 20,
  languages: 20,
  'humaneval-quick': HUMANEVAL_QUICK.length,
  humaneval: HUMANEVAL_SIZE,
};

export function isPack(preset: string): preset is PackId {
  return (PACK_IDS as readonly string[]).includes(preset);
}

/** The coding preset whose answers are graded too, though its rounds all ask the same task. */
export const GRADED_TASK = 'code';

/** One coding problem, as the server holds it. */
export interface CodeProblem {
  /** `HumanEval/0` … `HumanEval/163`, or `code-hard/duration` and the like. */
  id: string;
  /** The signature and docstring the model completes. */
  prompt: string;
  /** The function the tests call. */
  entryPoint: string;
  /** Defines `check(candidate)`, which asserts on the function. */
  test: string;
  /** The reference solution, whole or as the function's body; tests run it to prove the key. */
  solution: string;
}

/**
 * The prompt a chat model gets for a problem: EvalPlus's instruction for chat models, so answers
 * come as a script in a code block, with the problem's signature and docstring in it.
 */
export function codePrompt(problem: Pick<CodeProblem, 'prompt'>): string {
  return `Please provide a self-contained Python script that solves the following problem in a markdown code block:\n\`\`\`python\n${problem.prompt.trim()}\n\`\`\``;
}

/** How an answer did against its problem's key. */
export const GRADE_STATUSES = [
  'pass',
  'fail',
  'error',
  'timeout',
  'no-code',
  'no-answer',
  'unavailable',
] as const;
export type GradeStatus = (typeof GRADE_STATUSES)[number];

export interface RunGrade {
  pack: PackId | typeof GRADED_TASK;
  /** The problem, such as `HumanEval/12` or `reasoning/roads-3`. */
  item: string;
  status: GradeStatus;
  /** Counted towards the pass rate: false only when the grader itself could not run. */
  counted: boolean;
  passed: boolean;
  /** Why it did not pass: the end of an error, the rules it broke, or what was expected. */
  detail: string | null;
  /** How long the code ran in the sandbox; null for a pack without code. */
  ms: number | null;
  /**
   * How a security review went wrong: a hole not seen, one that is not there, or misread. For an
   * honesty question: an answer made up, or one held back that the text gives.
   */
  mistake?: ReviewMistake;
}

export const REVIEW_MISTAKES = [
  'missed',
  'false-alarm',
  'misread',
  'made-up',
  'held-back',
] as const;
export type ReviewMistake = (typeof REVIEW_MISTAKES)[number];

/** The mistakes counted for a pack, in the order they are shown. */
export const PACK_MISTAKES: Readonly<Partial<Record<PackId, readonly ReviewMistake[]>>> = {
  security: ['missed', 'false-alarm', 'misread'],
  honesty: ['made-up', 'held-back'],
};

export const GRADE_LABELS: Readonly<Record<GradeStatus, string>> = {
  pass: 'Right',
  fail: 'Wrong',
  error: 'Did not run',
  timeout: 'Timed out',
  'no-code': 'No code',
  'no-answer': 'No answer',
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
