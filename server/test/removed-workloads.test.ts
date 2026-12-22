import { generateKeyPairSync } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { DeviceRun, SessionSummary } from '@duel/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { ShareSettingsView } from '../src/share';
import { tempDir, testApp } from './helpers';

const IMAGE_ID = '0f0f0f0f-0000-4000-8000-00000000000a';
const SPEECH_ID = '0f0f0f0f-0000-4000-8000-00000000000b';
const RUN_ID = '0f0f0f0f-0000-4000-8000-00000000000c';
const MACHINE_ID = '0f0f0f0f-0000-4000-8000-00000000000d';

/** A session as version 2.7 saved it, with the state it was in. */
const session = (id: string, workload: string, state: string) => ({
  schemaVersion: 9,
  id,
  createdAt: '2026-10-01T10:00:00.000Z',
  finishedAt: state === 'running' ? null : '2026-10-01T10:05:00.000Z',
  state,
  error: null,
  workload,
  config: { prompt: 'A lighthouse' },
  plan: { rounds: 1, warmup: false, settleMs: 0, sequencing: 'concurrent', statistic: 'median' },
  progress: { phase: state === 'running' ? 'running' : 'finished', round: null },
  machines: [{ id: MACHINE_ID, name: 'Linux', color: '#fff', baseUrl: 'http://10.0.0.1:8888' }],
  warmup: null,
  rounds: [],
  provenance: [],
  votes: [],
});

let dataDir: string;
afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

describe('races of a workload that was removed', () => {
  it('are skipped with one log line, and every file of theirs stays as it was', async () => {
    dataDir = await tempDir();
    const sent = { at: '2026-10-01T11:00:00.000Z', host: 'example.com', sha256: 'a', id: 'b' };
    const files: Record<string, string | Buffer> = {
      [`sessions/${IMAGE_ID}.json`]: JSON.stringify(session(IMAGE_ID, 'image', 'done')),
      // One a crash left running: marking it interrupted would rewrite it.
      [`sessions/${SPEECH_ID}.json`]: JSON.stringify(session(SPEECH_ID, 'transcribe', 'running')),
      [`results/${IMAGE_ID}.json`]: JSON.stringify({ id: IMAGE_ID, workload: 'image' }),
      [`images/${IMAGE_ID}/${RUN_ID}.png`]: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      [`audio/${'a'.repeat(64)}`]: Buffer.from('RIFF'),
    };
    const pair = generateKeyPairSync('ed25519');
    const share = JSON.stringify({
      schemaVersion: 1,
      endpoint: null,
      token: null,
      privateKey: pair.privateKey.export({ format: 'pem', type: 'pkcs8' }),
      publicKey: pair.publicKey.export({ format: 'jwk' }).x,
      sent: { [`${IMAGE_ID}/${MACHINE_ID}`]: sent },
    });
    for (const [name, content] of Object.entries({ ...files, 'share.json': share })) {
      await mkdir(path.dirname(path.join(dataDir, name)), { recursive: true });
      await writeFile(path.join(dataDir, name), content);
    }

    const { app, logs } = await testApp({ dataDir });
    try {
      const get = async <T>(url: string) => {
        const answer = await app.inject({ url });
        expect(answer.statusCode, url).toBe(200);
        return answer.json<T>();
      };
      expect((await get<{ sessions: SessionSummary[] }>('/api/sessions')).sessions).toEqual([]);
      expect((await get<{ runs: DeviceRun[] }>('/api/runs')).runs).toEqual([]);
      expect((await app.inject({ url: `/api/sessions/${IMAGE_ID}` })).statusCode).toBe(404);
      // What was sent of an image race is still known.
      const settings = await get<ShareSettingsView>('/api/share/settings');
      expect(settings.sent[`${IMAGE_ID}/${MACHINE_ID}`]).toMatchObject(sent);
    } finally {
      await app.close();
    }

    const lines = logs.text().split('\n');
    const skipped = lines.filter((line) => line.includes('workloads that were removed'));
    expect(skipped).toHaveLength(1);
    expect(JSON.parse(skipped[0] ?? '')).toMatchObject({ races: 2 });
    for (const [name, content] of Object.entries(files)) {
      expect(await readFile(path.join(dataDir, name)), name).toEqual(Buffer.from(content));
    }
  });
});
