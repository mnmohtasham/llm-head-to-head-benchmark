import { describe, expect, it } from 'vitest';
import { DEFAULT_SAMPLING, type RunView, type TextConfig } from '../src/chat';
import { DEFAULT_HISTORY_FILTER, inHistoryOf } from '../src/history';
import { DEFAULT_PLAN, type MachineProvenance } from '../src/session';
import {
  kvCacheKey,
  kvCacheSetting,
  loadDeviations,
  machineLoadDeviations,
  raceStandardNote,
  runStandardDeviations,
  STANDARD_SUITES,
  STANDARD_VERSION,
} from '../src/standard';
import { BUSY_GPU_PCT, busyFlags } from '../src/stats';
import {
  standardSuiteOf,
  suiteRequestSchema,
  suiteScore,
  suiteScoreCsv,
  summarizeSuite,
  type Suite,
  type SuiteMachineResult,
  type SuiteSettings,
} from '../src/suite';
import { deviceRuns, runColumns } from '../src/runs';
import type { TelemetrySample } from '../src/telemetry';
import { makeDeviceRun, makeRun, makeSession, makeStatus } from './make';

const request = {
  preset: 'short' as const,
  maxTokens: 256,
  thinking: false,
  prefill: 'cold' as const,
  sampling: { ...DEFAULT_SAMPLING },
};

describe('the standard load (version 2)', () => {
  it('passes a model loaded as llama.cpp would by default', () => {
    expect(STANDARD_VERSION).toBe(2);
    expect(loadDeviations(makeStatus())).toEqual([]);
    // f16 is llama.cpp's own default, so naming it is not a deviation.
    expect(loadDeviations(makeStatus({ cacheTypeKv: 'f16' }))).toEqual([]);
    // Every layer placed on the GPU, as llama.cpp counted them.
    expect(loadDeviations(makeStatus({ totalLayers: 64, offloadedLayers: 65 }))).toEqual([]);
    expect(loadDeviations(makeStatus({ totalLayers: 64, gpuLayers: 99 }))).toEqual([]);
    // A speculative setting that fell back is off in effect.
    expect(
      loadDeviations(makeStatus({ speculativeType: 'mtp', specFallbackReason: 'no drafter' })),
    ).toEqual([]);
  });

  it('knows nothing of a machine with no model, or a cloud model', () => {
    expect(loadDeviations(null)).toEqual([]);
    expect(loadDeviations(makeStatus({ activeModel: null, speculativeType: 'mtp' }))).toEqual([]);
  });

  it('names each way a load differs', () => {
    expect(
      loadDeviations(
        makeStatus({
          speculativeType: 'auto',
          specDrafterKind: 'mtp',
          // A setting of the test, not a deviation: see kvCacheSetting.
          cacheTypeKv: 'q8_0',
          totalLayers: 64,
          gpuLayers: 40,
          cpuMoeLayers: 8,
          batchSize: 4096,
          microBatchSize: 1024,
          extraArgs: ['--flash-attn', 'off'],
        }),
      ),
    ).toEqual([
      'speculative decoding on (auto, mtp)',
      '40 of 64 layers on the GPU',
      '8 expert layers on the CPU',
      'batch size 4,096',
      'micro-batch size 1,024',
      'extra server arguments (--flash-attn off)',
    ]);
    expect(loadDeviations(makeStatus({ backend: 'mlx', mlxKvBits: 8 }))).toEqual([]);
    expect(loadDeviations(makeStatus({ memoryWarning: 'needs 14 GB, has 12 GB' }))).toEqual([
      'short of memory (needs 14 GB, has 12 GB)',
    ]);
    // Ollama says how much of the model is in GPU memory.
    expect(
      loadDeviations(
        makeStatus({
          server: 'ollama',
          engine: {
            name: 'Ollama',
            version: '0.12.6',
            params: null,
            family: null,
            sizeBytes: 10_000,
            sizeVramBytes: 7_000,
            capabilities: [],
            otherLoaded: [],
          },
        }),
      ),
    ).toEqual(['70% of the model in GPU memory']);
  });

  it('adds the load to what the race was asked', () => {
    expect(runStandardDeviations(request, DEFAULT_PLAN, makeStatus())).toEqual([]);
    expect(
      runStandardDeviations(
        { ...request, maxTokens: 300 },
        DEFAULT_PLAN,
        makeStatus({ speculativeType: 'mtp' }),
      ),
    ).toEqual(['Max tokens 300, where the standard is 256', 'speculative decoding on (mtp)']);
  });

  it('counts drafted tokens in the stream as speculative decoding, whatever the status said', () => {
    const drafted = { server: { timings: { draftN: 40 } } } as unknown as Pick<RunView, 'server'>;
    const plain = { server: { timings: { draftN: 0 } } } as unknown as Pick<RunView, 'server'>;
    expect(machineLoadDeviations(makeStatus(), [plain, drafted])).toEqual([
      'speculative decoding on (drafted tokens in the stream)',
    ]);
    expect(machineLoadDeviations(makeStatus(), [plain])).toEqual([]);
    // Named once when the status already says so.
    expect(machineLoadDeviations(makeStatus({ speculativeType: 'mtp' }), [drafted])).toEqual([
      'speculative decoding on (mtp)',
    ]);
  });

  it('takes the KV cache as a setting of the test, as thinking is', () => {
    expect(kvCacheSetting(makeStatus())).toBeNull();
    expect(kvCacheSetting(makeStatus({ cacheTypeKv: 'f16' }))).toBeNull();
    expect(kvCacheSetting(makeStatus({ cacheTypeKv: 'q4_0' }))).toBe('q4_0');
    expect(kvCacheSetting(makeStatus({ cacheTypeKv: 'Q8_0' }))).toBe('q8_0');
    expect(kvCacheSetting(makeStatus({ backend: 'mlx', mlxKvBits: 8 }))).toBe('MLX 8-bit');
    expect(kvCacheSetting(makeStatus({ backend: 'mlx', mlxKvQuant: 'tq-3' }))).toBe('MLX tq-3');
    expect(kvCacheSetting(null)).toBeNull();
    expect(kvCacheKey('F16')).toBeNull();
    expect(kvCacheKey(null)).toBeNull();
    expect(kvCacheKey('q4_0')).toBe('q4_0');
    expect(loadDeviations(makeStatus({ cacheTypeKv: 'q4_0' }))).toEqual([]);
  });

  it('says under a race which machine loaded differently', () => {
    expect(
      raceStandardNote(
        [],
        [
          { name: 'RTX', deviations: [] },
          { name: 'AMD', deviations: [] },
        ],
      ),
    ).toEqual({ standard: true, text: expect.stringContaining('Standard test (v2)') });
    // A standard race at a quantized KV cache says which, since it compares only at the same one.
    expect(
      raceStandardNote(
        [],
        [
          { name: 'RTX', deviations: [], kvCache: 'q4_0' },
          { name: 'AMD', deviations: [], kvCache: null },
        ],
      ).text,
    ).toMatch(
      /^Standard test \(v2\).* KV cache: q4_0 on RTX, so it compares with standard runs at the same KV cache\.$/,
    );
    const note = raceStandardNote(
      ['warm prefill'],
      [
        { name: 'RTX', deviations: [] },
        { name: 'AMD', deviations: ['speculative decoding on (mtp)', 'KV cache q4_0'] },
      ],
    );
    expect(note).toEqual({
      standard: false,
      text: 'Not a standard test: warm prefill; AMD loaded with speculative decoding on (mtp), KV cache q4_0.',
    });
  });
});

function provenance(machineId: string, over: Partial<MachineProvenance> = {}): MachineProvenance {
  return {
    machineId,
    probedAt: null,
    versions: { unsloth: null, studio: '0.1.815-beta', llamaCpp: 'b9601' },
    platform: { os: 'Linux', backend: 'cuda', memoryTotalGb: 32 },
    gpus: [{ name: 'NVIDIA GeForce RTX 3060', memoryGb: 12 }],
    statusBefore: makeStatus(),
    statusAfter: null,
    request: { model: 'unsloth/Qwen3.8-27B-GGUF', enable_thinking: false },
    sttBefore: null,
    sttAfter: null,
    imageBefore: null,
    imageAfter: null,
    restore: null,
    ...over,
  };
}

describe('a Results row', () => {
  it('judges each machine by its own load', () => {
    const rounds = [1, 2, 3].map(() => [
      makeRun('rtx', { decodeTokPerSec: 57 }),
      makeRun('amd', { decodeTokPerSec: 18 }),
    ]);
    const session = makeSession(['rtx', 'amd'], rounds);
    session.config = { ...(session.config as TextConfig), ...request };
    session.plan = { ...DEFAULT_PLAN };
    session.provenance = [
      provenance('rtx'),
      provenance('amd', { statusBefore: makeStatus({ speculativeType: 'mtp' }) }),
    ];
    const [rtx, amd] = deviceRuns(session);
    expect(rtx?.standardDiff).toEqual([]);
    expect(amd?.standardDiff).toEqual(['speculative decoding on (mtp)']);
    // A quantized KV cache leaves a run standard, and the Results column names it.
    const first = session.provenance[0];
    if (first) first.statusBefore = makeStatus({ cacheTypeKv: 'q4_0' });
    const quantized = deviceRuns(session)[0];
    expect(quantized?.standardDiff).toEqual([]);
    const column = runColumns('text').find((c) => c.id === 'standard');
    expect(quantized && column?.text(quantized)).toBe('Yes, at KV cache q4_0');
  });
});

describe('the history of standard runs', () => {
  const standard = makeDeviceRun({ standardDiff: [] });
  const speculative = makeDeviceRun({
    sessionId: '22222222-2222-4222-8222-222222222222',
    key: '22222222-2222-4222-8222-222222222222/rtx',
    standardDiff: ['speculative decoding on (mtp)'],
  });

  it('keeps out runs that were not standard when it starts from one that was', () => {
    expect(DEFAULT_HISTORY_FILTER.standardOnly).toBe(true);
    expect(inHistoryOf(standard, speculative, DEFAULT_HISTORY_FILTER)).toBe(false);
    expect(
      inHistoryOf(standard, speculative, { ...DEFAULT_HISTORY_FILTER, standardOnly: false }),
    ).toBe(true);
  });

  it('changes nothing when it starts from a run that was not standard', () => {
    expect(inHistoryOf(speculative, standard, DEFAULT_HISTORY_FILTER)).toBe(true);
  });

  it('keeps to the same KV cache unless told otherwise, f16 being the default', () => {
    const q4 = makeDeviceRun({ standardDiff: [], kvCache: 'q4_0' });
    const f16 = makeDeviceRun({ standardDiff: [], kvCache: 'f16' });
    expect(DEFAULT_HISTORY_FILTER.sameKvCache).toBe(true);
    expect(inHistoryOf(q4, standard, DEFAULT_HISTORY_FILTER)).toBe(false);
    expect(inHistoryOf(f16, standard, DEFAULT_HISTORY_FILTER)).toBe(true);
    expect(inHistoryOf(q4, standard, { ...DEFAULT_HISTORY_FILTER, sameKvCache: false })).toBe(true);
  });
});

const speed = STANDARD_SUITES.find((s) => s.id === 'speed');

function settingsOf(over: Partial<SuiteSettings> = {}): SuiteSettings {
  const { machineIds: _ids, ...rest } = suiteRequestSchema.parse({
    machineIds: ['a'],
    presets: [...(speed?.presets ?? [])],
    thinking: [...(speed?.thinking ?? [])],
    standardMaxTokens: true,
  });
  return { ...rest, ...over };
}

function result(
  machineId: string,
  decode: number | null,
  standardDiff: string[] | null = [],
  source: 'server' | 'measured' = 'server',
): SuiteMachineResult {
  return {
    machineId,
    name: machineId,
    color: '#fff',
    state: decode === null ? 'failed' : 'done',
    rounds: 3,
    roundsDone: decode === null ? 0 : 3,
    error: null,
    headlines: {
      decode: { key: source === 'server' ? 'decodeServer' : 'decode', value: decode, source },
      ttft: { key: 'ttft', value: decode === null ? null : 200, source: 'measured' },
    },
    standardDiff,
  };
}

function suiteOf(
  races: SuiteMachineResult[][],
  settings = settingsOf(),
  machines = [{ id: 'a', name: 'RTX', color: '#fff' }],
): Suite {
  return {
    schemaVersion: 1,
    id: '44444444-4444-4444-8444-444444444444',
    createdAt: '2026-12-20T10:00:00.000Z',
    finishedAt: '2026-12-20T10:30:00.000Z',
    state: 'done',
    error: null,
    machines,
    settings,
    races: races.map((results, index) => ({
      index,
      combo: { preset: 'fixed-length', thinking: false, reasoningEffort: null, maxTokens: 512 },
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

const decodeCell = (suite: Suite, machine = 0) => {
  const score = suiteScore(suite);
  const at = score?.metrics.findIndex((m) => m.key === 'decode') ?? -1;
  return score?.rows[machine]?.cells[at];
};

describe('the standard suites', () => {
  it('are known by their settings', () => {
    expect(standardSuiteOf(settingsOf())?.id).toBe('speed');
    // The prompts in another order are the same suite.
    expect(
      standardSuiteOf(settingsOf({ presets: [...(speed?.presets ?? [])].reverse() }))?.id,
    ).toBe('speed');
    expect(standardSuiteOf(settingsOf({ presets: ['fixed-length'] }))).toBeNull();
    expect(standardSuiteOf(settingsOf({ standardMaxTokens: false, maxTokens: [512] }))).toBeNull();
    expect(standardSuiteOf(settingsOf({ prefill: 'warm' }))).toBeNull();
    expect(standardSuiteOf(settingsOf({ mode: 'throughput' }))).toBeNull();
    expect(standardSuiteOf(settingsOf({ plan: { ...DEFAULT_PLAN, rounds: 2 } }))).toBeNull();
    expect(standardSuiteOf(settingsOf({ plan: { ...DEFAULT_PLAN, warmup: false } }))).toBeNull();
    expect(
      standardSuiteOf(settingsOf({ plan: { ...DEFAULT_PLAN, statistic: 'mean' } })),
    ).toBeNull();
    expect(summarizeSuite(suiteOf([])).standard).toBe('Speed');
  });
});

describe('the suite score', () => {
  it('is the geometric mean of the machine’s own numbers, in their unit', () => {
    const suite = suiteOf([[result('a', 100)], [result('a', 25)]]);
    expect(decodeCell(suite)?.value).toBeCloseTo(50, 6);
    expect(decodeCell(suite)?.races).toBe(2);
    expect(decodeCell(suite)?.basis).toBe('server');
    const score = suiteScore(suite);
    expect(score?.standard?.id).toBe('speed');
    expect(score?.rows[0]?.comparable).toBe(true);
    expect(score?.rows[0]?.why).toEqual([]);
  });

  it('does not move when another machine joins', () => {
    const machines = [
      { id: 'a', name: 'RTX', color: '#fff' },
      { id: 'b', name: 'AMD', color: '#000' },
    ];
    const alone = suiteOf([[result('a', 100)], [result('a', 25)]]);
    const together = suiteOf(
      [
        [result('a', 100), result('b', 10)],
        [result('a', 25), result('b', 5)],
      ],
      settingsOf(),
      machines,
    );
    expect(decodeCell(together, 0)?.value).toBeCloseTo(decodeCell(alone, 0)?.value ?? 0, 9);
  });

  it('says why a score does not compare', () => {
    const own = suiteOf([[result('a', 100)]], settingsOf({ presets: ['short'] }));
    expect(suiteScore(own)?.rows[0]?.why).toContain('not one of the standard suites');

    const failed = suiteOf([[result('a', 100)], [result('a', null)]]);
    expect(suiteScore(failed)?.rows[0]?.why).toContain('1 of 2 races finished');
    expect(decodeCell(failed)?.races).toBe(1);

    const loaded = suiteOf([
      [result('a', 100, ['speculative decoding on (mtp)'])],
      [result('a', 50, [])],
    ]);
    expect(suiteScore(loaded)?.rows[0]?.comparable).toBe(false);
    expect(suiteScore(loaded)?.rows[0]?.why.join()).toContain(
      '1 race was not a standard test (speculative decoding on (mtp))',
    );

    // Suites from before 2.6 have no verdict at all.
    const absent = (r: SuiteMachineResult): SuiteMachineResult => {
      const { standardDiff: _diff, ...rest } = r;
      return rest;
    };
    const old = suiteOf([[absent(result('a', 100))], [absent(result('a', 50))]]);
    expect(suiteScore(old)?.rows[0]?.why.join()).toContain('before Model Duel 2.6');

    const mixed = suiteOf([[result('a', 100)], [result('a', 50, [], 'measured')]]);
    expect(decodeCell(mixed)?.basis).toBe('mixed');

    // The KV cache is the score's own setting: one for the whole suite, named on the row.
    const q4 = { ...result('a', 100), kvCache: 'q4_0' };
    expect(suiteScore(suiteOf([[q4], [{ ...q4 }]]))?.rows[0]).toMatchObject({
      comparable: true,
      kvCache: 'q4_0',
    });
    const changed = suiteScore(suiteOf([[q4], [{ ...result('a', 50), kvCache: 'f16' }]]));
    expect(changed?.rows[0]?.why).toContain('the KV cache changed between races');
  });

  it('exports as CSV', () => {
    const score = suiteScore(suiteOf([[result('a', 100)], [result('a', 25)]]));
    if (!score) throw new Error('no score');
    const lines = suiteScoreCsv(score).trimEnd().split('\n');
    expect(lines[0]).toContain('Decode speed (tok/s, geometric mean)');
    expect(lines[1]).toMatch(/^RTX,/);
    expect(lines[1]).toContain(',50,');
    expect(lines[1]).toContain(',default,2,Speed,2,yes,');
  });
});

const sample = (gpuUtilPct: number | null): TelemetrySample => ({
  at: 0,
  gpuUtilPct,
  gpuPowerW: null,
  gpuTempC: null,
  vramUsedGb: null,
  vramTotalGb: null,
  cpuPct: null,
  ramUsedGb: null,
  ramTotalGb: null,
});

describe('a machine busy before its request', () => {
  it('is flagged when most of the pause read a busy GPU', () => {
    const flags = busyFlags([
      { machineId: 'rtx', name: 'RTX', samples: [80, 90, 3, 85].map(sample) },
      { machineId: 'amd', name: 'AMD', samples: [96, 2, 3, 1].map(sample) },
    ]);
    expect(flags).toEqual([
      {
        machineId: 'rtx',
        kind: 'busy',
        text: "RTX's GPU was 83% busy in the pause before its request, so something else was using it.",
      },
    ]);
  });

  it('needs enough readings to say', () => {
    expect(busyFlags([{ machineId: 'rtx', name: 'RTX', samples: [90, 90].map(sample) }])).toEqual(
      [],
    );
    expect(
      busyFlags([
        { machineId: 'rtx', name: 'RTX', samples: [null, null, null, BUSY_GPU_PCT].map(sample) },
      ]),
    ).toEqual([]);
  });
});
