import { DEFAULT_SAMPLING, type Sampling, type TextConfig } from './chat';
import { PRESETS, suggestedMaxTokens, type PresetId } from './presets';
import type { RunPlan } from './session';
import type { SuitePresetId, SuiteThinking } from './suite';

/**
 * The standard conditions of a text test. Tools that measure language models disagree on what
 * their numbers mean and on the workload behind them, so two results compare only when both the
 * prompt and the conditions it ran under are the same. A standard test here is one of the standard
 * prompts under these conditions: the Max tokens that suits the prompt, the default sampling, cold
 * prefill, a warm-up and at least `STANDARD_MIN_ROUNDS` rounds. Thinking, the reasoning effort,
 * the mode and the order of the machines are settings of a test, not deviations from it.
 *
 * Conditions never change under a version: new ones get a new number, as a preset's text gets a
 * new id.
 */
export const STANDARD_VERSION = 1;
export const STANDARD_MIN_ROUNDS = 3;

const SAMPLING_LABELS: Readonly<Record<keyof Sampling, string>> = {
  temperature: 'temperature',
  topP: 'top-p',
  topK: 'top-k',
  minP: 'min-p',
  repetitionPenalty: 'repetition penalty',
  seed: 'seed',
};

const count = (n: number) => n.toLocaleString('en-US');

/**
 * How a text race differs from the standard test for its prompt, each as a short phrase; empty for
 * a standard test. It reads only what the race was asked for, so a race from before the standard
 * existed is judged the same way.
 */
export function standardDeviations(
  config: Pick<TextConfig, 'preset' | 'maxTokens' | 'thinking' | 'prefill' | 'sampling'>,
  plan: Pick<RunPlan, 'rounds' | 'warmup'>,
): string[] {
  if (config.preset === 'custom') return ['a custom prompt'];
  const found: string[] = [];
  const standard = suggestedMaxTokens(config.preset, config.thinking);
  if (config.maxTokens !== standard) {
    found.push(`Max tokens ${count(config.maxTokens)}, where the standard is ${count(standard)}`);
  }
  if (config.prefill !== 'cold') found.push('warm prefill');
  const changed = (Object.keys(SAMPLING_LABELS) as Array<keyof Sampling>).filter(
    // The seed is sent only with cold prefill, so it cannot differ under warm.
    (key) =>
      (key !== 'seed' || config.prefill === 'cold') &&
      config.sampling[key] !== DEFAULT_SAMPLING[key],
  );
  for (const key of changed) found.push(`${SAMPLING_LABELS[key]} ${config.sampling[key]}`);
  if (!plan.warmup) found.push('no warm-up');
  if (plan.rounds < STANDARD_MIN_ROUNDS) {
    found.push(
      `${plan.rounds === 1 ? '1 round' : `${plan.rounds} rounds`}, fewer than ${STANDARD_MIN_ROUNDS}`,
    );
  }
  return found;
}

/** "Standard test (v1)", or what keeps the race from being one. */
export function standardNote(deviations: readonly string[]): string {
  return deviations.length === 0
    ? `Standard test (v${STANDARD_VERSION}): this prompt under its standard conditions, so it compares with every other standard run of it.`
    : `Not a standard test: ${deviations.join('; ')}.`;
}

/** The standard conditions of one prompt in words, for the form and the documents. */
export function standardSummary(preset: PresetId, thinking: boolean): string {
  const label = PRESETS.find((p) => p.id === preset)?.label ?? preset;
  return `${label}: Max tokens ${count(suggestedMaxTokens(preset, thinking))}, default sampling, cold prefill, a warm-up and at least ${STANDARD_MIN_ROUNDS} rounds.`;
}

/** A named set of standard tests, which fills the Suites form. */
export interface StandardSuite {
  id: string;
  label: string;
  description: string;
  presets: readonly SuitePresetId[];
  thinking: readonly SuiteThinking[];
}

const OFF: SuiteThinking = { thinking: false, reasoningEffort: null };
const ON: SuiteThinking = { thinking: true, reasoningEffort: null };

/**
 * Each runs every prompt at its standard Max tokens. Speed follows the shape of llama.cpp's
 * llama-bench, a long prompt to read and a fixed number of tokens to write, with thinking off so
 * that only the machine differs.
 */
export const STANDARD_SUITES: readonly StandardSuite[] = [
  {
    id: 'quick',
    label: 'Quick',
    description:
      'A first look in a few minutes: a one-sentence answer and a fixed 512 tokens, thinking off.',
    presets: ['short', 'fixed-length'],
    thinking: [OFF],
  },
  {
    id: 'speed',
    label: 'Speed',
    description:
      'The machine, not the model: a fixed 512 tokens to write and an 8K prompt to read, thinking off. Needs a context of 8,192 or more.',
    presets: ['fixed-length', 'long-8k'],
    thinking: [OFF],
  },
  {
    id: 'coding',
    label: 'Coding',
    description:
      'A small function with tests and the floating island page, thinking off and on. Needs a context of 32,768 or more.',
    presets: ['code', 'island-day-night'],
    thinking: [OFF, ON],
  },
  {
    id: 'full',
    label: 'Full',
    description:
      'Every standard prompt once, thinking off. Needs a context of 32,768 or more, and takes a while.',
    presets: [
      'short',
      'puzzle',
      'code',
      'fixed-length',
      'long-8k',
      'long-32k',
      'island-medium',
      'island-large',
      'island-day-night',
    ],
    thinking: [OFF],
  },
];
