import {
  PREFILL_MODES,
  PRESET_IDS,
  STATISTICS,
  TEXT_MODES,
  type PrefillMode,
  type PresetId,
  type Statistic,
  type TextMode,
} from '@duel/shared';
import { forget, isRecord, recall, remember } from './remember';

const KEY = 'text-race.v1';

export interface SamplingText {
  temperature: string;
  topP: string;
  topK: string;
  minP: string;
  repetitionPenalty: string;
  seed: string;
}

/** The plan's fields as typed. */
export interface PlanText {
  rounds: string;
  warmup: boolean;
  settleSeconds: string;
  sequencing: 'concurrent' | 'sequential';
  statistic: Statistic;
}

/** The Text tab's race settings as typed, kept from one race and visit to the next. */
export interface TextForm {
  machineIds: string[];
  preset: PresetId;
  prompt: string;
  /** The Max tokens the user typed, by prompt and thinking; the rest take the prompt's default. */
  maxTokensBy: Record<string, string>;
  thinking: boolean;
  effort: string | null;
  prefill: PrefillMode;
  mode: TextMode;
  concurrency: string;
  sampling: SamplingText;
  /** The temperature for graded tests without thinking, which are standard at 0. */
  greedyTemperature: string;
  plan: PlanText;
}

const oneOf = <T extends string>(values: readonly T[], v: unknown): T | undefined =>
  typeof v === 'string' && (values as readonly string[]).includes(v) ? (v as T) : undefined;
const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** Drops the undefined fields, so a partly readable memory still restores what it can. */
function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export interface RememberedText extends Partial<Omit<TextForm, 'sampling' | 'plan'>> {
  sampling?: Partial<SamplingText>;
  plan?: Partial<PlanText>;
}

/** What the Text tab remembers; fields that do not read are left to their defaults. */
export function readTextMemory(): RememberedText {
  const raw = recall(KEY);
  if (!isRecord(raw)) return {};
  const sampling = isRecord(raw.sampling) ? raw.sampling : {};
  const plan = isRecord(raw.plan) ? raw.plan : {};
  return {
    ...defined({
      machineIds: Array.isArray(raw.machineIds)
        ? raw.machineIds.filter((id): id is string => typeof id === 'string')
        : undefined,
      preset: oneOf(PRESET_IDS, raw.preset),
      prompt: text(raw.prompt),
      maxTokensBy: isRecord(raw.maxTokensBy)
        ? Object.fromEntries(
            Object.entries(raw.maxTokensBy).filter(
              (entry): entry is [string, string] => typeof entry[1] === 'string',
            ),
          )
        : undefined,
      thinking: bool(raw.thinking),
      effort: raw.effort === null ? null : text(raw.effort),
      prefill: oneOf(PREFILL_MODES, raw.prefill),
      mode: oneOf(TEXT_MODES, raw.mode),
      concurrency: text(raw.concurrency),
      greedyTemperature: text(raw.greedyTemperature),
    }),
    sampling: defined({
      temperature: text(sampling.temperature),
      topP: text(sampling.topP),
      topK: text(sampling.topK),
      minP: text(sampling.minP),
      repetitionPenalty: text(sampling.repetitionPenalty),
      seed: text(sampling.seed),
    }),
    plan: defined({
      rounds: text(plan.rounds),
      warmup: bool(plan.warmup),
      settleSeconds: text(plan.settleSeconds),
      sequencing: oneOf(['concurrent', 'sequential'] as const, plan.sequencing),
      statistic: oneOf(STATISTICS, plan.statistic),
    }),
  };
}

/** Where a prompt's own Max tokens is kept: thinking changes how much an answer needs. */
export function maxTokensKey(preset: PresetId, thinking: boolean): string {
  return `${preset}:${thinking ? 'on' : 'off'}`;
}

export function rememberText(form: TextForm): void {
  remember(KEY, form);
}

export function forgetText(): void {
  forget(KEY);
}
