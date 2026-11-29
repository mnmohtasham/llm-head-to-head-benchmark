import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { startMockServer, type RunningMock } from '@duel/test-servers';
import type { MachineView, RunPlan, SessionView, StoredSession } from '@duel/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ResultStore } from '../src/results';
import { writeFileAtomic } from '../src/store';
import { tempDir, testApp } from './helpers';

/** What the review of phase 25 found, each kept from coming back. */
const KEY = 'sk-unsloth-sweep-linux-0000000000000001';
let linux: RunningMock;
let ctx: Awaited<ReturnType<typeof testApp>>;
let machineId: string;

const ONE_ROUND: RunPlan = { rounds: 1, warmup: false, settleMs: 0, sequencing: 'concurrent' };

async function control(body: unknown) {
  await fetch(`${linux.url}/__mock/config`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const startRace = () =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/sessions',
    payload: {
      workload: 'text',
      machineIds: [machineId],
      config: { prompt: 'Hi', maxTokens: 64, thinking: false, reasoningEffort: null },
      plan: ONE_ROUND,
    },
  });

async function finished(id: string): Promise<SessionView> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const view = (
      await ctx.app.inject({ method: 'GET', url: `/api/sessions/${id}` })
    ).json<SessionView>();
    if (view.finishedAt !== null) return view;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('the race did not end in time');
}

beforeAll(async () => {
  linux = await startMockServer({ profile: 'linux-cuda', apiKey: KEY });
});
afterAll(async () => {
  await linux.close();
});
beforeEach(async () => {
  await fetch(`${linux.url}/__mock/reset`, { method: 'POST' });
  await control({ latencyMs: 0, stream: { startupMs: 20, tokenMs: 2, answerTokens: 8 } });
  ctx = await testApp({ runTimings: { idleTimeoutMs: 5000 } });
  const created = await ctx.app.inject({
    method: 'POST',
    url: '/api/machines',
    payload: { name: 'Linux', baseUrl: linux.url, apiKey: KEY },
  });
  machineId = created.json<MachineView>().id;
});
afterEach(async () => {
  await ctx.app.close();
  await rm(ctx.dataDir, { recursive: true, force: true });
});

describe('a file written through a temporary one', () => {
  it('leaves no temporary file behind when the write fails', async () => {
    const dir = await tempDir();
    try {
      // The target is a folder, so the rename fails after the temporary file was written.
      const target = path.join(dir, 'taken');
      await mkdir(path.join(target, 'inside'), { recursive: true });
      await expect(writeFileAtomic(target, 'text')).rejects.toThrow();
      expect(await readdir(dir)).toEqual(['taken']);
      await writeFileAtomic(path.join(dir, 'fine.json'), '{}');
      expect((await readdir(dir)).sort()).toEqual(['fine.json', 'taken']);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('result files for earlier races', () => {
  it('are still written after a race that cannot be read', async () => {
    const dir = await tempDir();
    try {
      const store = new ResultStore(dir, { version: 'test', build: null });
      const response = await startRace();
      const session = await finished(response.json<SessionView>().id);
      const stored = JSON.parse(
        await readFile(path.join(ctx.dataDir, 'sessions', `${session.id}.json`), 'utf8'),
      ) as StoredSession;
      const failed: string[] = [];
      const written = await store.backfill(
        [
          {
            id: 'broken',
            createdAt: '2026-01-01T00:00:00.000Z',
            finishedAt: '2026-01-01T00:01:00.000Z',
          },
          { id: stored.id, createdAt: stored.createdAt, finishedAt: stored.finishedAt },
        ],
        async (id) => {
          if (id === 'broken') throw new Error('unreadable');
          return stored;
        },
        () => false,
        (id) => failed.push(id),
      );
      expect(written).toBe(1);
      expect(failed).toEqual(['broken']);
      expect(await readdir(path.join(dir, 'results'))).toHaveLength(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('a machine in use', () => {
  it('cannot be deleted while a race runs on it, and can afterwards', async () => {
    await control({ stream: { tokenMs: 40, answerTokens: 200 } });
    const race = (await startRace()).json<SessionView>();
    const refused = await ctx.app.inject({ method: 'DELETE', url: `/api/machines/${machineId}` });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'busy' });
    // Its name can still change: only the machine going away would cost the race its telemetry.
    const renamed = await ctx.app.inject({
      method: 'PUT',
      url: `/api/machines/${machineId}`,
      payload: { name: 'Linux box', baseUrl: linux.url, apiKey: '' },
    });
    expect(renamed.statusCode, renamed.body).toBe(200);
    await ctx.app.inject({ method: 'POST', url: `/api/sessions/${race.id}/cancel` });
    await finished(race.id);
    const deleted = await ctx.app.inject({ method: 'DELETE', url: `/api/machines/${machineId}` });
    expect(deleted.statusCode).toBe(204);
    const missing = await ctx.app.inject({ method: 'DELETE', url: `/api/machines/${machineId}` });
    expect(missing.statusCode).toBe(404);
  });
});

describe('a deleted race', () => {
  it('stays deleted when a vote was still being saved', async () => {
    const session = await finished((await startRace()).json<SessionView>().id);
    // Asked for in the same tick: the delete must wait for the change of statistic before it.
    const [changed, removed] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url: `/api/sessions/${session.id}/statistic`,
        payload: { statistic: 'mean' },
      }),
      ctx.app.inject({ method: 'DELETE', url: `/api/sessions/${session.id}` }),
    ]);
    expect(changed.statusCode, changed.body).toBeLessThan(500);
    expect(removed.statusCode).toBe(204);
    const gone = await ctx.app.inject({ method: 'GET', url: `/api/sessions/${session.id}` });
    expect(gone.statusCode).toBe(404);
    const listed = (await ctx.app.inject({ method: 'GET', url: '/api/sessions' })).json<{
      sessions: Array<{ id: string }>;
    }>();
    expect(listed.sessions.map((s) => s.id)).not.toContain(session.id);
    expect(await readdir(path.join(ctx.dataDir, 'sessions'))).toEqual([]);
  });
});

describe('the telemetry stream', () => {
  it('answers a repeated machines key as it does a list, not with an error', async () => {
    const address = await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const controller = new AbortController();
    const response = await fetch(
      `${address}/api/telemetry/stream?machines=${machineId}&machines=nobody`,
      { signal: controller.signal },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    controller.abort();
  });
});
