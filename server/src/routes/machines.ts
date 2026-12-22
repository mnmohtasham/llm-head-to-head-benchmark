import {
  classifyProbe,
  CLOUD_INFO,
  CLOUD_PROVIDERS,
  SERVER_PORT,
  machineCreateSchema,
  machineUpdateSchema,
  maskApiKey,
  normalizeBaseUrl,
  PROBE_EXPORT_KIND,
  PROBE_SCHEMA_VERSION,
  type ApiErrorBody,
  type MachineView,
  type ProbeExport,
  type MachineServer,
  type ProbeSummary,
  type ProbeReport,
} from '@duel/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { DEFAULT_PROBE_TIMEOUTS, runProbe, sanitizeProbe, type ProbeTimeouts } from '../probe';
import { classifyLmProbe, runLmProbe } from '../lmstudio';
import {
  classifyCompatProbe,
  classifyOllamaProbe,
  runCompatProbe,
  runOllamaProbe,
} from '../engines';
import type { MachineStore, StoredMachine, StoredProbe } from '../store';
import { listCloudModels } from '../cloud';
import { hostKeys } from '../hosts';

interface IdParams {
  Params: { id: string };
}

function send(reply: FastifyReply, status: number, body: ApiErrorBody) {
  return reply.code(status).send(body);
}

function notFound(reply: FastifyReply) {
  return send(reply, 404, { error: 'not_found', message: 'There is no machine with that id.' });
}

function validationError(
  reply: FastifyReply,
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>,
) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const field = String(issue.path[0] ?? 'form');
    fields[field] ??= issue.message;
  }
  return send(reply, 400, { error: 'validation', message: 'Some fields need attention.', fields });
}

/**
 * A machine's address: a cloud provider's API is HTTPS unless the address says otherwise, and a
 * port left out is the server's own: 8888 for Unsloth, 1234 for LM Studio, 11434 for Ollama and
 * 8080 for an OpenAI-compatible server (llama-server's).
 */
function machineAddress(input: string, cloud: boolean, server: MachineServer = 'unsloth') {
  const typed = input.trim();
  return normalizeBaseUrl(
    cloud && !/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? `https://${typed}` : typed,
    cloud ? undefined : SERVER_PORT[server],
  );
}

/** Whether two addresses are the same server: scheme, host and port. */
function sameServer(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

const KEY_FOR_NEW_ADDRESS =
  'Enter the API key again: a saved key goes only to the address it was saved with.';

function slug(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'machine';
}

function fileStamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
}

export function toView(machine: StoredMachine, probe: StoredProbe | undefined): MachineView {
  return {
    id: machine.id,
    name: machine.name,
    baseUrl: machine.baseUrl,
    notes: machine.notes,
    color: machine.color,
    hasApiKey: machine.apiKey !== null,
    apiKeyMasked: maskApiKey(machine.apiKey),
    cloud: machine.cloud,
    server: machine.server,
    createdAt: machine.createdAt,
    updatedAt: machine.updatedAt,
    lastProbe: probe
      ? {
          probedAt: probe.probedAt,
          durationMs: probe.durationMs,
          report: probe.report,
        }
      : null,
  };
}

export function registerMachineRoutes(
  app: FastifyInstance,
  store: MachineStore,
  options: {
    probeTimeouts: ProbeTimeouts;
    version: string;
    /** Called after an edit or delete, so cached model lists are not reused. */
    onMachineChanged?: (id: string) => void;
    /** Why the machine cannot be deleted now, when a race or a load is using it. */
    inUse?: (id: string) => string | null;
  },
): void {
  const view = (machine: StoredMachine) => toView(machine, store.lastProbe(machine.id));

  app.get('/api/machines', async () => store.list().map(view));

  /**
   * LM Studio reports no hardware. When Unsloth runs on the same computer and was probed, its
   * GPU, memory and system are this machine's too, so the report borrows them and says so.
   */
  async function withSiblingHardware(report: ProbeReport, machine: StoredMachine) {
    const locals = store.list().filter((m) => !m.cloud);
    const keys = await hostKeys(locals);
    const sibling = locals.find(
      (m) =>
        m.id !== machine.id &&
        m.server === 'unsloth' &&
        keys[m.id] !== undefined &&
        keys[m.id] === keys[machine.id] &&
        store.lastProbe(m.id)?.report.gpus.length,
    );
    const probe = sibling ? store.lastProbe(sibling.id) : undefined;
    if (!sibling || !probe) return report;
    return {
      ...report,
      gpus: probe.report.gpus,
      platform: probe.report.platform,
      issues: [
        ...report.issues,
        {
          capability: 'reachable' as const,
          severity: 'info' as const,
          title: `Hardware from ${sibling.name}.`,
          hint: `LM Studio reports no hardware, so the GPU, memory and system come from the last probe of ${sibling.name}, which runs Unsloth on the same computer.`,
        },
      ],
    };
  }

  /** Which machines are the same computer, so a race can suggest that they take turns. */
  app.get('/api/machines/hosts', async () => ({
    // Cloud models share their provider's address but not a computer.
    hosts: await hostKeys(store.list().filter((m) => !m.cloud)),
  }));

  /**
   * A provider's text models for a key: the one typed in the form, or a saved participant's. The
   * key is used for this request only and never sent back.
   */
  app.post('/api/cloud/models', async (request, reply) => {
    const parsed = z
      .object({
        provider: z.enum(CLOUD_PROVIDERS),
        apiKey: z.string().trim().max(500).optional(),
        baseUrl: z.string().trim().max(300).optional(),
        machineId: z.string().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) return validationError(reply, parsed.error.issues);
    const found = parsed.data.machineId ? store.get(parsed.data.machineId) : undefined;
    // A saved key goes only to its own provider.
    const saved = found?.cloud?.provider === parsed.data.provider ? found : undefined;
    const typedUrl = parsed.data.baseUrl ? machineAddress(parsed.data.baseUrl, true) : null;
    if (typedUrl && !typedUrl.ok) {
      return validationError(reply, [{ path: ['baseUrl'], message: typedUrl.error }]);
    }
    const baseUrl =
      (typedUrl?.ok ? typedUrl.url : null) ??
      saved?.baseUrl ??
      CLOUD_INFO[parsed.data.provider].baseUrl;
    // ...and only to the address it was saved with, so no request can send it anywhere else.
    if (!parsed.data.apiKey && saved?.apiKey && !sameServer(saved.baseUrl, baseUrl)) {
      return validationError(reply, [{ path: ['apiKey'], message: KEY_FOR_NEW_ADDRESS }]);
    }
    const apiKey = parsed.data.apiKey || saved?.apiKey || null;
    const listed = await listCloudModels(parsed.data.provider, baseUrl, apiKey);
    if (listed.error !== null) {
      return send(reply, 502, { error: 'cloud', message: listed.error });
    }
    return { models: listed.models };
  });

  app.get<IdParams>('/api/machines/:id', async (request, reply) => {
    const machine = store.get(request.params.id);
    return machine ? view(machine) : notFound(reply);
  });

  app.post('/api/machines', async (request, reply) => {
    const parsed = machineCreateSchema.safeParse(request.body);
    if (!parsed.success) return validationError(reply, parsed.error.issues);
    const url = machineAddress(
      parsed.data.baseUrl,
      parsed.data.cloud !== undefined,
      parsed.data.server,
    );
    if (!url.ok) return validationError(reply, [{ path: ['baseUrl'], message: url.error }]);
    const machine = await store.create({
      cloud: parsed.data.cloud ?? null,
      server: parsed.data.cloud ? 'unsloth' : (parsed.data.server ?? 'unsloth'),
      name: parsed.data.name,
      baseUrl: url.url,
      notes: parsed.data.notes ?? '',
      color: parsed.data.color?.toLowerCase(),
      apiKey: parsed.data.apiKey ? parsed.data.apiKey : null,
    });
    request.log.info({ machineId: machine.id }, 'machine added');
    return reply.code(201).send(view(machine));
  });

  app.put<IdParams>('/api/machines/:id', async (request, reply) => {
    const parsed = machineUpdateSchema.safeParse(request.body);
    if (!parsed.success) return validationError(reply, parsed.error.issues);
    const current = store.get(request.params.id);
    // The saved key belongs to one provider, or to Unsloth, so the kind of participant stays.
    if (current && parsed.data.cloud && current.cloud?.provider !== parsed.data.cloud.provider) {
      return validationError(reply, [
        {
          path: ['cloud'],
          message: current.cloud
            ? 'A cloud model keeps its provider. Add another one for a different provider.'
            : 'A machine cannot become a cloud model. Add the cloud model on its own.',
        },
      ]);
    }
    const url = machineAddress(
      parsed.data.baseUrl,
      Boolean(current?.cloud ?? parsed.data.cloud),
      current?.server,
    );
    if (!url.ok) return validationError(reply, [{ path: ['baseUrl'], message: url.error }]);
    const { apiKey } = parsed.data;
    // A saved key never follows a machine to a new address unless it is typed again.
    if (current?.apiKey && apiKey !== null && !apiKey && !sameServer(current.baseUrl, url.url)) {
      return validationError(reply, [{ path: ['apiKey'], message: KEY_FOR_NEW_ADDRESS }]);
    }
    const result = await store.update(request.params.id, {
      name: parsed.data.name,
      baseUrl: url.url,
      notes: parsed.data.notes,
      color: parsed.data.color?.toLowerCase(),
      apiKey: apiKey === null ? null : apiKey ? apiKey : undefined,
      cloud: parsed.data.cloud,
    });
    if (!result) return notFound(reply);
    options.onMachineChanged?.(result.machine.id);
    request.log.info(
      { machineId: result.machine.id, probeStale: result.probeStale },
      'machine updated',
    );
    return view(result.machine);
  });

  app.delete<IdParams>('/api/machines/:id', async (request, reply) => {
    // A race keeps its own copy of the machine, but its telemetry and a load's record do not.
    const busy = store.get(request.params.id) ? options.inUse?.(request.params.id) : null;
    if (busy) return send(reply, 409, { error: 'busy', message: busy });
    if (!(await store.remove(request.params.id))) return notFound(reply);
    options.onMachineChanged?.(request.params.id);
    request.log.info({ machineId: request.params.id }, 'machine deleted');
    return reply.code(204).send();
  });

  app.post<IdParams>('/api/machines/:id/probe', async (request, reply) => {
    const machine = store.get(request.params.id);
    if (!machine) return notFound(reply);
    if (machine.cloud) {
      return send(reply, 400, {
        error: 'cloud',
        message: 'A cloud model has nothing to probe. Fetch its models to check the key.',
      });
    }
    const timeouts = { ...DEFAULT_PROBE_TIMEOUTS, ...options.probeTimeouts };
    const probes = {
      unsloth: () => runProbe(machine.baseUrl, machine.apiKey, options.probeTimeouts),
      lmstudio: () => runLmProbe(machine.baseUrl, machine.apiKey, timeouts),
      ollama: () => runOllamaProbe(machine.baseUrl, machine.apiKey, timeouts),
      'openai-compatible': () => runCompatProbe(machine.baseUrl, machine.apiKey, timeouts),
    } as const;
    const classify = {
      unsloth: classifyProbe,
      lmstudio: classifyLmProbe,
      ollama: classifyOllamaProbe,
      'openai-compatible': classifyCompatProbe,
    } as const;
    const raw = sanitizeProbe(await probes[machine.server](), machine.apiKey);
    const classified = classify[machine.server](raw);
    // The other servers report no hardware; a probed Unsloth on the same computer does.
    const report =
      machine.server === 'unsloth' ? classified : await withSiblingHardware(classified, machine);
    const probe: StoredProbe = {
      schemaVersion: PROBE_SCHEMA_VERSION,
      machineId: machine.id,
      probedAt: raw.finishedAt,
      durationMs: raw.durationMs,
      raw,
      report,
    };
    // Keep the result only if the address and key it was taken with are still the saved ones.
    const current = store.get(machine.id);
    if (current && current.baseUrl === machine.baseUrl && current.apiKey === machine.apiKey) {
      await store.saveProbe(probe);
    }
    request.log.info(
      { machineId: machine.id, overall: report.overall, durationMs: raw.durationMs },
      'machine probed',
    );
    const summary: ProbeSummary = {
      probedAt: probe.probedAt,
      durationMs: probe.durationMs,
      report,
    };
    return summary;
  });

  app.get<IdParams>('/api/machines/:id/probe', async (request, reply) => {
    const machine = store.get(request.params.id);
    if (!machine) return notFound(reply);
    const probe = store.lastProbe(machine.id);
    if (!probe) {
      return send(reply, 404, {
        error: 'no_probe',
        message: 'This machine has not been probed yet.',
      });
    }
    const summary: ProbeSummary = {
      probedAt: probe.probedAt,
      durationMs: probe.durationMs,
      report: probe.report,
    };
    return summary;
  });

  app.get<IdParams>('/api/machines/:id/probe/export', async (request, reply) => {
    const machine = store.get(request.params.id);
    if (!machine) return notFound(reply);
    const probe = store.lastProbe(machine.id);
    if (!probe) {
      return send(reply, 404, {
        error: 'no_probe',
        message: 'Probe the machine before exporting.',
      });
    }
    const file: ProbeExport = {
      kind: PROBE_EXPORT_KIND,
      schemaVersion: PROBE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: { name: 'model-duel', version: options.version },
      machine: {
        name: machine.name,
        baseUrl: machine.baseUrl,
        notes: machine.notes,
        keyConfigured: machine.apiKey !== null,
      },
      probedAt: probe.probedAt,
      durationMs: probe.durationMs,
      raw: probe.raw,
      report: probe.report,
    };
    const filename = `probe-${slug(machine.name)}-${fileStamp(probe.probedAt)}.json`;
    return reply
      .header('content-disposition', `attachment; filename="${filename}"`)
      .type('application/json; charset=utf-8')
      .send(`${JSON.stringify(file, null, 2)}\n`);
  });
}
