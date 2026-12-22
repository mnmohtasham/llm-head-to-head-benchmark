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
  'humaneval-quick',
  'humaneval',
  'custom',
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export interface PresetInfo {
  id: PresetId;
  label: string;
  description: string;
}

export const PRESETS: readonly PresetInfo[] = [
  { id: 'short', label: 'Short', description: 'A one-line question with a one-sentence answer.' },
  {
    id: 'long-8k',
    label: '8K',
    description:
      'The opening of Mill’s On Liberty, about 7,600 tokens, then a request for a five-point summary. Fits an 8,192-token context with room for 512 tokens of output.',
  },
  {
    id: 'long-32k',
    label: '32K',
    description:
      'More of On Liberty, about 30,400 tokens, then the same summary request. Fits a 32,768-token context with room for 2,048 tokens of output.',
  },
  {
    id: 'puzzle',
    label: 'Puzzle',
    description: 'A reasoning puzzle that rewards careful thinking.',
  },
  { id: 'code', label: 'Code', description: 'A small programming task with tests.' },
  {
    id: 'island-medium',
    label: 'Island · medium',
    description:
      'A large coding task, a procedurally generated Three.js floating island in one HTML file, as a detailed brief of roughly 1,400 tokens. The answer runs to many thousands of tokens, so give it a high Max tokens. Pair it with Island · large to compare prompt processing on a medium and a long prompt for the same task.',
  },
  {
    id: 'island-large',
    label: 'Island · large',
    description:
      'The same floating island task as a full specification of roughly 4,800 tokens, with exact numbers for every part. The answer runs to many thousands of tokens, so give it a high Max tokens.',
  },
  {
    id: 'island-day-night',
    label: 'Island · day and night',
    description:
      'The coding test: the floating island brief with a day mode and a night mode described in detail, roughly 1,800 tokens. Each answer is one HTML file, which the Code check below the race reads, scores and runs side by side, with one switch that puts every page in day or night mode. Give it a high Max tokens.',
  },
  {
    id: 'fixed-length',
    label: 'Fixed length',
    description:
      'A prompt no model finishes, so every machine writes exactly Max tokens. Takes output length out of the comparison.',
  },
  {
    id: 'humaneval-quick',
    label: 'HumanEval · quick',
    description:
      'Code correctness on 41 of HumanEval’s 164 Python problems (every fourth), one problem a round. Each answer’s code runs against the problem’s own hidden tests in a sandbox, and the race reports the share solved (pass@1), the number other tools and model cards quote.',
  },
  {
    id: 'humaneval',
    label: 'HumanEval',
    description:
      'All 164 HumanEval problems, one a round, each answer run against its hidden tests in a sandbox. The full benchmark, so its pass@1 compares with published numbers; it takes a while.',
  },
  { id: 'custom', label: 'Custom', description: 'Your own prompt.' },
];

/**
 * The Max tokens the Text tab fills in for a prompt, thinking off and on: enough for a whole
 * answer, and for the thinking before it, which counts against the same limit. The long prompts
 * keep the room their context leaves. Fixed length writes exactly this many, so it stays short.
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
export const LONG_PRESET_WORDS = { 'long-8k': 6300, 'long-32k': 25300 } as const;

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
      return `${firstWords(source, LONG_PRESET_WORDS[id])}\n\n${LONG_INSTRUCTION}`;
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
