import { DEFAULT_SAMPLING, type RunView, type Sampling, type TextConfig } from './chat';
import type { ModelStatus } from './models';
import { PRESETS, suggestedMaxTokens, type PresetId } from './presets';
import { speculativeOn, type RunPlan } from './session';
import type { SuitePresetId, SuiteThinking } from './suite';

/**
 * The standard conditions of a text test. Tools that measure language models disagree on what
 * their numbers mean and on the workload behind them, so two results compare only when both the
 * prompt and the conditions it ran under are the same. A standard test here is one of the standard
 * prompts under these conditions: the Max tokens that suits the prompt, the default sampling, cold
 * prefill, a warm-up and at least `STANDARD_MIN_ROUNDS` rounds. Thinking, the reasoning effort,
 * the mode and the order of the machines are settings of a test, not deviations from it.
 *
 * Version 2 adds how the model was loaded, so that only the model and the machine differ between
 * two standard runs: no speculative decoding, the whole model in GPU memory, the default batch
 * sizes and no extra server arguments (`loadDeviations`). What a server does not report cannot
 * count against a run. The KV cache type is a setting of the test, as thinking is, since a
 * quantized cache is how a large model fits a small GPU: a standard run compares with standard
 * runs at the same KV cache (`kvCacheSetting`), never with one at another.
 *
 * Conditions never change under a version: new ones get a new number, as a preset's text gets a
 * new id.
 */
export const STANDARD_VERSION = 2;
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

/** KV cache types that are llama.cpp's own default. */
const DEFAULT_KV = new Set(['f16', 'fp16', 'default', 'auto']);

/**
 * The KV cache a model was loaded with, as a setting of the test: `q4_0`, `q8_0`, `MLX 8-bit` and
 * so on, or null for the default (llama.cpp's f16, no MLX quantization, or a server that does not
 * say). Two standard runs compare only when this is the same.
 */
export function kvCacheSetting(status: ModelStatus | null | undefined): string | null {
  if (!status?.activeModel) return null;
  const mlx = status.mlxKvQuant ?? (status.mlxKvBits ? `${status.mlxKvBits}-bit` : null);
  return kvCacheKey(status.cacheTypeKv) ?? (mlx ? `MLX ${mlx}` : null);
}

/** A KV cache label as a Results row holds it, made comparable: null for the default. */
export function kvCacheKey(label: string | null | undefined): string | null {
  const kv = label?.trim().toLowerCase() ?? '';
  return kv && !DEFAULT_KV.has(kv) ? kv : null;
}

/** "KV cache q4_0", or "the default KV cache". */
export function kvCacheWords(setting: string | null): string {
  return setting === null ? 'the default KV cache' : `KV cache ${setting}`;
}

/**
 * How a machine's loaded model differs from the standard load, each as a short phrase; empty when
 * it loaded as the standard asks, or when nothing is known of the load (a cloud model, or a race
 * whose status could not be read). Only what the server reported counts: LM Studio and Ollama do
 * not say whether they decode speculatively, so that cannot count against them.
 */
export function loadDeviations(status: ModelStatus | null | undefined): string[] {
  if (!status?.activeModel) return [];
  const found: string[] = [];
  if (speculativeOn(status)) {
    const kind = [status.speculativeType, status.specDrafterKind].filter(Boolean).join(', ');
    found.push(`speculative decoding on (${kind})`);
  }
  if (status.memoryWarning) found.push(`short of memory (${status.memoryWarning})`);
  const total = status.totalLayers;
  const onGpu =
    status.offloadedLayers ??
    (status.gpuLayers !== null && status.gpuLayers >= 0 ? status.gpuLayers : null);
  if (total !== null && total > 0 && onGpu !== null && onGpu < total) {
    found.push(`${count(onGpu)} of ${count(total)} layers on the GPU`);
  }
  if (status.cpuMoeLayers) found.push(`${count(status.cpuMoeLayers)} expert layers on the CPU`);
  const size = status.engine?.sizeBytes ?? null;
  const inVram = status.engine?.sizeVramBytes ?? null;
  if (size && inVram !== null && inVram < size * 0.99) {
    found.push(`${Math.round((inVram / size) * 100)}% of the model in GPU memory`);
  }
  if (typeof status.batchSize === 'number') found.push(`batch size ${count(status.batchSize)}`);
  if (typeof status.microBatchSize === 'number') {
    found.push(`micro-batch size ${count(status.microBatchSize)}`);
  }
  if (status.extraArgs && status.extraArgs.length > 0) {
    found.push(`extra server arguments (${status.extraArgs.join(' ')})`);
  }
  return found;
}

/**
 * The load's deviations, and what the machine's own runs showed of it: a server that drafted
 * tokens decoded speculatively, whatever its status said, so that counts too. It is how llama-server
 * and an Unsloth on `auto` that turned drafting on by itself are caught.
 */
export function machineLoadDeviations(
  status: ModelStatus | null | undefined,
  runs: ReadonlyArray<Pick<RunView, 'server'>> = [],
): string[] {
  const found = loadDeviations(status);
  const drafted = runs.some((run) => (run.server?.timings?.draftN ?? 0) > 0);
  if (drafted && !found.some((text) => text.startsWith('speculative decoding'))) {
    found.unshift('speculative decoding on (drafted tokens in the stream)');
  }
  return found;
}

/** Everything that keeps one machine's run of a text race from being a standard test. */
export function runStandardDeviations(
  config: Parameters<typeof standardDeviations>[0],
  plan: Parameters<typeof standardDeviations>[1],
  status: ModelStatus | null | undefined,
  runs: ReadonlyArray<Pick<RunView, 'server'>> = [],
): string[] {
  return [...standardDeviations(config, plan), ...machineLoadDeviations(status, runs)];
}

/** "Standard test (v2)", or what keeps the race from being one. */
export function standardNote(deviations: readonly string[]): string {
  return deviations.length === 0
    ? `Standard test (v${STANDARD_VERSION}): this prompt under its standard conditions, so it compares with every other standard run of it.`
    : `Not a standard test: ${deviations.join('; ')}.`;
}

/**
 * The note under a finished race: what the request did differently, and what each machine's load
 * did differently, by machine name. A standard race whose machines ran a quantized KV cache says
 * so, since it compares only with standard runs at the same one.
 */
export function raceStandardNote(
  request: readonly string[],
  machines: ReadonlyArray<{ name: string; deviations: readonly string[]; kvCache?: string | null }>,
): { standard: boolean; text: string } {
  const loads = machines.filter((m) => m.deviations.length > 0);
  if (request.length === 0 && loads.length === 0) {
    const quantized = machines.filter((m) => m.kvCache);
    const kv =
      quantized.length === 0
        ? ''
        : ` KV cache: ${quantized.map((m) => `${m.kvCache} on ${m.name}`).join(', ')}, so it compares with standard runs at the same KV cache.`;
    return { standard: true, text: `${standardNote([])}${kv}` };
  }
  const parts = [...request];
  for (const m of loads) parts.push(`${m.name} loaded with ${m.deviations.join(', ')}`);
  return { standard: false, text: standardNote(parts) };
}

/** The standard conditions of one prompt in words, for the form and the documents. */
export function standardSummary(preset: PresetId, thinking: boolean): string {
  const label = PRESETS.find((p) => p.id === preset)?.label ?? preset;
  return `${label}: Max tokens ${count(suggestedMaxTokens(preset, thinking))}, default sampling, cold prefill, a warm-up and at least ${STANDARD_MIN_ROUNDS} rounds, on a model loaded without speculative decoding and wholly in GPU memory.`;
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
    id: 'correctness',
    label: 'Code correctness',
    description:
      'HumanEval · quick, 41 Python problems graded by their hidden tests, thinking off and on: pass@1, the number other tools report. Takes a while.',
    presets: ['humaneval-quick'],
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
