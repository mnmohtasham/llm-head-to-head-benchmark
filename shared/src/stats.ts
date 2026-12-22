import type { RunView } from './chat';
import { metricKind, metricsFor, type Better, type MetricUnit } from './compare';
import { mcnemarP } from './packs';
import type { RoundFlag, SessionView } from './session';
import type { TelemetrySample } from './telemetry';

export interface Summary {
  /** Rounds that gave a value. */
  n: number;
  median: number | null;
  min: number | null;
  max: number | null;
  mean: number | null;
  /** Sample standard deviation; null below two values. */
  stdev: number | null;
}

export function summarize(values: readonly number[]): Summary {
  const finite = values.filter((v) => Number.isFinite(v));
  const n = finite.length;
  if (n === 0) return { n, median: null, min: null, max: null, mean: null, stdev: null };
  const sorted = [...finite].sort((a, b) => a - b);
  const mid = Math.floor(n / 2);
  const median =
    n % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  const mean = finite.reduce((sum, v) => sum + v, 0) / n;
  const stdev =
    n < 2 ? null : Math.sqrt(finite.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (n - 1));
  return { n, median, min: sorted[0] ?? null, max: sorted[n - 1] ?? null, mean, stdev };
}

/** Above this coefficient of variation a metric's rounds are called noisy. */
export const NOISY_CV = 0.05;

/**
 * The coefficient of variation: the standard deviation as a share of the mean, so the spread of a
 * time and of a speed read on one scale. Null below two rounds or with a mean of zero.
 */
export function variation(summary: Summary): number | null {
  if (summary.stdev === null || summary.mean === null || summary.mean === 0) return null;
  return summary.stdev / Math.abs(summary.mean);
}

/** How a machine's rounds are summed up: the median, or the average (mean). */
export const STATISTICS = ['median', 'mean'] as const;
export type Statistic = (typeof STATISTICS)[number];

/** The plan's statistic; races from before the choice existed used the median. */
export function statisticOf(plan: { statistic?: Statistic } | null | undefined): Statistic {
  return plan?.statistic === 'mean' ? 'mean' : 'median';
}

/** The value a summary stands for under a statistic. */
export function centre(summary: Summary | undefined, statistic: Statistic): number | null {
  if (!summary) return null;
  return statistic === 'mean' ? summary.mean : summary.median;
}

/** "median" or "average", for sentences. */
export function statisticWord(statistic: Statistic, plural = false): string {
  return statistic === 'mean' ? (plural ? 'averages' : 'average') : plural ? 'medians' : 'median';
}

/** A clear winner needs a gap of more than this between the medians or averages. */
export const GATE_RATIO = 1.1;
/** Rounds each machine needs before ranges that do not overlap name a winner. */
export const RANGE_MIN_ROUNDS = 5;

export interface Verdict {
  /** `none` when fewer than two machines have a value. */
  kind: 'win' | 'tie' | 'none';
  /** Index of the winner, or of the leader in a tie. */
  leader: number | null;
  /** Index of the runner-up. */
  runnerUp: number | null;
  /** Leader's median or average against the runner-up's, as "times better": always 1 or more. */
  ratio: number | null;
  /**
   * Why it is a win: ranges apart, the medians or averages more than 10 percent apart, or, for a
   * pass or fail a round, an exact McNemar test on the rounds below 5 percent.
   */
  reason: 'ranges' | 'gap' | 'test' | null;
  /** The test's p-value, for a pass-or-fail metric. */
  p?: number | null;
}

/** The p-value below which a paired test names a winner. */
export const PAIRED_P = 0.05;

/**
 * The verdict on a pass-or-fail metric: the machine with the higher pass rate wins only when an
 * exact McNemar test on the rounds that both machines were graded on says the difference is
 * unlikely by chance (p < 0.05). Rounds one machine solved and the other did not are what count,
 * so two machines that solve the same problems tie however many that is.
 */
export function pairedGate(perMachine: ReadonlyArray<ReadonlyArray<number | null>>): Verdict {
  const none: Verdict = { kind: 'none', leader: null, runnerUp: null, ratio: null, reason: null };
  const rates = perMachine.map((values) => {
    const counted = values.filter((v): v is number => typeof v === 'number');
    return counted.length === 0 ? null : counted.reduce((a, b) => a + b, 0) / counted.length;
  });
  const ranked = rates
    .map((rate, index) => ({ rate, index }))
    .filter((entry): entry is { rate: number; index: number } => entry.rate !== null)
    .sort((a, b) => b.rate - a.rate);
  const [first, second] = ranked;
  if (!first || !second) return none;
  const a = perMachine[first.index] ?? [];
  const b = perMachine[second.index] ?? [];
  let onlyA = 0;
  let onlyB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    const x = a[i];
    const y = b[i];
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    if (x > y) onlyA += 1;
    else if (y > x) onlyB += 1;
  }
  const p = mcnemarP(onlyA, onlyB);
  const ratio = second.rate === 0 ? (first.rate === 0 ? 1 : Infinity) : first.rate / second.rate;
  const base = { leader: first.index, runnerUp: second.index, ratio, p };
  return p < PAIRED_P && first.rate > second.rate
    ? { ...base, kind: 'win', reason: 'test' }
    : { ...base, kind: 'tie', reason: null };
}

/**
 * The winner gate: the best median (or average) wins only when its per-round range does not
 * overlap the runner-up's, or the two differ by more than 10 percent. Otherwise it is a tie.
 * Ranges need two rounds on both sides; a single round can only win on the gap.
 */
export function gate(
  summaries: readonly Summary[],
  better: Better,
  statistic: Statistic = 'median',
): Verdict {
  const none: Verdict = { kind: 'none', leader: null, runnerUp: null, ratio: null, reason: null };
  if (better === null) return none;
  const value = (summary: Summary) => centre(summary, statistic) ?? 0;
  const ranked = summaries
    .map((summary, index) => ({ summary, index }))
    .filter((entry) => centre(entry.summary, statistic) !== null)
    .sort((a, b) =>
      better === 'lower'
        ? value(a.summary) - value(b.summary)
        : value(b.summary) - value(a.summary),
    );
  const [first, second] = ranked;
  if (!first || !second) return none;
  const a = first.summary;
  const b = second.summary;
  const low = Math.min(Math.abs(value(a)), Math.abs(value(b)));
  const high = Math.max(Math.abs(value(a)), Math.abs(value(b)));
  const ratio = low === 0 ? (high === 0 ? 1 : Infinity) : high / low;
  const base = { leader: first.index, runnerUp: second.index, ratio };
  if (ratio > GATE_RATIO) return { ...base, kind: 'win', reason: 'gap' };
  // With few rounds two ranges miss each other by chance: of two identical machines with 1
  // percent of noise, one "won" this way in a third of 2-round races and a tenth of 3-round
  // ones, and in under 1 percent with 5.
  const apart =
    a.n >= RANGE_MIN_ROUNDS &&
    b.n >= RANGE_MIN_ROUNDS &&
    (better === 'lower' ? (a.max ?? 0) < (b.min ?? 0) : (a.min ?? 0) > (b.max ?? 0));
  if (apart) return { ...base, kind: 'win', reason: 'ranges' };
  return { ...base, kind: 'tie', reason: null };
}

/**
 * The order machines take in a round when they run one after another: forward, then backward,
 * then forward again, so no machine always goes first. For two machines this is ABBA.
 */
export function abbaOrder<T>(items: readonly T[], roundIndex: number): T[] {
  return roundIndex % 2 === 0 ? [...items] : [...items].reverse();
}

export interface StatRow {
  key: string;
  label: string;
  unit: MetricUnit;
  better: Better;
  /** One summary per machine, in the order of `session.machines`. */
  summaries: Summary[];
  /** What the verdict and the report compare: each summary's median or average. */
  statistic: Statistic;
  /** True for a pass-or-fail metric, which is always summed up by its average. */
  passFail?: boolean;
  verdict: Verdict;
}

/** The runs of one machine across the counted rounds; the warm-up never counts. */
export function runsOf(session: SessionView, machineId: string): RunView[] {
  return session.rounds
    .map((round) => round.runs.find((run) => run.machineId === machineId))
    .filter((run): run is RunView => !!run);
}

/**
 * Per metric and machine, over the rounds that finished. Failed rounds do not count. The
 * statistic is the race's own unless another is asked for.
 */
export function sessionStats(
  session: SessionView,
  statistic: Statistic = statisticOf(session.plan),
): StatRow[] {
  return metricsFor(metricKind(session)).flatMap((metric) => {
    // Per machine, one value a round in round order, so a paired test can line rounds up.
    const perRound = session.machines.map((machine) =>
      runsOf(session, machine.id).map((run) => {
        const value = run.state === 'done' ? metric.pick(run) : null;
        return typeof value === 'number' ? value : null;
      }),
    );
    const summaries = perRound.map((values) =>
      summarize(values.filter((v): v is number => v !== null)),
    );
    const passFail = metric.passFail === true;
    if (metric.optional && summaries.every((summary) => summary.n === 0)) return [];
    const row: StatRow = {
      key: metric.key,
      label: metric.label,
      unit: metric.unit,
      better: metric.better,
      summaries,
      statistic: passFail ? 'mean' : statistic,
      ...(passFail ? { passFail } : {}),
      verdict: passFail ? pairedGate(perRound) : gate(summaries, metric.better, statistic),
    };
    return [row];
  });
}

/** Share of chunks that arrived together with the previous one, above which a run is flagged. */
export const COALESCED_LIMIT = 0.3;
/** Event-loop delay above which a round's timings are flagged. */
export const LAG_LIMIT_MS = 50;
/** Cached prompt tokens above which a run counts as a cache hit; chat templates stay below it. */
export const CACHE_HIT_TOKENS = 64;

/** Cached prompt tokens of a run, from usage or from the timings. */
export function cachedTokensOf(run: RunView): number {
  return run.client?.cachedTokens ?? run.server?.timings?.cacheN ?? 0;
}

/** What makes a round's numbers less trustworthy, or not like for like. */
export function roundFlags(
  runs: readonly RunView[],
  names: ReadonlyMap<string, string>,
  loopLagMs: { max: number } | null,
  options: {
    fixedLength?: boolean;
    cacheThreshold?: number;
    /** The problems of a pack start with the same words, so part of each prompt is cached. */
    pack?: boolean;
  } = {},
): RoundFlag[] {
  const flags: RoundFlag[] = [];
  if (loopLagMs && loopLagMs.max > LAG_LIMIT_MS) {
    flags.push({
      machineId: null,
      kind: 'lag',
      text: `The controller was busy: its event loop ran up to ${Math.round(loopLagMs.max)} ms late.`,
    });
  }
  for (const run of runs) {
    const name = names.get(run.machineId) ?? run.machineName;
    if (run.state === 'failed') {
      flags.push({ machineId: run.machineId, kind: 'failed', text: `${name} failed.` });
    }
    const c = run.client;
    if (c?.truncated) {
      flags.push({
        machineId: run.machineId,
        kind: 'truncated',
        text: `Unsloth cut the prompt on ${name} to fit its context.`,
      });
    }
    const cached = cachedTokensOf(run);
    const shared = options.pack ? (c?.promptTokens ?? 0) / 2 : 0;
    if (cached > Math.max(options.cacheThreshold ?? CACHE_HIT_TOKENS, shared)) {
      flags.push({
        machineId: run.machineId,
        kind: 'cache',
        text: `${name} reused ${cached.toLocaleString('en-US')} cached prompt tokens, so its first token came early.`,
      });
    }
    if (run.state === 'done' && c) {
      if (options.fixedLength && c.finishReason !== 'length') {
        flags.push({
          machineId: run.machineId,
          kind: 'length',
          text: `${name} stopped before Max tokens (${c.finishReason ?? 'no reason'}), so its output length differs.`,
        });
      } else if (!options.fixedLength && c.finishReason === 'length') {
        flags.push({
          machineId: run.machineId,
          kind: 'length',
          text: `${name} stopped at Max tokens.`,
        });
      }
    }
    if (c && c.chunks >= 10 && c.coalescedChunks / c.chunks > COALESCED_LIMIT) {
      flags.push({
        machineId: run.machineId,
        kind: 'coalesced',
        text: `${Math.round((c.coalescedChunks / c.chunks) * 100)} percent of ${name}'s chunks arrived together, so its gaps are unreliable.`,
      });
    }
  }
  return flags;
}

/** Median GPU use, in percent, above which a machine counts as busy before its request. */
export const BUSY_GPU_PCT = 25;
/** Readings needed before the median says anything. */
export const BUSY_MIN_SAMPLES = 3;
/** The pause between rounds must be at least this long for its readings to be checked. */
export const BUSY_MIN_SETTLE_MS = 1500;

/**
 * Flags a machine whose GPU was already working in the pause before its request, when nothing of
 * the race was running on it: another program, a download or another person's chat shares the
 * GPU, so the round measures them as well. The median of the pause's readings is used, so one
 * reading that still shows the round before does not count.
 */
export function busyFlags(
  entries: ReadonlyArray<{ machineId: string; name: string; samples: readonly TelemetrySample[] }>,
): RoundFlag[] {
  const flags: RoundFlag[] = [];
  for (const { machineId, name, samples } of entries) {
    const readings = samples
      .map((s) => s.gpuUtilPct)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (readings.length < BUSY_MIN_SAMPLES) continue;
    const mid = Math.floor(readings.length / 2);
    const median =
      readings.length % 2 === 1
        ? (readings[mid] ?? 0)
        : ((readings[mid - 1] ?? 0) + (readings[mid] ?? 0)) / 2;
    if (median >= BUSY_GPU_PCT) {
      flags.push({
        machineId,
        kind: 'busy',
        text: `${name}'s GPU was ${Math.round(median)}% busy in the pause before its request, so something else was using it.`,
      });
    }
  }
  return flags;
}
