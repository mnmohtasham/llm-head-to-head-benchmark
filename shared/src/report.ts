import { csvCell } from './csv';
import {
  metricKind,
  metricsFor,
  SERVER_METRICS,
  type MetricKind,
  type MetricSpec,
  type MetricUnit,
} from './compare';
import { formatMsValue, formatSeconds, formatValue } from './format';
import { CLOUD_INFO } from './cloud';
import { serverName } from './engines';
import { PRESETS } from './presets';
import {
  backendLabel,
  speculativeOn,
  type MachineProvenance,
  type RoundView,
  type SessionView,
} from './session';
import {
  centre,
  GATE_RATIO,
  NOISY_CV,
  RANGE_MIN_ROUNDS,
  runsOf,
  sessionStats,
  statisticOf,
  statisticWord,
  variation,
  type StatRow,
  type Summary,
  type Verdict,
} from './stats';

/**
 * The tables of a finished session, as models every view renders: the page, the CSV and the
 * Markdown summary. Keeping one model means the three can never disagree.
 */
export interface TableCell {
  /** The raw value, for CSV; text for text columns. */
  value: number | string | null;
  /** The value as the page shows it. */
  text: string;
  /** A second line under the value, such as the spread. */
  detail?: string | null;
  best?: boolean;
}

export interface TableRow {
  key: string;
  label: string;
  /** Unit of the raw values, for CSV headers. */
  unit: MetricUnit | null;
  hint: string | null;
  cells: TableCell[];
  verdict?: Verdict['kind'];
  /** Cells that differ between machines where it changes the comparison. */
  differs?: boolean;
}

export interface TableModel {
  title: string;
  columns: string[];
  rows: TableRow[];
}

function spread(summary: Summary, unit: MetricUnit): string | null {
  if (summary.n < 2 || summary.min === null || summary.max === null) return null;
  const sd = summary.stdev === null ? '' : ` · sd ${formatValue(summary.stdev, unit)}`;
  const cv = variation(summary);
  const noisy = cv === null ? '' : ` · ±${(cv * 100).toFixed(1)}%${cv > NOISY_CV ? ' noisy' : ''}`;
  return `${formatValue(summary.min, unit)} to ${formatValue(summary.max, unit)}${sd}${noisy}`;
}

function textValues(session: SessionView, machineId: string, key: string): string {
  const values = runsOf(session, machineId).map((run) =>
    key === 'finish' ? (run.client?.finishReason ?? run.state) : run.state,
  );
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => (count > 1 ? `${value} ×${count}` : value))
    .join(', ');
}

export function verdictText(row: StatRow, session: SessionView): string {
  const { verdict } = row;
  if (verdict.kind === 'none') return '';
  if (verdict.kind === 'tie') return 'Tie';
  const leader = session.machines[verdict.leader ?? -1]?.name ?? '';
  const ratio =
    verdict.ratio === null || !Number.isFinite(verdict.ratio)
      ? ''
      : `, ${verdict.ratio.toFixed(2)}×`;
  return `${leader}${ratio}`;
}

export function comparisonTable(session: SessionView): TableModel {
  const stats = sessionStats(session);
  const multi = session.machines.length > 1;
  const rounds = session.rounds.length;
  const word = statisticWord(statisticOf(session.plan), true);
  return {
    title: rounds > 1 ? `Comparison · ${word} of ${rounds} rounds` : 'Comparison',
    columns: ['Metric', ...session.machines.map((m) => m.name), ...(multi ? ['Result'] : [])],
    rows: stats.map((row) => {
      const cells: TableCell[] = row.summaries.map((summary, i) => {
        if (row.unit === 'text') {
          const text = textValues(session, session.machines[i]?.id ?? '', row.key);
          return { value: text, text };
        }
        const value = centre(summary, row.statistic);
        return {
          value,
          text: formatValue(value, row.unit),
          detail: spread(summary, row.unit),
          best: row.verdict.kind === 'win' && row.verdict.leader === i,
        };
      });
      if (multi) {
        const text = verdictText(row, session);
        cells.push({ value: text, text });
      }
      return {
        key: row.key,
        label: row.label,
        unit: row.unit === 'text' ? null : row.unit,
        hint:
          row.better === 'lower'
            ? 'lower is better'
            : row.better === 'higher'
              ? 'higher is better'
              : null,
        cells,
        verdict: row.verdict.kind,
      };
    }),
  };
}

/** The three cells a machine gets in a round row, and their column names. */
const ROUND_CELLS = {
  text: {
    names: ['first word (ms)', 'speed (tok/s)', 'RTT (ms)'],
    cells: (run: RoundView['runs'][number] | undefined): TableCell[] => {
      const done = run?.state === 'done';
      const first = done ? (run?.client?.firstAnswerMs ?? null) : null;
      const speed = done ? (run?.client?.decodeTokPerSec ?? null) : null;
      const rtt = run?.rtt?.medianMs ?? null;
      const state = !run ? 'n/a' : run.state === 'queued' ? 'waiting' : run.state;
      return [
        done
          ? { value: first, text: first === null ? 'no answer' : `${formatSeconds(first)} s` }
          : { value: state, text: state },
        { value: speed, text: done ? formatValue(speed, 'tok/s') : '' },
        { value: rtt, text: rtt === null ? '' : `RTT ${formatMsValue(rtt)}` },
      ];
    },
  },
  throughput: {
    names: ['aggregate (tok/s)', 'median first token (ms)', 'requests done'],
    cells: (run: RoundView['runs'][number] | undefined): TableCell[] => {
      const t = run?.throughput ?? null;
      const state = !run ? 'n/a' : run.state === 'queued' ? 'waiting' : run.state;
      const done = t ? t.requests.filter((r) => r.state === 'done').length : 0;
      return [
        run?.state === 'done' && t
          ? {
              value: t.aggregateTokPerSec,
              text: `${formatValue(t.aggregateTokPerSec, 'tok/s')} together`,
            }
          : { value: state, text: state },
        {
          value: t?.ttftMedianMs ?? null,
          text:
            t?.ttftMedianMs === null || !t ? '' : `first token ${formatMsValue(t.ttftMedianMs)}`,
        },
        { value: t ? done : null, text: t ? `${done} of ${t.concurrency} done` : '' },
      ];
    },
  },
} as const;

function roundRow(session: SessionView, round: RoundView, label: string, key: string): TableRow {
  const spec = ROUND_CELLS[metricKind(session)];
  const cells: TableCell[] = [];
  for (const machine of session.machines) {
    cells.push(...spec.cells(round.runs.find((r) => r.machineId === machine.id)));
  }
  const flags = round.flags.map((flag) => flag.text).join(' ');
  cells.push({ value: flags, text: flags });
  return { key, label, unit: null, hint: null, cells };
}

/** One row per round; each machine has three cells, which depend on the workload. */
export function roundTable(session: SessionView): TableModel {
  const names = ROUND_CELLS[metricKind(session)].names;
  return {
    title: 'Rounds',
    columns: [
      'Round',
      ...session.machines.flatMap((m) => names.map((name) => `${m.name} ${name}`)),
      'Flags',
    ],
    rows: [
      ...(session.warmup
        ? [roundRow(session, session.warmup, 'Warm-up, not counted', 'warmup')]
        : []),
      ...session.rounds.map((round) =>
        roundRow(session, round, `Round ${round.index + 1}`, `round-${round.index}`),
      ),
    ],
  };
}

const text = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === '' ? 'n/a' : String(value);

interface SetupSpec {
  key: string;
  label: string;
  /** Differences in these rows change what the race compares. */
  matters: boolean;
  pick: (p: MachineProvenance, session: SessionView, index: number) => string;
}

/** The servers other than Unsloth do not report these settings, so they are not compared or guessed. */
const lm = (p: MachineProvenance) => p.server === 'lmstudio';
const other = (p: MachineProvenance) => p.server !== undefined;
const NOT_REPORTED = 'not reported';

const SETUP: readonly SetupSpec[] = [
  {
    key: 'model',
    label: 'Model',
    matters: true,
    pick: (p) => text(p.statusBefore?.activeModel ?? p.cloud?.model?.id),
  },
  {
    key: 'quant',
    label: 'Quant',
    matters: true,
    pick: (p) => (p.cloud ? 'the provider’s' : text(p.statusBefore?.quant)),
  },
  {
    key: 'backend',
    label: 'Backend',
    matters: true,
    pick: (p) =>
      p.cloud
        ? `${CLOUD_INFO[p.cloud.provider].label} API, cloud`
        : p.statusBefore
          ? p.server
            ? p.statusBefore.backend === 'other'
              ? serverName(p.server, p.statusBefore)
              : `${serverName(p.server, p.statusBefore)} ${backendLabel(p.statusBefore.backend)}`
            : backendLabel(p.statusBefore.backend)
          : 'n/a',
  },
  {
    key: 'context',
    label: 'Context',
    matters: false,
    pick: (p) =>
      p.statusBefore?.contextLength
        ? `${p.statusBefore.contextLength.toLocaleString('en-US')} tokens`
        : 'n/a',
  },
  {
    key: 'slots',
    label: 'Slots',
    matters: false,
    pick: (p) => text(p.statusBefore?.parallelSlots),
  },
  {
    key: 'speculative',
    label: 'Speculative decoding',
    matters: true,
    pick: (p) => {
      const s = p.statusBefore;
      if (!s) return 'n/a';
      if (other(p)) return NOT_REPORTED;
      if (!speculativeOn(s)) return s.specFallbackReason ? `off (${s.specFallbackReason})` : 'off';
      const draft = s.specDraftMax ? `${s.specDraftMax} draft tokens a step` : null;
      return [s.speculativeType, s.specDrafterKind, draft].filter(Boolean).join(' · ');
    },
  },
  {
    key: 'kv',
    label: 'KV cache',
    matters: true,
    pick: (p) =>
      p.statusBefore
        ? other(p)
          ? NOT_REPORTED
          : (p.statusBefore.cacheTypeKv ?? 'Unsloth default')
        : 'n/a',
  },
  {
    key: 'gpu-memory',
    label: 'GPU memory mode',
    matters: true,
    pick: (p) =>
      p.statusBefore
        ? other(p)
          ? NOT_REPORTED
          : (p.statusBefore.gpuMemoryMode ?? 'Unsloth default')
        : 'n/a',
  },
  {
    key: 'batch',
    label: 'Prompt batch',
    matters: true,
    pick: (p) => {
      const s = p.statusBefore;
      if (!s) return 'n/a';
      if (other(p)) return NOT_REPORTED;
      // Races recorded before phase 23 did not read these.
      if (s.batchSize === undefined) return 'not recorded';
      const size = (value: number | null | undefined) =>
        typeof value === 'number' ? value.toLocaleString('en-US') : 'default';
      return `${size(s.batchSize)} / ${size(s.microBatchSize)} micro`;
    },
  },
  {
    key: 'vision',
    label: 'Vision projector',
    matters: false,
    pick: (p) => {
      const s = p.statusBefore;
      if (!s) return 'n/a';
      if (s.isVision) return 'loaded';
      return s.visionDisabled ? 'left out' : 'none';
    },
  },
  {
    key: 'thinking',
    label: 'Thinking',
    matters: true,
    pick: (p) => {
      const body = p.request;
      if (!body) return 'n/a';
      if (lm(p)) {
        // LM Studio takes one reasoning setting: off, on, or an effort level.
        const r = typeof body.reasoning === 'string' ? body.reasoning : null;
        return r === null ? 'model default' : r === 'off' ? 'off' : r === 'on' ? 'on' : `on, ${r}`;
      }
      if (p.server === 'ollama') {
        // Ollama takes true or false, or a level for models that think at one.
        const think = body.think;
        if (think === undefined) return p.statusBefore?.supportsReasoning ? 'model default' : 'off';
        return think === false ? 'off' : think === true ? 'on' : `on, ${String(think)}`;
      }
      const effort = typeof body.reasoning_effort === 'string' ? `, ${body.reasoning_effort}` : '';
      if (p.server === 'openai-compatible') {
        const kwargs = body.chat_template_kwargs as { enable_thinking?: unknown } | undefined;
        return kwargs?.enable_thinking === false ? 'off' : `on${effort}`;
      }
      return body.enable_thinking === false ? 'off' : `on${effort}`;
    },
  },
  {
    key: 'unsloth',
    label: 'Unsloth Studio',
    matters: false,
    pick: (p) => {
      if (!other(p)) return text(p.versions.studio ?? p.versions.unsloth);
      if (p.server && p.server !== 'lmstudio') {
        // Another server in place of Unsloth: which one, and how much of the model is on the GPU.
        const e = p.statusBefore?.engine;
        const name = serverName(p.server, p.statusBefore);
        const vram =
          e?.sizeBytes && e.sizeVramBytes !== null
            ? `${Math.round((e.sizeVramBytes / e.sizeBytes) * 100)}% in GPU memory`
            : null;
        return [`${name}${e?.version ? ` ${e.version}` : ''} instead`, vram]
          .filter(Boolean)
          .join(' · ');
      }
      // LM Studio in place of Unsloth: what it says about how the model was loaded.
      const d = p.statusBefore?.lmstudio;
      const flash =
        d?.flashAttention === null || d?.flashAttention === undefined
          ? null
          : `flash attention ${d.flashAttention ? 'on' : 'off'}`;
      const kv =
        d?.offloadKvToGpu === null || d?.offloadKvToGpu === undefined
          ? null
          : `KV cache on ${d.offloadKvToGpu ? 'GPU' : 'CPU'}`;
      return ['LM Studio instead', flash, kv].filter(Boolean).join(' · ');
    },
  },
  { key: 'llama', label: 'llama.cpp', matters: false, pick: (p) => text(p.versions.llamaCpp) },
  {
    key: 'gpu',
    label: 'GPU',
    matters: false,
    pick: (p) =>
      p.gpus.length === 0
        ? text(p.platform.backend)
        : p.gpus
            .map((gpu) => (gpu.memoryGb ? `${gpu.name}, ${gpu.memoryGb} GB` : gpu.name))
            .join('; '),
  },
  { key: 'os', label: 'System', matters: false, pick: (p) => text(p.platform.os) },
  {
    key: 'ram',
    label: 'Memory',
    matters: false,
    pick: (p) => (p.platform.memoryTotalGb === null ? 'n/a' : `${p.platform.memoryTotalGb} GB`),
  },
  { key: 'notes', label: 'Notes', matters: false, pick: (_p, s, i) => text(s.machines[i]?.notes) },
  {
    key: 'address',
    label: 'Address',
    matters: false,
    pick: (_p, s, i) => text(s.machines[i]?.baseUrl),
  },
];

/** What each machine ran, from the snapshot taken with the race. */
export function setupTable(session: SessionView): TableModel {
  const provenance = session.machines.map(
    (machine) => session.provenance.find((p) => p.machineId === machine.id) ?? null,
  );
  return {
    title: 'Setup',
    columns: ['Setting', ...session.machines.map((m) => m.name)],
    rows: SETUP.map((spec) => {
      const values = provenance.map((p, i) => (p ? spec.pick(p, session, i) : 'n/a'));
      return {
        key: spec.key,
        label: spec.label,
        unit: null,
        hint: null,
        cells: values.map((value) => ({ value, text: value })),
        differs: spec.matters && session.machines.length > 1 && new Set(values).size > 1,
      };
    }),
  };
}

export interface ScoreLine {
  key: string;
  kind: 'win' | 'tie';
  text: string;
  winnerId: string | null;
}

/**
 * Only metrics that do not depend on how much each model chose to write get a headline, and only
 * ones a machine's server reports where it reports them (see headlineRows).
 */
const HEADLINES: Record<string, { noun: string; win: (winner: string, ratio: string) => string }> =
  {
    ttft: {
      noun: 'Time to first token',
      win: (w, r) => `${w} reaches its first token ${r}× sooner`,
    },
    decode: { noun: 'Decode speed', win: (w, r) => `${w} decodes ${r}× faster` },
    prompt: { noun: 'Prompt processing', win: (w, r) => `${w} processes the prompt ${r}× faster` },
    tokensPerJoule: {
      noun: 'Energy efficiency',
      win: (w, r) => `${w} gets ${r}× more tokens per joule`,
    },
    pass: {
      noun: 'Tests passed',
      win: (w) => `${w} solves more problems, a gap the paired test says is not chance`,
    },
    aggregate: {
      noun: 'Aggregate output speed',
      win: (w, r) => `${w} delivers ${r}× more tokens per second in total`,
    },
    ttftMedian: {
      noun: 'Time to first token under load',
      win: (w, r) => `${w} reaches the first token ${r}× sooner under load`,
    },
  };

/**
 * The rows headlines are made from. Where the machines' servers report a measurement themselves
 * (SERVER_METRICS), their number is used, since it leaves out the network and Model Duel's own
 * handling. It is used only when every machine reported it, so no headline compares one machine's
 * server with another machine's network; otherwise Model Duel's measurement stands for all.
 */
export function headlineRows(rows: readonly StatRow[]): Array<{ row: StatRow; headline: string }> {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const out: Array<{ row: StatRow; headline: string }> = [];
  for (const row of rows) {
    if (!HEADLINES[row.key]) continue;
    const server = SERVER_METRICS[row.key] ? byKey.get(SERVER_METRICS[row.key] ?? '') : undefined;
    // Every machine with a measurement has the server's number too; a machine with neither,
    // such as one that failed every round, is in no comparison either way.
    const everyone =
      server?.summaries.every((summary, i) => summary.n > 0 || (row.summaries[i]?.n ?? 0) === 0) ??
      false;
    out.push({ row: server && everyone ? server : row, headline: row.key });
  }
  return out;
}

/** The metrics a race of this kind is headlined by, in the comparison's order. */
export function headlineMetrics(kind: MetricKind): MetricSpec[] {
  return metricsFor(kind).filter((metric) => HEADLINES[metric.key]);
}

/** Sentences for the scoreboard: a winner only where the gate names one, otherwise a tie. */
export function scoreboard(session: SessionView): ScoreLine[] {
  if (session.machines.length < 2) return [];
  const lines: ScoreLine[] = [];
  for (const { row, headline: key } of headlineRows(sessionStats(session))) {
    const headline = HEADLINES[key];
    const { verdict } = row;
    if (
      !headline ||
      verdict.kind === 'none' ||
      verdict.leader === null ||
      verdict.runnerUp === null
    ) {
      continue;
    }
    const leader = session.machines[verdict.leader];
    const runnerUp = session.machines[verdict.runnerUp];
    const a = formatValue(centre(row.summaries[verdict.leader], row.statistic), row.unit);
    const b = formatValue(centre(row.summaries[verdict.runnerUp], row.statistic), row.unit);
    const against = session.machines.length > 2 ? ` for ${runnerUp?.name ?? ''}` : '';
    if (verdict.kind === 'win') {
      const ratio =
        verdict.ratio !== null && Number.isFinite(verdict.ratio) ? verdict.ratio.toFixed(2) : '∞';
      lines.push({
        key: row.key,
        kind: 'win',
        text: `${headline.win(leader?.name ?? '', ratio)}: ${a} against ${b}${against}.`,
        winnerId: leader?.id ?? null,
      });
    } else {
      lines.push({
        key: row.key,
        kind: 'tie',
        text: `${headline.noun} is a tie: ${a} against ${b}${against}, within the noise.`,
        winnerId: null,
      });
    }
  }
  return lines;
}

function csvField(value: number | string | null | undefined): string {
  return csvCell(typeof value === 'number' ? Math.round(value * 1000) / 1000 : value);
}

/** Tables as CSV: each table's own header row, a blank line between tables. */
export function toCsv(tables: readonly TableModel[]): string {
  return tables
    .map((table) => {
      const header = [table.columns[0] ?? '', 'Unit', ...table.columns.slice(1)];
      const rows = table.rows.map((row) => [
        row.label,
        row.unit ?? '',
        ...row.cells.map((cell) => cell.value),
      ]);
      return [header, ...rows].map((cells) => cells.map(csvField).join(',')).join('\r\n');
    })
    .join('\r\n\r\n')
    .concat('\r\n');
}

/**
 * Text from machines, models or people made inert in Markdown: no HTML, links, emphasis or code,
 * and nothing that ends a table cell or line.
 */
/**
 * Text from machines as plain Markdown: no HTML, no markup, and no links, which GitHub-flavoured
 * viewers would otherwise make of bare addresses, www. names and e-mail addresses.
 */
function mdText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]!]/g, '\\$&')
    .replace(/\|/g, '\\|')
    .replace(/:\/\//g, ':&#47;&#47;')
    .replace(/\b(www)\./gi, '$1&#46;')
    .replace(/@/g, '&#64;')
    .replace(/\r\n|\r|\n/g, ' ');
}

function mdTable(table: TableModel, withDetail: boolean): string {
  const lines = [
    `| ${table.columns.map(mdText).join(' | ')} |`,
    `| ${table.columns.map(() => '---').join(' | ')} |`,
  ];
  for (const row of table.rows) {
    const label = mdText(row.hint ? `${row.label} (${row.hint})` : row.label);
    const cells = row.cells.map((cell) => {
      const main = cell.best ? `**${mdText(cell.text)}**` : mdText(cell.text);
      return withDetail && cell.detail ? `${main}<br>${mdText(cell.detail)}` : main;
    });
    lines.push(`| ${[label, ...cells].join(' | ')} |`);
  }
  return lines.join('\n');
}

/** The round table with each machine's three cells joined, as on the page. */
function mdRounds(session: SessionView): string {
  const table = roundTable(session);
  const joined: TableModel = {
    title: table.title,
    columns: ['Round', ...session.machines.map((m) => m.name), 'Flags'],
    rows: table.rows.map((row) => {
      const cells: TableCell[] = [];
      for (let i = 0; i < session.machines.length; i += 1) {
        const [first, speed, rtt] = row.cells.slice(i * 3, i * 3 + 3);
        const parts = [first?.text, speed?.text, rtt?.text].filter((part) => part);
        cells.push({ value: null, text: parts.join(' · ') });
      }
      cells.push(row.cells[row.cells.length - 1] ?? { value: '', text: '' });
      return { ...row, cells };
    }),
  };
  return mdTable(joined, false);
}

/** A summary that stands on its own: what ran, how, the results and what they mean. */
export function toMarkdown(session: SessionView): string {
  const when = new Date(session.createdAt).toISOString().replace('T', ' ').slice(0, 16);
  const names = session.machines.map((m) => m.name);
  const plan = session.plan;
  const lines: string[] = [
    `# Model Duel: ${mdText(names.join(' against '))}`,
    '',
    `Race of ${when} UTC, ${session.rounds.length} ${session.rounds.length === 1 ? 'round' : 'rounds'}, state ${session.state}.`,
    '',
  ];
  const scores = scoreboard(session);
  if (scores.length > 0) {
    lines.push('## Scoreboard', '', ...scores.map((line) => `- ${mdText(line.text)}`), '');
  }
  lines.push(
    `## ${comparisonTable(session).title}`,
    '',
    mdTable(comparisonTable(session), true),
    '',
  );
  lines.push('## Rounds', '', mdRounds(session), '');
  lines.push('## Setup', '', mdTable(setupTable(session), false), '');
  const cfg = session.config;
  const preset = PRESETS.find((p) => p.id === cfg.preset)?.label ?? cfg.preset;
  const sampling = cfg.sampling;
  lines.push(
    '## Settings',
    '',
    `- Prompt: ${preset}, ${cfg.prompt.split(/\s+/).filter(Boolean).length.toLocaleString('en-US')} words, starting "${mdText(cfg.prompt.slice(0, 160))}${cfg.prompt.length > 160 ? '…' : ''}"`,
    `- Max tokens ${cfg.maxTokens}, thinking ${cfg.thinking ? 'on' : 'off'}${cfg.reasoningEffort ? `, effort ${cfg.reasoningEffort}` : ''}`,
    `- ${cfg.prefill === 'cold' ? 'Cold' : 'Warm'} prefill: ${cfg.prefill === 'cold' ? "a fresh line started each round's prompt and the seed was sent, so no cached prompt helped" : 'the same prompt every round without a seed, so later rounds could reuse the cache'}`,
    `- Sampling: temperature ${sampling.temperature}, top-p ${sampling.topP}, top-k ${sampling.topK}, min-p ${sampling.minP}, repetition penalty ${sampling.repetitionPenalty}${cfg.prefill === 'cold' ? `, seed ${sampling.seed}` : ''}`,
  );
  if (cfg.mode === 'throughput') {
    lines.push(
      `- Throughput: ${cfg.concurrency} identical requests sent at once to each machine every round. The aggregate speed is every finished request's output tokens over the time from the first sent to the last done, so it includes each request's prompt processing and any wait for a slot.`,
    );
  }
  lines.push(
    `- Plan: ${plan.rounds} ${plan.rounds === 1 ? 'round' : 'rounds'}, warm-up ${plan.warmup ? 'on' : 'off'}, ${plan.settleMs / 1000} s between rounds, machines ${plan.sequencing === 'concurrent' ? 'together' : 'taking turns in ABBA order'}, rounds summed up by their ${statisticWord(statisticOf(plan))}`,
    `- Telemetry: ${session.telemetry.enabled ? 'on, read twice a second' : 'off'}`,
    '',
    '## How to read this',
    '',
    '- Rows marked "server" or "Unsloth" are what the machine\'s own server measured, without the network. The other times are measured by Model Duel from the moment a request left it, so they include the network and the request\'s handling.',
    `- A machine wins a row only when its ${statisticWord(statisticOf(plan))} is more than ${Math.round((GATE_RATIO - 1) * 100)} percent better than the runner-up's, or both ran at least ${RANGE_MIN_ROUNDS} rounds and its round-to-round range does not overlap the runner-up's. Otherwise the row is a tie. Failed rounds and the warm-up never count.`,
    metricKind(session) === 'throughput'
      ? '- Ratio headlines cover aggregate output speed, time to first token under load and tokens per joule, for the same number of requests at once on every machine.'
      : "- Ratio headlines cover only time to first token, decode speed, prompt processing and tokens per joule, which do not depend on how much each model chose to write. Time to first token and decode speed are the servers' own numbers when every machine reports them, and Model Duel's measurement otherwise.",
    '- Energy is approximate: GPU board power on NVIDIA and the GPU rail on Apple, read twice a second and added up over the run.',
    '',
    'Made with Model Duel.',
    '',
  );
  return lines.join('\n');
}
