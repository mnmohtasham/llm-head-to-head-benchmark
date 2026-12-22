import { describe, expect, it } from 'vitest';
import { DEFAULT_SAMPLING } from '../src/chat';
import { CORE_PACKS, isPack, SKILLS } from '../src/packs';
import { isFixedLength, suggestedMaxTokens } from '../src/presets';
import { DEFAULT_PLAN } from '../src/session';
import {
  STANDARD_SUITES,
  standardDeviations,
  standardNote,
  standardSummary,
} from '../src/standard';
import { summarize, variation, NOISY_CV } from '../src/stats';
import {
  expandSuite,
  MAX_SUITE_RACES,
  SUITE_PRESET_IDS,
  suiteIndex,
  suiteIndexCsv,
  suiteLabel,
  suiteRequestSchema,
  suiteSize,
  type Suite,
  type SuiteMachineResult,
  type SuiteRace,
} from '../src/suite';

const standard = {
  preset: 'short' as const,
  maxTokens: 256,
  thinking: false,
  prefill: 'cold' as const,
  sampling: { ...DEFAULT_SAMPLING },
};

describe('the standard conditions', () => {
  it('pass a standard prompt at its own Max tokens, whatever the thinking setting', () => {
    expect(standardDeviations(standard, DEFAULT_PLAN)).toEqual([]);
    expect(
      standardDeviations({ ...standard, thinking: true, maxTokens: 2048 }, DEFAULT_PLAN),
    ).toEqual([]);
    // More rounds than the least are still standard.
    expect(standardDeviations(standard, { rounds: 10, warmup: true })).toEqual([]);
    expect(standardNote([])).toContain('Standard test (v3)');
  });

  it('name each way a race differs', () => {
    expect(standardDeviations({ ...standard, preset: 'custom' }, DEFAULT_PLAN)).toEqual([
      'a custom prompt',
    ]);
    expect(standardDeviations({ ...standard, maxTokens: 300 }, DEFAULT_PLAN)).toEqual([
      'Max tokens 300, where the standard is 256',
    ]);
    // The standard for thinking on is not the standard for thinking off.
    expect(standardDeviations({ ...standard, thinking: true }, DEFAULT_PLAN)).toEqual([
      'Max tokens 256, where the standard is 2,048',
    ]);
    const all = standardDeviations(
      {
        ...standard,
        prefill: 'warm',
        sampling: { ...DEFAULT_SAMPLING, temperature: 0, seed: 7 },
      },
      { rounds: 1, warmup: false },
    );
    // The seed is not sent with warm prefill, so it is no deviation there.
    expect(all).toEqual(['warm prefill', 'temperature 0', 'no warm-up', '1 round, fewer than 3']);
    expect(
      standardDeviations({ ...standard, sampling: { ...DEFAULT_SAMPLING, seed: 7 } }, DEFAULT_PLAN),
    ).toEqual(['seed 7']);
    expect(standardNote(all)).toBe(
      'Not a standard test: warm prefill; temperature 0; no warm-up; 1 round, fewer than 3.',
    );
    expect(standardSummary('island-day-night', true)).toContain('Max tokens 24,000');
  });
});

describe('the standard suites', () => {
  it('are made of standard prompts, each once, and fit in one suite', () => {
    expect(new Set(STANDARD_SUITES.map((s) => s.id)).size).toBe(STANDARD_SUITES.length);
    for (const suite of STANDARD_SUITES) {
      expect(new Set(suite.presets).size).toBe(suite.presets.length);
      for (const preset of suite.presets) expect(SUITE_PRESET_IDS).toContain(preset);
      const parsed = suiteRequestSchema.safeParse({
        machineIds: ['a', 'b'],
        presets: [...suite.presets],
        thinking: [...suite.thinking],
        standardMaxTokens: true,
      });
      expect(parsed.success, suite.id).toBe(true);
      if (parsed.success) expect(suiteSize(parsed.data)).toBeLessThanOrEqual(MAX_SUITE_RACES);
    }
    // Both scorecards hold the speed prompts and every skill, so each gives both scores.
    for (const id of ['scorecard', 'scorecard-thinking']) {
      const presets = STANDARD_SUITES.find((s) => s.id === id)?.presets ?? [];
      expect(presets.filter(isFixedLength)).toHaveLength(3);
      expect(presets.filter(isPack)).toEqual(CORE_PACKS);
    }
    // The deep ones test every skill there is.
    for (const id of ['deep', 'deep-thinking']) {
      const presets = STANDARD_SUITES.find((s) => s.id === id)?.presets ?? [];
      expect(presets.filter(isFixedLength)).toHaveLength(3);
      expect(presets.filter(isPack)).toEqual(SKILLS.map((skill) => skill.pack));
    }
  });

  it('give every race the Max tokens of its own prompt and thinking setting', () => {
    const axes = {
      presets: ['short', 'island-day-night'] as Array<'short' | 'island-day-night'>,
      thinking: [
        { thinking: false, reasoningEffort: null },
        { thinking: true, reasoningEffort: null },
      ],
      // Not used once the standard values are asked for.
      maxTokens: [512, 2048],
      standardMaxTokens: true,
    };
    expect(suiteSize(axes)).toBe(4);
    expect(expandSuite(axes).map((c) => [c.preset, c.thinking, c.maxTokens])).toEqual([
      ['short', false, suggestedMaxTokens('short', false)],
      ['short', true, suggestedMaxTokens('short', true)],
      ['island-day-night', false, 16000],
      ['island-day-night', true, 24000],
    ]);
    // Without it, the values are an axis as before, and one is needed.
    expect(expandSuite({ ...axes, standardMaxTokens: false })).toHaveLength(8);
    const none = suiteRequestSchema.safeParse({
      machineIds: ['a'],
      presets: ['short'],
      thinking: [{ thinking: false }],
    });
    expect(none.success).toBe(false);
    const parsed = suiteRequestSchema.parse({
      machineIds: ['a'],
      presets: ['short'],
      thinking: [{ thinking: false }],
      standardMaxTokens: true,
    });
    expect(parsed.maxTokens).toEqual([]);
    expect(suiteLabel(parsed)).toBe('Short · thinking off · standard Max tokens');
  });
});

const MACHINES = [
  { id: 'a', name: 'Fast', color: '#fff' },
  { id: 'b', name: 'Slow', color: '#000' },
];

function result(machineId: string, decode: number | null, ttft: number | null): SuiteMachineResult {
  return {
    machineId,
    name: machineId,
    color: '#fff',
    state: decode === null ? 'failed' : 'done',
    rounds: 3,
    roundsDone: decode === null ? 0 : 3,
    error: null,
    headlines: {
      decode: { key: 'decode', value: decode, source: 'measured' },
      ttft: { key: 'ttft', value: ttft, source: 'measured' },
    },
  };
}

function suiteOf(races: SuiteMachineResult[][], machines = MACHINES): Suite {
  const settings = suiteRequestSchema.parse({
    machineIds: machines.map((m) => m.id),
    presets: ['short'],
    thinking: [{ thinking: false }],
    standardMaxTokens: true,
  });
  const { machineIds: _ids, ...rest } = settings;
  return {
    schemaVersion: 1,
    id: '33333333-3333-4333-8333-333333333333',
    createdAt: '2026-11-29T10:00:00.000Z',
    finishedAt: '2026-11-29T10:05:00.000Z',
    state: 'done',
    error: null,
    machines,
    settings: rest,
    races: races.map((results, index): SuiteRace => ({
      index,
      combo: { preset: 'short', thinking: false, reasoningEffort: null, maxTokens: 256 },
      state: 'done',
      sessionId: null,
      startedAt: null,
      finishedAt: null,
      error: null,
      issues: [],
      results,
    })),
  };
}

const cell = (suite: Suite, machine: number, metric: string) => {
  const index = suiteIndex(suite);
  const at = index?.metrics.findIndex((m) => m.key === metric) ?? -1;
  return index?.rows[machine]?.cells[at]?.index ?? null;
};

describe('the suite index', () => {
  it('is the geometric mean of each race’s ratio to the best machine', () => {
    // Speed: higher is better. Slow is half as fast in one race and an eighth in the other.
    const suite = suiteOf([
      [result('a', 100, 200), result('b', 50, 400)],
      [result('a', 80, 100), result('b', 10, 100)],
    ]);
    expect(cell(suite, 0, 'decode')).toBeCloseTo(100, 6);
    expect(cell(suite, 1, 'decode')).toBeCloseTo(25, 6);
    // Time to first token: lower is better. Slow takes twice as long once and ties once.
    expect(cell(suite, 0, 'ttft')).toBeCloseTo(100, 6);
    expect(cell(suite, 1, 'ttft')).toBeCloseTo(Math.sqrt(0.5) * 100, 6);
    expect(suiteIndex(suite)?.metrics.find((m) => m.key === 'decode')?.races).toBe(2);
  });

  it('has no machine at 100 when each wins a race', () => {
    const suite = suiteOf([
      [result('a', 100, 100), result('b', 50, 100)],
      [result('a', 50, 100), result('b', 100, 100)],
    ]);
    expect(cell(suite, 0, 'decode')).toBeCloseTo(Math.sqrt(0.5) * 100, 6);
    expect(cell(suite, 1, 'decode')).toBeCloseTo(Math.sqrt(0.5) * 100, 6);
  });

  it('counts a race only when every machine has a number for the metric', () => {
    const suite = suiteOf([
      [result('a', 100, 100), result('b', 50, 100)],
      // Slow failed this race: counting it would rest Fast's index on a race Slow never ran.
      [result('a', 100, 100), result('b', null, null)],
      // A zero cannot be a ratio.
      [result('a', 100, 0), result('b', 100, 50)],
    ]);
    const index = suiteIndex(suite);
    expect(index?.metrics.find((m) => m.key === 'decode')?.races).toBe(2);
    expect(index?.metrics.find((m) => m.key === 'ttft')?.races).toBe(1);
    expect(cell(suite, 1, 'decode')).toBeCloseTo(Math.sqrt(0.5) * 100, 6);
    // A metric no race reported has no index, rather than a made-up 100.
    expect(index?.rows[0]?.cells.some((c) => c.index === null)).toBe(true);
  });

  it('needs two machines and at least one race to count', () => {
    expect(suiteIndex(suiteOf([[result('a', 100, 100)]], MACHINES.slice(0, 1)))).toBeNull();
    expect(suiteIndex(suiteOf([]))).toBeNull();
    expect(suiteIndex(suiteOf([[result('a', 100, 100), result('b', null, null)]]))).toBeNull();
  });

  it('exports as CSV, with the races each column counts', () => {
    const index = suiteIndex(
      suiteOf(
        [[result('a', 100, 200), result('b', 50, 400)]],
        [
          { id: 'a', name: '=Fast', color: '#fff' },
          { id: 'b', name: 'Slow', color: '#000' },
        ],
      ),
    );
    if (!index) throw new Error('no index');
    const lines = suiteIndexCsv(index).trimEnd().split('\n');
    expect(lines[0]).toMatch(/^Machine,.*index \(%\)/);
    // A name cannot start a spreadsheet formula.
    expect(lines[1]?.startsWith('=')).toBe(false);
    expect(lines[2]).toMatch(/^Slow,/);
    expect(lines[2]).toContain('50');
    expect(lines.at(-1)).toMatch(/^Races counted,/);
  });
});

describe('the spread of a metric', () => {
  it('is the standard deviation as a share of the mean', () => {
    const steady = summarize([100, 101, 99]);
    expect(variation(steady)).toBeCloseTo(0.01, 6);
    expect((variation(steady) ?? 1) > NOISY_CV).toBe(false);
    expect((variation(summarize([100, 130, 70])) ?? 0) > NOISY_CV).toBe(true);
    // One round has no spread, and a mean of zero no share.
    expect(variation(summarize([100]))).toBeNull();
    expect(variation(summarize([0, 0, 0]))).toBeNull();
    expect(variation(summarize([-1, 1]))).toBeNull();
  });
});
