import { rm } from 'node:fs/promises';
import { startMockServer, type RunningMock } from '@duel/test-servers';
import {
  buildResult,
  packSummary,
  sessionStats,
  type MachineView,
  type SessionView,
} from '@duel/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testApp } from './helpers';

const LINUX_KEY = 'sk-unsloth-pack-linux-000000000000000001';
const MAC_KEY = 'sk-unsloth-pack-mac-00000000000000000002';
let linux: RunningMock;
let mac: RunningMock;
let ctx: Awaited<ReturnType<typeof testApp>>;
let linuxId: string;
let macId: string;

const FAST = { startupMs: 10, tokenMs: 1, jitterMs: 0, reasoningTokens: 4, answerTokens: 8 };

async function addMachine(name: string, mock: RunningMock, apiKey: string): Promise<string> {
  const created = await ctx.app.inject({
    method: 'POST',
    url: '/api/machines',
    payload: { name, baseUrl: mock.url, apiKey },
  });
  return created.json<MachineView>().id;
}

async function finished(id: string): Promise<SessionView> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const view = (
      await ctx.app.inject({ method: 'GET', url: `/api/sessions/${id}` })
    ).json<SessionView>();
    if (view.finishedAt) return view;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('the race did not finish');
}

beforeAll(async () => {
  linux = await startMockServer({ profile: 'linux-cuda', apiKey: LINUX_KEY });
  mac = await startMockServer({ profile: 'mac-mlx', apiKey: MAC_KEY });
});
afterAll(async () => {
  await linux.close();
  await mac.close();
});
beforeEach(async () => {
  for (const mock of [linux, mac]) {
    await fetch(`${mock.url}/__mock/reset`, { method: 'POST' });
    await fetch(`${mock.url}/__mock/config`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ latencyMs: 0, stream: FAST }),
    });
  }
  ctx = await testApp({ runTimings: { idleTimeoutMs: 5000 } });
  linuxId = await addMachine('Linux', linux, LINUX_KEY);
  macId = await addMachine('Mac', mac, MAC_KEY);
});
afterEach(async () => {
  await ctx.app.close();
  await rm(ctx.dataDir, { recursive: true, force: true });
});

describe('a HumanEval race', () => {
  it('asks one problem a round, grades every answer, and names the winner by the paired test', async () => {
    const started = await ctx.app.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        workload: 'text',
        machineIds: [linuxId, macId],
        config: {
          preset: 'humaneval-quick',
          maxTokens: 2048,
          thinking: false,
          reasoningEffort: null,
        },
        // Rounds are the pack's own, whatever the plan asks.
        plan: { rounds: 3, warmup: false, settleMs: 0, sequencing: 'concurrent' },
      },
    });
    expect(started.statusCode, started.body).toBe(201);
    const view = await finished(started.json<SessionView>().id);
    expect(view.state).toBe('done');
    expect(view.plan.rounds).toBe(41);
    expect(view.rounds).toHaveLength(41);
    // Each round asked its own problem: every fourth from HumanEval/0.
    expect(view.rounds[1]?.runs[0]?.prompt).toContain('def mean_absolute_deviation');
    expect(view.rounds.map((round) => round.runs[0]?.grade?.item)).toEqual(
      Array.from({ length: 41 }, (_, i) => `HumanEval/${i * 4}`),
    );

    // The Mac stand-in writes the reference solutions, the Linux one a function that answers None.
    const summary = packSummary(view);
    const [linuxRow, macRow] = summary?.machines ?? [];
    expect(macRow).toMatchObject({ graded: 41, passed: 41, passRate: 100 });
    expect(linuxRow).toMatchObject({ graded: 41, passed: 0, passRate: 0 });
    expect(linuxRow?.counts.fail).toBe(41);
    expect(summary?.pair).toMatchObject({ onlyA: 41, onlyB: 0 });
    expect(summary?.pair?.p).toBeLessThan(0.001);
    const pass = sessionStats(view).find((row) => row.key === 'pass');
    expect(pass?.summaries.map((s) => s.mean)).toEqual([0, 100]);
    expect(pass?.verdict).toMatchObject({ kind: 'win', leader: 1, reason: 'test' });

    // The result file carries each run's grade and the paired verdict.
    const result = buildResult(view as never, { version: 'test', build: null });
    expect(result.rounds[0]?.runs[1]?.grade).toMatchObject({ item: 'HumanEval/0', passed: true });
    const passStats = result.summary.stats.find((row) => row.key === 'pass');
    expect(passStats?.verdict.reason).toBe('test');

    // The Results tab: a pass rate per machine, as an average.
    const runs = (await ctx.app.inject({ method: 'GET', url: '/api/runs' })).json<{
      runs: Array<{ machine: string; metrics: Record<string, unknown> }>;
    }>();
    const byMachine = Object.fromEntries(runs.runs.map((r) => [r.machine, r.metrics.pass]));
    expect(byMachine).toEqual({ Linux: 0, Mac: 100 });
  }, 150_000);

  it('is refused in throughput mode', async () => {
    const refused = await ctx.app.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        workload: 'text',
        machineIds: [linuxId],
        config: {
          preset: 'humaneval-quick',
          maxTokens: 2048,
          thinking: false,
          reasoningEffort: null,
          mode: 'throughput',
          concurrency: 2,
        },
      },
    });
    expect(refused.statusCode).toBe(400);
    expect(refused.body).toContain('latency mode');
  });

  it('keeps the code check score of an island answer with the run', async () => {
    const started = await ctx.app.inject({
      method: 'POST',
      url: '/api/sessions',
      payload: {
        workload: 'text',
        machineIds: [macId],
        config: {
          preset: 'island-day-night',
          maxTokens: 16000,
          thinking: false,
          reasoningEffort: null,
        },
        plan: { rounds: 1, warmup: false, settleMs: 0, sequencing: 'concurrent' },
      },
    });
    const view = await finished(started.json<SessionView>().id);
    const check = view.rounds[0]?.runs[0]?.codeCheck;
    expect(check?.score).toBeGreaterThan(0);
    expect(check?.briefTotal).toBeGreaterThan(0);
    const code = sessionStats(view).find((row) => row.key === 'codeScore');
    expect(code?.summaries[0]?.median).toBe(check?.score);
  }, 30_000);
});
