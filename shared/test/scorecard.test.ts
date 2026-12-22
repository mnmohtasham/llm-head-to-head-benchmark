import { describe, expect, it } from 'vitest';
import { PACK_SIZES, SKILLS } from '../src/packs';
import {
  board,
  qualityMargin,
  scorecardCsv,
  scorecards,
  speedScore,
  summarizeSuite,
} from '../src/scorecard';
import { STANDARD_SUITES, STANDARD_VERSION } from '../src/standard';
import {
  expandSuite,
  suiteRequestSchema,
  type Suite,
  type SuiteMachineResult,
  type SuitePresetId,
} from '../src/suite';

const MACHINES = [
  { id: 'a', name: 'RTX', color: '#fff' },
  { id: 'b', name: 'Mac', color: '#000' },
];

/** Answers of a pack: `right` right ones, then wrong ones. */
const answers = (pack: keyof typeof PACK_SIZES, right: number) =>
  '1'.repeat(right) + '0'.repeat(PACK_SIZES[pack] - right);

interface Machine {
  write: number;
  /** Tokens read a second. */
  read: number;
  /** Right answers per pack, in the order of SKILLS. */
  right: number[];
  over?: Partial<SuiteMachineResult>;
}

function resultOf(machineId: string, preset: SuitePresetId, m: Machine): SuiteMachineResult {
  const skill = SKILLS.findIndex((s) => s.pack === preset);
  const tokens = preset === 'speed-4k' ? 4000 : preset === 'speed-16k' ? 16000 : 40;
  const pack = SKILLS[skill]?.pack;
  return {
    machineId,
    name: machineId,
    color: '#fff',
    state: 'done',
    rounds: 3,
    roundsDone: 3,
    error: null,
    headlines: {
      decode: { key: 'decodeServer', value: m.write, source: 'server' },
      ttft: { key: 'ttft', value: (tokens / m.read) * 1000, source: 'measured' },
    },
    standardDiff: [],
    standardVersion: STANDARD_VERSION,
    kvCache: null,
    model: 'org/Model-GGUF',
    quant: 'Q4_K_M',
    graded: pack
      ? { answers: answers(pack, m.right[skill] ?? 0), ms: PACK_SIZES[pack] * 3000, joules: 3600 }
      : null,
    ...m.over,
  };
}

function suiteOf(machines: Machine[], id = 'scorecard'): Suite {
  const standard = STANDARD_SUITES.find((s) => s.id === id);
  if (!standard) throw new Error('no such suite');
  const { machineIds: _ids, ...settings } = suiteRequestSchema.parse({
    machineIds: machines.map((_, i) => MACHINES[i]?.id),
    presets: [...standard.presets],
    thinking: [...standard.thinking],
    standardMaxTokens: true,
  });
  return {
    schemaVersion: 1,
    id: '44444444-4444-4444-8444-444444444444',
    createdAt: '2026-12-22T10:00:00.000Z',
    finishedAt: '2026-12-22T10:30:00.000Z',
    state: 'done',
    error: null,
    machines: MACHINES.slice(0, machines.length),
    settings,
    races: expandSuite(settings).map((combo, index) => ({
      index,
      combo,
      state: 'done',
      sessionId: null,
      startedAt: null,
      finishedAt: null,
      error: null,
      issues: [],
      results: machines.map((m, i) => resultOf(MACHINES[i]?.id ?? '', combo.preset, m)),
    })),
  };
}

const PERFECT = SKILLS.map((s) => PACK_SIZES[s.pack]);
const HALF = PERFECT.map((n) => n / 2);
const only = (suite: Suite) => {
  const [card, ...rest] = scorecards(suite);
  if (!card || rest.length > 0) throw new Error('expected one scorecard');
  return card;
};

describe('the scorecard', () => {
  it('scores the reference machine 100 for speed, and one twice as fast 200', () => {
    expect(speedScore(30, 500)).toBeCloseTo(100);
    expect(speedScore(60, 1000)).toBeCloseTo(200);
    const [row] = only(suiteOf([{ write: 30, read: 500, right: HALF }])).rows;
    expect(row?.speed?.score).toBeCloseTo(100);
    expect(row?.speed?.write).toBeCloseTo(30);
    expect(row?.speed?.read).toBeCloseTo(500);
  });

  it('gives every skill the same weight in quality, however many problems it has', () => {
    // All of the code problems and nothing else: a fifth, though code is a seventh of the problems.
    const right = SKILLS.map((s) => (s.pack === 'code-hard' ? PACK_SIZES[s.pack] : 0));
    const [row] = only(suiteOf([{ write: 30, read: 500, right }])).rows;
    expect(row?.quality?.score).toBeCloseTo(20);
    expect(row?.skills.slice(0, 5).map((s) => s?.rate)).toEqual([0, 0, 100, 0, 0]);
    // The skills of the Deep suite were not raced, so they do not count.
    expect(row?.skills.slice(5).every((s) => s === null)).toBe(true);
  });

  it('counts every skill in the Deep suite, whose scores compare among themselves', () => {
    const right = SKILLS.map((s) => (s.pack === 'maths' ? PACK_SIZES[s.pack] : 0));
    const card = only(suiteOf([{ write: 30, read: 500, right }], 'deep'));
    expect(card.standard?.id).toBe('deep');
    expect(card.rows[0]?.quality?.score).toBeCloseTo(100 / SKILLS.length);
    expect(card.rows[0]?.comparable).toBe(true);
  });

  it('says how sure the quality score is', () => {
    const [row] = only(suiteOf([{ write: 30, read: 500, right: HALF }])).rows;
    // 140 problems at a half: a little over 8 points either way.
    expect(row?.quality?.margin).toBeGreaterThan(7);
    expect(row?.quality?.margin).toBeLessThan(10);
    expect(qualityMargin([{ passed: 400, graded: 400 }])).toBeLessThan(2);
  });

  it('counts right answers a minute and a watt-hour', () => {
    const [row] = only(suiteOf([{ write: 30, read: 500, right: PERFECT }])).rows;
    expect(row?.perMinute).toBeCloseTo(20);
    expect(row?.perWattHour).toBeCloseTo(140 / 5);
    const [unmeasured] = only(
      suiteOf([
        {
          write: 30,
          read: 500,
          right: PERFECT,
          over: { graded: { answers: '11', ms: 1000, joules: null } },
        },
      ]),
    ).rows;
    expect(unmeasured?.perWattHour).toBeNull();
  });

  it('names a winner on quality only when chance does not explain the gap', () => {
    const close = PERFECT.map((n, i) => (i === 0 ? n - 2 : n));
    const near = only(
      suiteOf([
        { write: 30, read: 500, right: PERFECT },
        { write: 30, read: 500, right: close },
      ]),
    );
    expect(near.qualityVerdict).toMatchObject({ win: false });
    const far = only(
      suiteOf([
        { write: 30, read: 500, right: HALF },
        { write: 90, read: 500, right: PERFECT },
      ]),
    );
    expect(far.qualityVerdict?.win).toBe(true);
    expect(far.qualityVerdict?.text).toMatch(/^Mac gives better answers, 100\.0 against 50\.0/);
    expect(far.speedVerdict).toEqual({ win: true, text: 'Mac is 1.7× as fast as RTX.' });
    expect(near.speedVerdict?.win).toBe(false);
  });

  it('compares with other days only when every race was standard and the same model ran', () => {
    const good = { write: 30, read: 500, right: HALF };
    const row = (over: Partial<SuiteMachineResult>, race = 1) => {
      const suite = suiteOf([good]);
      const results = suite.races[race]?.results;
      if (results?.[0]) results[0] = { ...results[0], ...over };
      return only(suite).rows[0];
    };
    expect(row({})).toMatchObject({ comparable: true, why: [], model: 'org/Model-GGUF' });
    expect(row({ standardDiff: ['warm prefill'] })?.why.join()).toContain('warm prefill');
    expect(row({ kvCache: 'q4_0' })?.why).toContain('the KV cache changed between races');
    expect(row({ quant: 'Q8_0' })?.why).toContain('the model changed between races');
    expect(row({ standardVersion: 2 })?.why.join()).toContain('not judged by version');
    expect(row({ state: 'failed' })?.why).toContain('7 of 8 races finished');
    expect(row({ graded: { answers: `-${'1'.repeat(39)}`, ms: 1, joules: 1 } }, 3)?.why).toContain(
      'some answers could not be graded',
    );
    const own = suiteOf([good]);
    own.settings.presets = own.settings.presets.slice(1);
    expect(only(own).rows[0]?.why).toContain('not one of the standard suites');
  });

  it('leaves out what a suite did not race', () => {
    const [speedOnly] = only(suiteOf([{ write: 60, read: 1000, right: [] }], 'speed')).rows;
    expect(speedOnly).toMatchObject({ quality: null, perMinute: null, comparable: true });
    expect(speedOnly?.speed?.score).toBeCloseTo(200);
    expect(scorecards(suiteOf([{ write: 60, read: 1000, right: [] }], 'coding'))).toEqual([]);
  });

  it('exports a row per machine', () => {
    const csv = scorecardCsv(scorecards(suiteOf([{ write: 30, read: 500, right: HALF }])));
    const [header, row, ...rest] = csv.trimEnd().split('\n');
    expect(rest).toEqual([]);
    expect(header).toContain('Quality (0-100)');
    expect(row).toContain('RTX,org/Model-GGUF,Q4_K_M,default,Off,50,');
    expect(row).toContain(`Scorecard,${STANDARD_VERSION},yes,`);
  });
});

describe('the board of every suite', () => {
  it('lists comparable scorecards only, best quality first', () => {
    const one = summarizeSuite(
      suiteOf([
        { write: 90, read: 900, right: HALF },
        { write: 30, read: 500, right: PERFECT },
      ]),
    );
    const speed = summarizeSuite(suiteOf([{ write: 99, read: 999, right: [] }], 'speed'));
    const off = suiteOf([
      { write: 30, read: 500, right: PERFECT, over: { standardDiff: ['no warm-up'] } },
    ]);
    const rows = board([speed, summarizeSuite(off), one]);
    expect(rows.map((r) => [r.machine.name, r.suite])).toEqual([
      ['Mac', 'Scorecard'],
      ['RTX', 'Scorecard'],
      ['RTX', 'Speed'],
    ]);
    const running = summarizeSuite({
      ...suiteOf([{ write: 30, read: 500, right: HALF }]),
      finishedAt: null,
      state: 'running',
    });
    expect(running.board).toEqual([]);
  });
});
