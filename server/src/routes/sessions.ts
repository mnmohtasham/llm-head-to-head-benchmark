import {
  comparisonTable,
  extractHtml,
  previewDocument,
  roundTable,
  tallyVotes,
  toCsv,
  toMarkdown,
  preflightRequestSchema,
  sessionRequestSchema,
  STATISTICS,
  type SessionStreamMessage,
} from '@duel/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { PREVIEW_HEADERS, STREAM_HEADERS } from '../headers';
import { STREAM_BACKLOG_BYTES } from '../limits';
import { sseData, type LiveStreams } from '../live';
import { fileJson, resultFileName, type ResultStore } from '../results';
import type { RaceStarter } from '../races';
import { presetViews } from '../presets';
import type { SessionManager } from '../sessions';
import type { MachineStore, StoredMachine } from '../store';
import { fail, type IdParams } from './reply';

const voteSchema = z.object({
  round: z.number().int().min(0),
  left: z.string().min(1),
  right: z.string().min(1),
  choice: z.enum(['left', 'right', 'tie']),
  pages: z.boolean().optional(),
});

const share = z.number().min(0).max(1).nullable();
const pageMeasureSchema = z.object({
  errors: z.number().int().min(0),
  warnings: z.number().int().min(0),
  messages: z.array(z.string().max(240)).max(5),
  colours: z.number().int().min(0).nullable(),
  moved: share,
  control: z.enum(['buttons', 'slider']).nullable(),
  day: share,
  night: share,
  changed: share,
  fps: z.number().int().min(0),
});

/** A file name like `model-duel-2026-09-25-1a2b3c4d.md`. */
function fileName(session: { id: string; createdAt: string }, extension: string): string {
  return `model-duel-${session.createdAt.slice(0, 10)}-${session.id.slice(0, 8)}.${extension}`;
}

const HEARTBEAT_MS = 15_000;
const NO_SESSION = 'There is no race with that id.';

export function registerSessionRoutes(
  app: FastifyInstance,
  deps: {
    store: MachineStore;
    sessions: SessionManager;
    races: RaceStarter;
    streams: LiveStreams;
    results: ResultStore;
  },
): void {
  const { store, sessions, races, streams, results } = deps;

  app.get('/api/presets', async () => ({ presets: presetViews() }));

  /** The fairness checks for a race that has not started, for the form to show as it changes. */
  app.post('/api/preflight', async (request, reply) => {
    const parsed = preflightRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return fail(reply, 400, 'validation', parsed.error.issues[0]?.message ?? 'Not valid.');
    }
    const machines = parsed.data.machineIds.map((id) => store.get(id));
    if (machines.some((machine) => !machine)) {
      return fail(reply, 404, 'not_found', 'There is no machine with that id.');
    }
    return races.preflight(machines as StoredMachine[], parsed.data);
  });

  /** One race at a time, never while a suite runs; pre-flight first (see RaceStarter). */
  app.post('/api/sessions', async (request, reply) => {
    const parsed = sessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return fail(
        reply,
        400,
        'validation',
        parsed.error.issues[0]?.message ?? 'The race request is not valid.',
      );
    }
    const started = await races.start(parsed.data);
    if (!started.ok) {
      return fail(reply, started.status, started.error, started.message, started.issues);
    }
    request.log.info(
      { sessionId: started.session.id, machines: parsed.data.machineIds },
      'race started',
    );
    return reply.code(201).send(started.session);
  });

  app.get('/api/sessions', async () => ({ sessions: sessions.list() }));

  /** Blind votes added up per pair of models, across every saved race. */
  app.get('/api/votes/tally', async () => ({
    tally: tallyVotes(sessions.list().flatMap((summary) => summary.votes)),
  }));

  app.post<IdParams>('/api/sessions/:id/vote', async (request, reply) => {
    const parsed = voteSchema.safeParse(request.body);
    if (!parsed.success) return fail(reply, 400, 'validation', 'The vote is not valid.');
    const result = await sessions.vote(request.params.id, {
      ...parsed.data,
      at: new Date().toISOString(),
    });
    if (typeof result === 'string') {
      const status = result.startsWith('There is no race') ? 404 : 400;
      return fail(reply, status, status === 404 ? 'not_found' : 'bad_vote', result);
    }
    return result;
  });

  /** What a browser measured when it ran the page of one run; the score is worked out here. */
  app.post<{ Params: { id: string; runId: string } }>(
    '/api/sessions/:id/page-check/:runId',
    async (request, reply) => {
      const parsed = pageMeasureSchema.safeParse(request.body);
      if (!parsed.success) return fail(reply, 400, 'validation', 'The page check is not valid.');
      const { id, runId } = request.params;
      const result = await sessions.setPageCheck(id, runId, parsed.data);
      if (typeof result === 'string') {
        const status = result.startsWith('There is no') ? 404 : 409;
        return fail(reply, status, status === 404 ? 'not_found' : 'bad_check', result);
      }
      return result;
    },
  );

  /** Sums a finished race up by its medians or its averages; its result file follows. */
  app.post<IdParams>('/api/sessions/:id/statistic', async (request, reply) => {
    const parsed = z.object({ statistic: z.enum(STATISTICS) }).safeParse(request.body);
    if (!parsed.success) {
      return fail(reply, 400, 'validation', 'Pick median or mean.');
    }
    const result = await sessions.setStatistic(request.params.id, parsed.data.statistic);
    if (typeof result === 'string') {
      const status = result.startsWith('There is no race') ? 404 : 409;
      return fail(reply, status, status === 404 ? 'not_found' : 'running', result);
    }
    return result;
  });

  /** The full session, raw events included; API keys never enter a session. */
  app.get<IdParams>('/api/sessions/:id/export.json', async (request, reply) => {
    const stored = await sessions.getStored(request.params.id);
    if (!stored) return fail(reply, 404, 'not_found', NO_SESSION);
    return reply
      .header('content-type', 'application/json; charset=utf-8')
      .header('content-disposition', `attachment; filename="${fileName(stored, 'json')}"`)
      .send(fileJson(stored));
  });

  /** The public result file: every measurement in a stable, shareable shape, with a checksum. */
  app.get<IdParams>('/api/sessions/:id/result.json', async (request, reply) => {
    const stored = await sessions.getStored(request.params.id);
    if (!stored) return fail(reply, 404, 'not_found', NO_SESSION);
    return reply
      .header('content-type', 'application/json; charset=utf-8')
      .header('content-disposition', `attachment; filename="${resultFileName(stored)}"`)
      .send(fileJson(results.build(stored)));
  });

  /** The comparison and round tables as the page shows them, one after the other. */
  app.get<IdParams>('/api/sessions/:id/export.csv', async (request, reply) => {
    const view = await sessions.get(request.params.id);
    if (!view) return fail(reply, 404, 'not_found', NO_SESSION);
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="${fileName(view, 'csv')}"`)
      .send(toCsv([comparisonTable(view), roundTable(view)]));
  });

  /** A summary that reads on its own. */
  app.get<IdParams>('/api/sessions/:id/export.md', async (request, reply) => {
    const view = await sessions.get(request.params.id);
    if (!view) return fail(reply, 404, 'not_found', NO_SESSION);
    return reply
      .header('content-type', 'text/markdown; charset=utf-8')
      .header('content-disposition', `attachment; filename="${fileName(view, 'md')}"`)
      .send(toMarkdown(view));
  });

  /**
   * The HTML page one run wrote, to run in a sandboxed frame beside the others: the page as the
   * model gave it, with a small script first that reports errors and frames to the Text tab. With
   * `?check`, the script also checks the page; with `?download`, the page alone, as a file.
   */
  app.get<{
    Params: { id: string; runId: string };
    Querystring: { download?: string; check?: string };
  }>('/api/sessions/:id/preview/:runId', async (request, reply) => {
    const view = await sessions.get(request.params.id);
    if (!view) return fail(reply, 404, 'not_found', NO_SESSION);
    const run = [...(view.warmup ? [view.warmup] : []), ...view.rounds]
      .flatMap((round) => round.runs)
      .find((candidate) => candidate.id === request.params.runId);
    const page = run ? extractHtml(run.answer) : null;
    if (!run || !page) {
      return fail(reply, 404, 'not_found', 'That run has no HTML page in its answer.');
    }
    reply.headers(PREVIEW_HEADERS);
    if (request.query.download !== undefined) {
      const name = `${run.machineName.replace(/[^\w.-]+/g, '-') || 'page'}-${run.id.slice(0, 8)}.html`;
      return reply.header('content-disposition', `attachment; filename="${name}"`).send(page.html);
    }
    return reply.send(previewDocument(page.html, request.query.check !== undefined));
  });

  app.get<IdParams>('/api/sessions/:id', async (request, reply) => {
    const view = await sessions.get(request.params.id);
    return view ?? fail(reply, 404, 'not_found', NO_SESSION);
  });

  app.post<IdParams>('/api/sessions/:id/cancel', async (request, reply) => {
    const view = await sessions.cancel(request.params.id);
    return view ?? fail(reply, 404, 'not_found', NO_SESSION);
  });

  app.delete<IdParams>('/api/sessions/:id', async (request, reply) => {
    const result = await sessions.remove(request.params.id);
    if (result === 'running') {
      return fail(reply, 409, 'running', 'This race is still running. Cancel it first.');
    }
    if (result === 'missing') return fail(reply, 404, 'not_found', NO_SESSION);
    return reply.code(204).send();
  });

  /** Server-sent events: a snapshot first, so a reloaded page picks up a running race. */
  app.get<IdParams>('/api/sessions/:id/stream', async (request, reply) => {
    const { id } = request.params;
    // A finished race is read once for its replay; a running one only through join below.
    const finished = sessions.isRunning(id) ? null : await sessions.get(id);
    if (!finished && !sessions.isRunning(id)) return fail(reply, 404, 'not_found', NO_SESSION);
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, STREAM_HEADERS);
    // Serialized once per message, however many tabs watch the race.
    const send = (message: SessionStreamMessage) => {
      // A reader that stopped reading: close, and the page starts again from a snapshot.
      if (raw.writableLength > STREAM_BACKLOG_BYTES) return close();
      raw.write(sseData(message));
    };
    let heartbeat: NodeJS.Timeout | null = null;
    let leave: (() => void) | null = null;
    let forget: (() => void) | null = null;
    function close() {
      if (heartbeat) clearInterval(heartbeat);
      leave?.();
      forget?.();
      if (!raw.writableEnded) raw.end();
    }
    const joined = sessions.join(id, (message) => {
      send(message);
      if (message.type === 'finished') close();
    });
    if (!joined) {
      // A finished race: replay it whole.
      const view = finished ?? (await sessions.get(id));
      if (view) {
        send({ type: 'snapshot', session: view });
        send({ type: 'finished', session: view });
      }
      close();
      return reply;
    }
    forget = streams.add(raw, close);
    leave = joined.leave;
    send({ type: 'snapshot', session: joined.snapshot });
    heartbeat = setInterval(() => raw.write(': ping\n\n'), HEARTBEAT_MS);
    request.raw.on('close', close);
    return reply;
  });
}
