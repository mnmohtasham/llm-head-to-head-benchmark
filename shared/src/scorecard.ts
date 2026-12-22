import { csvCell } from './csv';
import { mcnemarP, passInterval, SKILLS, type SkillPack } from './packs';
import { kvCacheKey, STANDARD_VERSION, type StandardSuite } from './standard';
import { GATE_RATIO, PAIRED_P } from './stats';
import {
  SUITE_RACE_STATES,
  standardSuiteOf,
  suiteLabel,
  thinkingKey,
  thinkingLabel,
  type Suite,
  type SuiteMachineResult,
  type SuiteRaceState,
  type SuiteState,
  type SuiteThinking,
} from './suite';

/**
 * The scorecard sums a suite up in two scores that never mix: Quality, how much of the graded
 * problems the model gets right, and Speed, how fast the machine reads and writes. One number for
 * both would hide a trade that is the user's to make, so the figure that joins them keeps its unit
 * instead: right answers a minute.
 *
 * Neither score depends on who else raced. Quality is a share of fixed problems, and Speed is set
 * against a fixed reference, so a scorecard from one day compares with another day's, and a machine
 * alone has one.
 */

/** The machine that scores 100 for speed: it writes 30 and reads 500 tokens a second. */
export const SPEED_REFERENCE = { write: 30, read: 500 } as const;

/** The speed prompts, and about how many tokens each gives a machine to read. */
const SPEED_PROMPTS = [
  { preset: 'fixed-length', reads: null },
  { preset: 'speed-4k', reads: 4000 },
  { preset: 'speed-16k', reads: 16000 },
] as const;

export interface SkillScore {
  pack: SkillPack;
  label: string;
  passed: number;
  graded: number;
  /** The share passed, in percent. */
  rate: number;
  /** Its 95% Wilson interval. */
  interval: { low: number; high: number };
}

export interface ScorecardRow {
  machine: { id: string; name: string; color: string };
  /** The model and quantization its races ran, or null when they differ or are not known. */
  model: string | null;
  quant: string | null;
  /**
   * The mean of the skills' pass rates, from 0 to 100, so that a skill with more problems does not
   * weigh more, and the half-width of its 95% interval. Null without a graded pack.
   */
  quality: { score: number; margin: number } | null;
  /** One per skill of `SKILLS`, null where it was not raced or not graded. */
  skills: Array<SkillScore | null>;
  /** 100 for the reference machine; `write` and `read` in tokens a second. */
  speed: { score: number; write: number; read: number } | null;
  /** Right answers a minute, over every graded problem: speed and quality in one figure. */
  perMinute: number | null;
  /** Right answers for a watt-hour, where the machine's power was measured throughout. */
  perWattHour: number | null;
  /** A setting of the test: scorecards compare at the same KV cache only. Null for the default. */
  kvCache: string | null;
  /** True when it compares with every other scorecard of the same suite and standard version. */
  comparable: boolean;
  /** Why it does not, in short phrases. */
  why: string[];
}

export interface Scorecard {
  thinking: SuiteThinking;
  /** "Off", "On", or "On, low". */
  thinkingLabel: string;
  /** The standard suite the settings make, or null. */
  standard: StandardSuite | null;
  /** The version of the standard conditions the races were judged by. */
  version: number;
  rows: ScorecardRow[];
  /** What the scores say about the two best machines, a sentence each; null with fewer than two. */
  qualityVerdict: { win: boolean; text: string } | null;
  speedVerdict: { win: boolean; text: string } | null;
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const geometricMean = (values: readonly number[]) => Math.exp(mean(values.map(Math.log)));
const above0 = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The variance of a pass rate, from two more passes and two more failures than were seen. */
function rateVariance(passed: number, graded: number): number {
  const n = graded + 4;
  const p = (passed + 2) / n;
  return (p * (1 - p)) / n;
}

/** The half-width, in points, of the 95% interval of the mean of several pass rates. */
export function qualityMargin(
  skills: ReadonlyArray<Pick<SkillScore, 'passed' | 'graded'>>,
): number {
  const variance = skills.reduce((sum, s) => sum + rateVariance(s.passed, s.graded), 0);
  return (1.959964 * Math.sqrt(variance) * 100) / skills.length;
}

/** The reference machine is 100, and twice as fast at everything is 200. */
export function speedScore(write: number, read: number): number {
  return 100 * Math.sqrt((write / SPEED_REFERENCE.write) * (read / SPEED_REFERENCE.read));
}

function skillScores(results: ReadonlyMap<string, SuiteMachineResult>): Array<SkillScore | null> {
  return SKILLS.map(({ pack, label }) => {
    const answers = results.get(pack)?.graded?.answers ?? '';
    const passed = answers.split('1').length - 1;
    const graded = passed + answers.split('0').length - 1;
    const interval = passInterval(passed, graded);
    return interval
      ? { pack, label, passed, graded, rate: (passed / graded) * 100, interval }
      : null;
  });
}

function speedOf(results: ReadonlyMap<string, SuiteMachineResult>): ScorecardRow['speed'] {
  const writes: number[] = [];
  const reads: number[] = [];
  for (const { preset, reads: tokens } of SPEED_PROMPTS) {
    const headlines = results.get(preset)?.headlines;
    const decode = headlines?.decode?.value;
    const ttft = headlines?.ttft?.value;
    if (!above0(decode)) return null;
    writes.push(decode);
    if (tokens === null) continue;
    if (!above0(ttft)) return null;
    reads.push(tokens / (ttft / 1000));
  }
  const write = geometricMean(writes);
  const read = geometricMean(reads);
  return { score: speedScore(write, read), write, read };
}

/** The one value every result has, or null when they differ or none has one. */
function shared(values: ReadonlyArray<string | null | undefined>): string | null {
  const found = new Set(values);
  const [only] = found;
  return found.size === 1 ? (only ?? null) : null;
}

function whyNot(
  results: ReadonlyArray<SuiteMachineResult | null>,
  standard: StandardSuite | null,
): string[] {
  const why: string[] = [];
  if (!standard) why.push('not one of the standard suites');
  const finished = results.filter((r) => r?.state === 'done').length;
  if (finished < results.length) why.push(`${finished} of ${results.length} races finished`);
  const ungraded = results.filter((r) => r?.graded?.answers.includes('-')).length;
  if (ungraded > 0) why.push('some answers could not be graded');
  const off = results.filter((r) => r?.standardDiff && r.standardDiff.length > 0);
  if (off.length > 0) {
    const reasons = [...new Set(off.flatMap((r) => r?.standardDiff ?? []))];
    why.push(
      `${off.length === 1 ? '1 race was not a standard test' : `${off.length} races were not standard tests`} (${reasons.join('; ')})`,
    );
  }
  const done = results.filter((r): r is SuiteMachineResult => r?.state === 'done');
  if (done.some((r) => r.standardVersion !== STANDARD_VERSION)) {
    why.push(`not judged by version ${STANDARD_VERSION} of the standard conditions`);
  }
  if (new Set(done.map((r) => kvCacheKey(r.kvCache))).size > 1) {
    why.push('the KV cache changed between races');
  }
  if (new Set(done.map((r) => `${r.model}\n${r.quant}`)).size > 1) {
    why.push('the model changed between races');
  }
  return why;
}

/** Every graded answer of the skills, end to end, so two machines line up problem by problem. */
function allAnswers(results: ReadonlyMap<string, SuiteMachineResult>, packs: readonly SkillPack[]) {
  return packs.map((pack) => results.get(pack)?.graded?.answers ?? '');
}

function qualityVerdict(
  rows: readonly ScorecardRow[],
  results: ReadonlyArray<ReadonlyMap<string, SuiteMachineResult>>,
): Scorecard['qualityVerdict'] {
  const ranked = rows
    .map((row, index) => ({ row, index }))
    .filter((entry) => entry.row.quality !== null)
    .sort((a, b) => (b.row.quality?.score ?? 0) - (a.row.quality?.score ?? 0));
  const [first, second] = ranked;
  if (!first || !second) return null;
  const packs = SKILLS.map((s) => s.pack);
  const a = allAnswers(results[first.index] ?? new Map(), packs);
  const b = allAnswers(results[second.index] ?? new Map(), packs);
  let onlyA = 0;
  let onlyB = 0;
  a.forEach((answers, p) => {
    for (let i = 0; i < Math.min(answers.length, b[p]?.length ?? 0); i += 1) {
      if (answers[i] === '1' && b[p]?.[i] === '0') onlyA += 1;
      if (answers[i] === '0' && b[p]?.[i] === '1') onlyB += 1;
    }
  });
  const p = mcnemarP(onlyA, onlyB);
  const win = p < PAIRED_P && onlyA > onlyB;
  const names = [first.row.machine.name, second.row.machine.name];
  const scores = `${(first.row.quality?.score ?? 0).toFixed(1)} against ${(second.row.quality?.score ?? 0).toFixed(1)}`;
  const split = `${onlyA} ${onlyA === 1 ? 'problem' : 'problems'} only ${names[0]} got right, ${onlyB} only ${names[1]}`;
  return {
    win,
    text: win
      ? `${names[0]} gives better answers, ${scores}: ${split}, more than chance would give.`
      : `No clear winner on quality, ${scores}: ${split}, which chance alone can give.`,
  };
}

function speedVerdict(rows: readonly ScorecardRow[]): Scorecard['speedVerdict'] {
  const ranked = rows
    .filter((row) => row.speed !== null)
    .sort((a, b) => (b.speed?.score ?? 0) - (a.speed?.score ?? 0));
  const [first, second] = ranked;
  if (!first?.speed || !second?.speed) return null;
  const ratio = first.speed.score / second.speed.score;
  const win = ratio > GATE_RATIO;
  return {
    win,
    text: win
      ? `${first.machine.name} is ${ratio.toFixed(ratio < 10 ? 1 : 0)}× as fast as ${second.machine.name}.`
      : `${first.machine.name} and ${second.machine.name} are about as fast, within 10 percent.`,
  };
}

/**
 * A suite's scorecards, one per thinking setting; none when it raced neither a graded skill nor all
 * the speed prompts, or in throughput mode.
 */
export function scorecards(suite: Suite): Scorecard[] {
  if (suite.settings.mode === 'throughput') return [];
  const standard = standardSuiteOf(suite.settings);
  return suite.settings.thinking.flatMap((thinking): Scorecard[] => {
    const races = suite.races.filter((race) => thinkingKey(race.combo) === thinkingKey(thinking));
    const perMachine = suite.machines.map((machine) => {
      const all = races.map((race) => race.results.find((r) => r.machineId === machine.id) ?? null);
      // With several Max tokens values a prompt has several races; the first stands for it.
      const byPrompt = new Map<string, SuiteMachineResult>();
      races.forEach((race, i) => {
        const result = all[i];
        if (result && !byPrompt.has(race.combo.preset)) byPrompt.set(race.combo.preset, result);
      });
      return { all, byPrompt };
    });
    const rows = suite.machines.map((machine, m): ScorecardRow => {
      const { all, byPrompt } = perMachine[m] ?? { all: [], byPrompt: new Map() };
      const skills = skillScores(byPrompt);
      const raced = skills.filter((s): s is SkillScore => s !== null);
      const grades = raced.flatMap((s) => byPrompt.get(s.pack)?.graded ?? []);
      const passed = raced.reduce((sum, s) => sum + s.passed, 0);
      const ms = grades.reduce((sum, g) => sum + g.ms, 0);
      const joules = grades.reduce<number | null>(
        (sum, g) => (sum === null || g.joules === null ? null : sum + g.joules),
        0,
      );
      const done = all.filter((r) => r?.state === 'done');
      const why = whyNot(all, standard);
      return {
        machine,
        model: shared(done.map((r) => r?.model)),
        quant: shared(done.map((r) => r?.quant)),
        quality:
          raced.length === 0
            ? null
            : { score: mean(raced.map((s) => s.rate)), margin: qualityMargin(raced) },
        skills,
        speed: speedOf(byPrompt),
        perMinute: raced.length === 0 || ms <= 0 ? null : passed / (ms / 60_000),
        perWattHour: raced.length === 0 || !above0(joules) ? null : passed / (joules / 3600),
        kvCache: shared(done.map((r) => kvCacheKey(r?.kvCache))),
        comparable: why.length === 0,
        why,
      };
    });
    if (rows.every((row) => row.quality === null && row.speed === null)) return [];
    return [
      {
        thinking,
        thinkingLabel: thinkingLabel(thinking),
        standard,
        version: STANDARD_VERSION,
        rows,
        qualityVerdict: qualityVerdict(
          rows,
          perMachine.map((m) => m.byPrompt),
        ),
        speedVerdict: speedVerdict(rows),
      },
    ];
  });
}

const rounded = (value: number | null | undefined, digits = 1): number | null =>
  typeof value === 'number' ? Number(value.toFixed(digits)) : null;

/** The scorecards as CSV: a row per machine and thinking setting. */
export function scorecardCsv(cards: readonly Scorecard[]): string {
  const header = [
    'Machine',
    'Model',
    'Quantization',
    'KV cache',
    'Thinking',
    'Quality (0-100)',
    'Quality margin (95%)',
    ...SKILLS.map((skill) => `${skill.label} (%)`),
    'Speed (reference 100)',
    'Writing (tok/s)',
    'Reading (tok/s, approx.)',
    'Right answers a minute',
    'Right answers a watt-hour',
    'Standard suite',
    'Standard version',
    'Comparable',
    'Why not',
  ];
  const rows = cards.flatMap((card) =>
    card.rows.map((row) => [
      row.machine.name,
      row.model,
      row.quant,
      row.kvCache ?? 'default',
      card.thinkingLabel,
      rounded(row.quality?.score),
      rounded(row.quality?.margin),
      ...row.skills.map((skill) => rounded(skill?.rate)),
      rounded(row.speed?.score, 0),
      rounded(row.speed?.write),
      rounded(row.speed?.read, 0),
      rounded(row.perMinute, 2),
      rounded(row.perWattHour, 2),
      card.standard?.label ?? null,
      card.version,
      row.comparable ? 'yes' : 'no',
      row.why.join('; ') || null,
    ]),
  );
  return `${[header, ...rows].map((line) => line.map(csvCell).join(',')).join('\n')}\n`;
}

/** One machine's scorecard in one suite, as the board of all suites lists it. */
export interface BoardRow extends ScorecardRow {
  suiteId: string;
  finishedAt: string;
  thinkingLabel: string;
  /** The standard suite it comes from. */
  suite: string;
  version: number;
}

export interface SuiteSummary {
  id: string;
  createdAt: string;
  finishedAt: string | null;
  state: SuiteState;
  label: string;
  machines: Array<{ id: string; name: string; color: string }>;
  races: number;
  /** Races in each state. */
  counts: Record<SuiteRaceState, number>;
  /** The standard suite its settings make, by label; null for a suite of the user's own. */
  standard: string | null;
  /** Its scorecards that compare with other suites', for the board. */
  board: BoardRow[];
}

export function summarizeSuite(suite: Suite): SuiteSummary {
  const counts = Object.fromEntries(SUITE_RACE_STATES.map((state) => [state, 0])) as Record<
    SuiteRaceState,
    number
  >;
  for (const race of suite.races) counts[race.state] += 1;
  const { finishedAt } = suite;
  return {
    id: suite.id,
    createdAt: suite.createdAt,
    finishedAt,
    state: suite.state,
    label: suiteLabel(suite.settings),
    machines: suite.machines.map((m) => ({ ...m })),
    races: suite.races.length,
    counts,
    standard: standardSuiteOf(suite.settings)?.label ?? null,
    board:
      finishedAt === null
        ? []
        : scorecards(suite).flatMap((card) =>
            card.rows
              .filter((row) => row.comparable && card.standard !== null)
              .map((row) => ({
                ...row,
                suiteId: suite.id,
                finishedAt,
                thinkingLabel: card.thinkingLabel,
                suite: card.standard?.label ?? '',
                version: card.version,
              })),
          ),
  };
}

/**
 * Every comparable scorecard of every suite, best quality first, then by speed; a speed-only suite
 * has no quality and comes after those that do.
 */
export function board(summaries: ReadonlyArray<Pick<SuiteSummary, 'board'>>): BoardRow[] {
  return summaries
    .flatMap((summary) => summary.board)
    .sort(
      (a, b) =>
        (b.quality?.score ?? -1) - (a.quality?.score ?? -1) ||
        (b.speed?.score ?? 0) - (a.speed?.score ?? 0) ||
        b.finishedAt.localeCompare(a.finishedAt),
    );
}
