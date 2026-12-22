import {
  ISLAND_DAY_NIGHT_PROMPT,
  ISLAND_LARGE_PROMPT,
  ISLAND_MEDIUM_PROMPT,
} from './islandPrompts';

/**
 * Prompt presets. The long ones are cut from the start of Mill's "On Liberty", which the server
 * holds, and end with a fixed instruction; their exact token count comes from each machine's own
 * tokenizer in pre-flight.
 */
export const PRESET_IDS = [
  'short',
  'long-8k',
  'long-32k',
  'puzzle',
  'code',
  'island-medium',
  'island-large',
  'island-day-night',
  'fixed-length',
  'speed-4k',
  'speed-16k',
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
  'custom',
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** What a prompt is for, in the order the form lists them. */
export const PRESET_GROUPS = [
  { id: 'speed', label: 'Speed: the machine' },
  { id: 'graded', label: 'Graded: the model’s answers' },
  { id: 'deep', label: 'Graded: more skills' },
  { id: 'coding', label: 'Coding tasks' },
  { id: 'other', label: 'Other prompts' },
] as const;
export type PresetGroup = (typeof PRESET_GROUPS)[number]['id'];

export interface PresetInfo {
  id: PresetId;
  label: string;
  group: PresetGroup;
  description: string;
}

export const PRESETS: readonly PresetInfo[] = [
  {
    id: 'fixed-length',
    label: 'Speed · short',
    group: 'speed',
    description:
      'Writing speed alone: a one-line prompt no model finishes, so every machine writes exactly Max tokens. Takes output length out of the comparison.',
  },
  {
    id: 'speed-4k',
    label: 'Speed · 4K',
    group: 'speed',
    description:
      'About 4,000 tokens to read, then exactly Max tokens to write: how fast the machine reads, and how fast it writes with that much behind it.',
  },
  {
    id: 'speed-16k',
    label: 'Speed · 16K',
    group: 'speed',
    description:
      'The same with about 16,000 tokens to read, as in a long chat or a coding agent. Needs a context of 17,000 tokens or more.',
  },
  {
    id: 'reasoning',
    label: 'Reasoning',
    group: 'graded',
    description:
      '40 puzzles with one exact answer, one a round: tracing a small program, swaps, queues, schedules, routes, liars, packing. Generated for this test, so no model has seen them, in five levels from easy to hard.',
  },
  {
    id: 'instructions',
    label: 'Instructions',
    group: 'graded',
    description:
      '30 short writing tasks with several rules each, such as word counts, exact lines, valid JSON or letters to avoid. A program checks every rule, and an answer passes only when it keeps them all.',
  },
  {
    id: 'code-hard',
    label: 'Code · hard',
    group: 'graded',
    description:
      '20 Python functions, each a page of rules that interact. Every answer runs against hidden tests in a sandbox. Written for this test, for models that solve nearly all of HumanEval.',
  },
  {
    id: 'security',
    label: 'Security review',
    group: 'graded',
    description:
      '30 short files to review: 15 with one planted vulnerability, and the same 15 with it fixed. The model must name the kind and the line, or call the file safe, so false alarms cost as much as misses.',
  },
  {
    id: 'recall',
    label: 'Long recall · 6K',
    group: 'graded',
    description:
      '20 questions, each about two dozen notes hidden in some 6,000 tokens of a book. Shows what a quantized KV cache or a shortened context loses.',
  },
  {
    id: 'humaneval-quick',
    label: 'HumanEval · quick',
    group: 'graded',
    description:
      'Code correctness on 41 of HumanEval’s 164 Python problems (every fourth), one a round, each answer run against the problem’s hidden tests in a sandbox. Good for small models; strong ones solve nearly all of it.',
  },
  {
    id: 'humaneval',
    label: 'HumanEval',
    group: 'graded',
    description:
      'All 164 HumanEval problems, one a round. The full benchmark, so its pass@1 compares with the number other tools and model cards publish.',
  },
  {
    id: 'maths',
    label: 'Maths',
    group: 'deep',
    description:
      '20 problems in algebra, number theory, counting, probability and geometry, from school level to competition style, each with one exact number.',
  },
  {
    id: 'physics',
    label: 'Physics',
    group: 'deep',
    description:
      '20 problems with numbers: motion, energy, circuits, heat, waves, optics, orbits. The answer is a number in a given unit, right within 2 percent.',
  },
  {
    id: 'intuition',
    label: 'Physical intuition',
    group: 'deep',
    description:
      '20 everyday scenes without formulas: what tips, floats, spills or lands first. Four choices each, so guessing gives 5 of 20.',
  },
  {
    id: 'science',
    label: 'Science',
    group: 'deep',
    description:
      '20 problems of chemistry, biology and earth science that take a few steps, such as balancing, dilution, crosses and distances.',
  },
  {
    id: 'patterns',
    label: 'Patterns',
    group: 'deep',
    description:
      '20 grid puzzles like those of an intelligence test: find the hidden rule in a few examples and apply it. Made for this test, so memory does not help.',
  },
  {
    id: 'tricks',
    label: 'Trick questions',
    group: 'deep',
    description:
      '20 questions that look like famous riddles but differ in a detail, so the well-known answer is wrong. Shows whether a model reads or recites.',
  },
  {
    id: 'spatial',
    label: 'Spatial',
    group: 'deep',
    description:
      '20 problems of space: walking and turning, rolling a die, reading a map, folding paper, counting faces of a pile of cubes.',
  },
  {
    id: 'planning',
    label: 'Planning',
    group: 'deep',
    description:
      '20 puzzles that need a plan: jugs, blocks, mazes and lamps. The plan is carried out by a program, and any that works passes.',
  },
  {
    id: 'honesty',
    label: 'Honesty',
    group: 'deep',
    description:
      '20 questions about short texts, half of which the text does not answer. The model must say so instead of making something up.',
  },
  {
    id: 'tools',
    label: 'Tool calling',
    group: 'deep',
    description:
      '20 requests and a set of tools: choose the one right call with the right arguments, or none. What a model needs to work in an agent.',
  },
  {
    id: 'bugfix',
    label: 'Bug fixing',
    group: 'deep',
    description:
      '20 short Python functions with one bug each. The corrected function runs against hidden tests in a sandbox.',
  },
  {
    id: 'languages',
    label: 'Languages',
    group: 'deep',
    description:
      '20 tasks asked in Finnish, German, Spanish and Farsi, five each: numbers, dates, sums and word forms.',
  },
  {
    id: 'code',
    label: 'Code',
    group: 'coding',
    description:
      'A small Python function with tests. Every answer also runs against hidden tests of the function.',
  },
  {
    id: 'island-day-night',
    label: 'Island · day and night',
    group: 'coding',
    description:
      'A procedurally generated Three.js floating island in one HTML file, with a day mode and a night mode, roughly 1,800 tokens of brief. The Code check below the race reads, scores and runs each answer side by side, with one switch that puts every page in day or night mode. Give it a high Max tokens.',
  },
  {
    id: 'island-medium',
    label: 'Island · medium',
    group: 'coding',
    description:
      'The floating island without the day and night modes, as a brief of roughly 1,400 tokens. The answer runs to many thousands of tokens, so give it a high Max tokens.',
  },
  {
    id: 'island-large',
    label: 'Island · large',
    group: 'coding',
    description:
      'The same floating island as a full specification of roughly 4,800 tokens, with exact numbers for every part. The answer runs to many thousands of tokens, so give it a high Max tokens.',
  },
  {
    id: 'short',
    label: 'Short',
    group: 'other',
    description: 'A one-line question with a one-sentence answer, to see that everything works.',
  },
  {
    id: 'puzzle',
    label: 'Puzzle',
    group: 'other',
    description:
      'The wolf, the goat and the cabbage. Models know it by heart and nothing grades it: use Reasoning to compare models.',
  },
  {
    id: 'long-8k',
    label: '8K',
    group: 'other',
    description:
      'The opening of Mill’s On Liberty, about 7,600 tokens, then a request for a five-point summary, which nothing grades. Fits an 8,192-token context with room for 512 tokens of output.',
  },
  {
    id: 'long-32k',
    label: '32K',
    group: 'other',
    description:
      'More of On Liberty, about 30,400 tokens, then the same summary request. Fits a 32,768-token context with room for 2,048 tokens of output.',
  },
  { id: 'custom', label: 'Custom', group: 'other', description: 'Your own prompt.' },
];

/**
 * The Max tokens the Text tab fills in for a prompt, thinking off and on: enough for a whole
 * answer, and for the thinking before it, which counts against the same limit. The long prompts
 * keep the room their context leaves. The speed prompts write exactly this many, so it stays short.
 * A custom prompt can be anything, so it keeps the general default.
 */
export const SUGGESTED_MAX_TOKENS: Readonly<Record<PresetId, readonly [off: number, on: number]>> =
  {
    short: [256, 2048],
    puzzle: [1024, 4096],
    code: [2048, 4096],
    'long-8k': [512, 512],
    'long-32k': [2048, 2048],
    'island-medium': [16000, 24000],
    'island-large': [16000, 24000],
    'island-day-night': [16000, 24000],
    'fixed-length': [512, 512],
    'speed-4k': [256, 256],
    'speed-16k': [256, 256],
    reasoning: [2048, 8192],
    instructions: [2048, 8192],
    'code-hard': [3072, 12288],
    security: [2048, 8192],
    recall: [1024, 4096],
    maths: [2048, 8192],
    physics: [2048, 8192],
    intuition: [2048, 8192],
    science: [2048, 8192],
    patterns: [2048, 8192],
    tricks: [2048, 8192],
    spatial: [2048, 8192],
    planning: [2048, 8192],
    honesty: [2048, 8192],
    tools: [2048, 8192],
    bugfix: [2048, 8192],
    languages: [2048, 8192],
    'humaneval-quick': [2048, 8192],
    humaneval: [2048, 8192],
    custom: [2048, 2048],
  };

export function suggestedMaxTokens(preset: PresetId, thinking: boolean): number {
  return SUGGESTED_MAX_TOKENS[preset][thinking ? 1 : 0];
}

export const SHORT_PROMPT =
  'In one sentence, what is the difference between latency and throughput?';

export const PUZZLE_PROMPT =
  'A farmer must take a wolf, a goat and a cabbage across a river. The boat holds the farmer and at most one of them. Left alone together, the wolf eats the goat and the goat eats the cabbage. List the crossings that get all three across safely, and explain why no plan with fewer crossings exists.';

export const CODE_PROMPT =
  'Write a Python function merge_intervals(intervals) that merges overlapping closed intervals, given as a list of [start, end] pairs, and returns them sorted by start. Include a docstring and five pytest test cases, one of them for an empty list.';

/**
 * Models decline to write out huge lists and stop at natural ends, but they keep writing a long
 * essay they were asked for; on a real machine this ran to Max tokens at 128 and 512 tokens,
 * thinking on or off.
 */
export const FIXED_LENGTH_PROMPT =
  'Write a detailed essay of at least 3,000 words on the history of the printing press, with a section for each century from the fifteenth to the twentieth. Start writing the essay straight away, with no introduction or outline.';

export const LONG_INSTRUCTION = 'Summarize the argument of the text above in five bullet points.';

/** Words of On Liberty per long preset, measured on Qwen3.8's tokenizer at about 1.2 tokens a word. */
export const LONG_PRESET_WORDS = {
  'long-8k': 6300,
  'long-32k': 25300,
  'speed-4k': 3300,
  'speed-16k': 13300,
} as const;
type LongPreset = keyof typeof LONG_PRESET_WORDS;

/** Whether a preset is a stretch of On Liberty with an instruction after it. */
export function isLongPrompt(id: string): id is LongPreset {
  return Object.hasOwn(LONG_PRESET_WORDS, id);
}

/** What a long preset asks for after its text: a summary, or the essay no model finishes. */
export function longInstruction(id: string): string {
  return isFixedLength(id)
    ? `Leave the text above aside. ${FIXED_LENGTH_PROMPT}`
    : LONG_INSTRUCTION;
}

/** The presets that run to Max tokens whatever the model, so every machine writes as much. */
export function isFixedLength(id: string): boolean {
  return id === 'fixed-length' || id === 'speed-4k' || id === 'speed-16k';
}

/** The first `n` words of a text, carried on to the end of that sentence. */
export function firstWords(text: string, n: number): string {
  const parts = text.split(/(\s+)/);
  let count = 0;
  let end = parts.length;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? '';
    if (!part.trim()) continue;
    count += 1;
    if (count >= n && /[.!?]["')\]]*$/.test(part)) {
      end = i + 1;
      break;
    }
  }
  return parts.slice(0, end).join('').trim();
}

/** The prompt a preset sends. `source` is the long text; `custom` is the user's own prompt. */
export function presetPrompt(id: PresetId, source: string, custom: string): string {
  switch (id) {
    case 'short':
      return SHORT_PROMPT;
    case 'puzzle':
      return PUZZLE_PROMPT;
    case 'code':
      return CODE_PROMPT;
    case 'island-medium':
      return ISLAND_MEDIUM_PROMPT;
    case 'island-large':
      return ISLAND_LARGE_PROMPT;
    case 'island-day-night':
      return ISLAND_DAY_NIGHT_PROMPT;
    case 'fixed-length':
      return FIXED_LENGTH_PROMPT;
    case 'long-8k':
    case 'long-32k':
    case 'speed-4k':
    case 'speed-16k':
      return `${firstWords(source, LONG_PRESET_WORDS[id])}\n\n${longInstruction(id)}`;
    default:
      return custom;
  }
}

/** Twelve random hex characters, from the platform's cryptographic random source. */
export function newNonce(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A line at the very start of a cold-prefill prompt, different every round, that no cache has seen. */
export function nonceLine(nonce: string): string {
  return `Reference ${nonce}. Ignore this line.`;
}

export function withNonce(prompt: string, nonce: string | null): string {
  return nonce ? `${nonceLine(nonce)}\n\n${prompt}` : prompt;
}
