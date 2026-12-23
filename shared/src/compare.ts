import type { RunView } from './chat';

export type Better = 'lower' | 'higher' | null;
export type MetricUnit =
  'ms' | 'tok/s' | 'chars/s' | 'tokens' | 'text' | 'J' | 'tok/J' | 'W' | '%' | 'GB';

export interface MetricSpec {
  key: string;
  label: string;
  unit: MetricUnit;
  better: Better;
  pick: (run: RunView) => number | string | null | undefined;
  /**
   * A pass or fail a round, as 100 or 0: summed up by its average whatever the race's statistic,
   * since the average of passes is the pass rate, and judged by a paired test on the rounds (the
   * same problem for every machine) instead of the noise gate.
   */
  passFail?: boolean;
  /** Left out of a race in which no run has it, such as a pass rate outside a graded test. */
  optional?: boolean;
}

/** The metrics compared between machines, with which direction is better. */
export const METRICS: readonly MetricSpec[] = [
  {
    key: 'firstAnswer',
    label: 'First answer word',
    unit: 'ms',
    better: 'lower',
    pick: (r) => r.client?.firstAnswerMs,
  },
  {
    key: 'ttft',
    label: 'Time to first token',
    unit: 'ms',
    better: 'lower',
    pick: (r) => r.client?.ttftMs,
  },
  {
    key: 'ttftServer',
    // What the machine's server measured: Unsloth's monitor, or LM Studio's own stats.
    label: 'Time to first token, server',
    unit: 'ms',
    better: 'lower',
    pick: (r) => r.server?.monitor?.ttftMs ?? r.server?.lmstudio?.ttftMs,
  },
  {
    key: 'thinking',
    label: 'Thinking time',
    unit: 'ms',
    better: null,
    pick: (r) => r.client?.thinkingMs,
  },
  {
    key: 'decode',
    label: 'Decode speed',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) => r.client?.decodeTokPerSec,
  },
  {
    key: 'decodeServer',
    label: 'Decode speed, server',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) =>
      r.server?.timings?.predictedPerSecond ??
      r.server?.monitor?.tokPerSec ??
      r.server?.lmstudio?.tokPerSec,
  },
  {
    key: 'endToEnd',
    label: 'End-to-end speed',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) => r.client?.endToEndTokPerSec,
  },
  {
    key: 'chars',
    label: 'Characters per second',
    unit: 'chars/s',
    better: 'higher',
    pick: (r) => r.client?.charsPerSec,
  },
  {
    key: 'prompt',
    label: 'Prompt processing, server',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) => r.server?.timings?.promptPerSecond,
  },
  // Not marked: it grows with the number of tokens each model chose to write.
  {
    key: 'total',
    label: 'Total time',
    unit: 'ms',
    better: null,
    pick: (r) => r.client?.totalMs,
  },
  {
    key: 'output',
    label: 'Output tokens',
    unit: 'tokens',
    better: null,
    pick: (r) => r.client?.outputTokens ?? r.client?.chunks,
  },
  {
    key: 'energy',
    label: 'Energy per run, approx.',
    unit: 'J',
    better: 'lower',
    pick: (r) => r.telemetry?.energy.energyJ,
  },
  {
    key: 'tokensPerJoule',
    label: 'Tokens per joule, approx.',
    unit: 'tok/J',
    better: 'higher',
    pick: (r) => r.telemetry?.energy.tokensPerJoule,
  },
  {
    key: 'decodePower',
    label: 'Mean power while decoding, approx.',
    unit: 'W',
    better: null,
    pick: (r) => r.telemetry?.energy.meanDecodePowerW,
  },
  {
    key: 'peakGpu',
    label: 'Peak GPU',
    unit: '%',
    better: null,
    pick: (r) => r.telemetry?.energy.peakGpuPct,
  },
  {
    key: 'peakMemory',
    label: 'Peak GPU memory or RAM',
    unit: 'GB',
    better: null,
    pick: (r) => r.telemetry?.energy.peakVramGb ?? r.telemetry?.energy.peakRamGb,
  },
  {
    key: 'pass',
    label: 'Tests passed',
    unit: '%',
    better: 'higher',
    passFail: true,
    optional: true,
    pick: (r) => (r.grade?.counted ? (r.grade.passed ? 100 : 0) : null),
  },
  {
    key: 'codeScore',
    label: 'Code check score',
    unit: '%',
    better: 'higher',
    optional: true,
    pick: (r) => r.codeCheck?.score,
  },
  {
    key: 'pageScore',
    label: 'Page check score',
    unit: '%',
    better: 'higher',
    optional: true,
    pick: (r) => r.pageCheck?.score,
  },
  {
    key: 'finish',
    label: 'Finish reason',
    unit: 'text',
    better: null,
    pick: (r) => r.client?.finishReason ?? (r.state === 'done' ? null : r.state),
  },
];

/** The metrics of a throughput race: one batch of requests per machine per round. */
const THROUGHPUT_METRICS: readonly MetricSpec[] = [
  {
    key: 'aggregate',
    label: 'Aggregate output speed',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) => r.throughput?.aggregateTokPerSec,
  },
  {
    key: 'perRequest',
    label: 'Speed of each request',
    unit: 'tok/s',
    better: 'higher',
    pick: (r) => r.throughput?.perRequestTokPerSec,
  },
  {
    key: 'ttftMedian',
    label: 'Time to first token, median request',
    unit: 'ms',
    better: 'lower',
    pick: (r) => r.throughput?.ttftMedianMs,
  },
  {
    key: 'ttftP95',
    label: 'Time to first token, 95th percentile',
    unit: 'ms',
    better: 'lower',
    pick: (r) => r.throughput?.ttftP95Ms,
  },
  {
    key: 'batchTime',
    label: 'Time for every request',
    unit: 'ms',
    better: null,
    pick: (r) => r.throughput?.totalMs,
  },
  {
    key: 'queued',
    label: 'Time with a request waiting for a slot',
    unit: 'ms',
    better: null,
    pick: (r) => r.throughput?.queue?.queuedMs,
  },
  {
    key: 'outputTokens',
    label: 'Output tokens, all requests',
    unit: 'tokens',
    better: null,
    pick: (r) => r.throughput?.outputTokens,
  },
  {
    key: 'energy',
    label: 'Energy per batch, approx.',
    unit: 'J',
    better: null,
    pick: (r) => r.telemetry?.energy.energyJ,
  },
  {
    key: 'tokensPerJoule',
    label: 'Tokens per joule, approx.',
    unit: 'tok/J',
    better: 'higher',
    pick: (r) => r.telemetry?.energy.tokensPerJoule,
  },
  {
    key: 'peakGpu',
    label: 'Peak GPU',
    unit: '%',
    better: null,
    pick: (r) => r.telemetry?.energy.peakGpuPct,
  },
  {
    key: 'peakMemory',
    label: 'Peak GPU memory or RAM',
    unit: 'GB',
    better: null,
    pick: (r) => r.telemetry?.energy.peakVramGb ?? r.telemetry?.energy.peakRamGb,
  },
];

/**
 * Metrics Model Duel measures itself, from the moment a request leaves it, mapped to the same
 * measurement as the machine's own server reports it. The server's number leaves out the network
 * and the request's handling, so headlines and shared results use it wherever the server gives it.
 */
export const SERVER_METRICS: Readonly<Record<string, string>> = {
  ttft: 'ttftServer',
  decode: 'decodeServer',
};

/** Which set of metrics and round cells a session uses. */
export type MetricKind = 'text' | 'throughput';

export function metricKind(session: { config: { mode?: string } }): MetricKind {
  return session.config.mode === 'throughput' ? 'throughput' : 'text';
}

export function metricsFor(kind: MetricKind): readonly MetricSpec[] {
  return kind === 'throughput' ? THROUGHPUT_METRICS : METRICS;
}
