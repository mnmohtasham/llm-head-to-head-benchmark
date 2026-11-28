import { randomBytes } from 'node:crypto';
import { PassThrough } from 'node:stream';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { DEFAULT_STREAM, Slots, streamChat, type MonitorEntry, type StreamConfig } from './chat';
import {
  findEntry,
  healthBody,
  hardwareBody,
  DEFAULT_LOAD_OPTIONS,
  initialLoaded,
  loadResponseBody,
  localModelsBody,
  modelsBody,
  PROFILE_NAMES,
  PROFILES,
  propsBody,
  statusBody,
  systemBody,
  telemetryBody,
  variantsBody,
  type LoadedModel,
  type LoadOptions,
  type ProfileName,
  type ProfileState,
} from './profiles';
import {
  DEFAULT_IMAGE,
  galleryPng,
  galleryRecord,
  imageStatusBody,
  imageTimes,
  loadProgressBody,
  newGalleryId,
  newImageState,
  progressBody,
  settleLoad,
  type ImageMockConfig,
} from './images';
import {
  DEFAULT_STT,
  expireIdle,
  newSttState,
  parseMultipart,
  processingMs,
  servedEngine,
  STT_DOWNLOADED,
  STT_ENGINES,
  sttBody,
  sttLoadMs,
  transcriptFor,
  type SttEngine,
  type SttMockConfig,
} from './stt';

/** Changes one route's behaviour, for tests. Keyed by path without the query string. */
export interface RouteOverride {
  /** Answer 404 as if this Unsloth version had no such route. */
  missing?: boolean;
  /** Accept the connection and never answer. */
  hang?: boolean;
  delayMs?: number;
  /** Answer with this status and body instead of the normal response, skipping the key check. */
  status?: number;
  body?: unknown;
}

export interface MockConfig {
  profile: ProfileName;
  /** null means keyless access: every request is accepted. */
  apiKey: string | null;
  /** Reject every key, as after the key was deleted in Unsloth. */
  rejectKey: boolean;
  /** null uses the profile's latency. */
  latencyMs: number | null;
  routes: Record<string, RouteOverride>;
  /** How long a load takes; null uses the profile's time. */
  loadMs: number | null;
  /** Like Unsloth, a load running longer than this answers 200 at once and pads the body with spaces. */
  padAfterMs: number;
  padEveryMs: number;
  /** The next load fails halfway with this message. */
  failNextLoad: string | null;
  /** Loads succeed with this memory warning. */
  memoryWarning: string | null;
  /** Loads are refused because another account holds the GPU. */
  gpuBusy: boolean;
  /** How chat completions stream. */
  stream: StreamConfig;
  /** How speech-to-text loads and transcribes. */
  stt: SttMockConfig;
  /** How image models load and how fast they denoise. */
  image: ImageMockConfig;
  /** Serve at most this many chat requests at once, whatever the loaded slots say; null follows them. */
  slotCapacity: number | null;
}

export interface MockOptions {
  port?: number;
  host?: string;
  profile?: ProfileName;
  apiKey?: string | null;
  name?: string;
}

export interface MockRequestRecord {
  method: string;
  path: string;
  auth: 'none' | 'valid' | 'invalid' | 'keyless';
  at: string;
}

export interface RunningMock {
  url: string;
  port: number;
  name: string;
  app: FastifyInstance;
  config(): MockConfig;
  requests(): MockRequestRecord[];
  close(): Promise<void>;
}

const NOT_FOUND = { detail: 'API endpoint not found' };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type AuthResult = MockRequestRecord['auth'];
type Outcome = { kind: 'done' } | { kind: 'cancelled' } | { kind: 'failed'; message: string };

function bearerOf(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ', 2);
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const intOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) ? v : null;

/** The phase 23 load fields, as Unsloth applies them: GGUF fields to GGUF models, MLX to MLX. */
function loadOptions(body: Record<string, unknown>, gguf: boolean): LoadOptions {
  const manual = gguf && body.gpu_memory_mode === 'manual';
  const layers = manual ? (intOrNull(body.gpu_layers) ?? -1) : -1;
  const args = Array.isArray(body.llama_extra_args)
    ? body.llama_extra_args.filter((a): a is string => typeof a === 'string')
    : [];
  return {
    ...DEFAULT_LOAD_OPTIONS,
    disable_vision: body.disable_vision === true,
    spec_draft_n_max: intOrNull(body.spec_draft_n_max),
    mlx_kv_quant: gguf ? null : text(body.mlx_kv_quant),
    ...(gguf
      ? {
          requested_spec_draft_cache_type: text(body.spec_draft_cache_type),
          gpu_memory_mode: manual ? 'manual' : 'auto',
          gpu_layers: layers,
          n_cpu_moe: manual && layers >= 0 ? (intOrNull(body.n_cpu_moe) ?? 0) : 0,
          requested_n_batch: intOrNull(body.n_batch),
          requested_n_ubatch: intOrNull(body.n_ubatch),
          requested_load_mode: text(body.load_mode),
          requested_ctx_checkpoints: intOrNull(body.ctx_checkpoints),
          requested_cache_ram: intOrNull(body.cache_ram),
          requested_llama_extra_args: args.length > 0 ? args : null,
        }
      : {}),
  };
}

const int = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) ? v : fallback;

export async function startMockServer(options: MockOptions = {}): Promise<RunningMock> {
  const initial: MockConfig = {
    profile: options.profile ?? 'linux-cuda',
    apiKey: options.apiKey === undefined ? 'sk-unsloth-mock-key-0000000000000000' : options.apiKey,
    rejectKey: false,
    latencyMs: null,
    routes: {},
    loadMs: null,
    padAfterMs: 15_000,
    padEveryMs: 1_000,
    failNextLoad: null,
    memoryWarning: null,
    gpuBusy: false,
    stream: { ...DEFAULT_STREAM },
    stt: { ...DEFAULT_STT },
    image: { ...DEFAULT_IMAGE },
    slotCapacity: null,
  };
  let config: MockConfig = structuredClone(initial);
  /** Chat requests served since the last reset, for `stream.speedFactors`. */
  let chatRequests = 0;
  /** Recent prompts, for the prefix cache; a reset or a new model empties it. */
  const cachedPrompts: string[][] = [];
  const state: ProfileState = {
    studioRootId: randomBytes(32).toString('hex'),
    port: 0,
    telemetryReads: 0,
    activeStreams: 0,
    activity: 0,
    loaded: initialLoaded(PROFILES[initial.profile]),
    pending: null,
  };
  let settlePending: ((outcome: Outcome) => void) | null = null;
  const log: MockRequestRecord[] = [];
  const monitor: MonitorEntry[] = [];
  const cancels = new Map<string, () => void>();
  let stt = newSttState();
  const slots = new Slots(() => config.slotCapacity ?? state.loaded?.parallelSlots ?? 1);
  let image = newImageState();

  const app = Fastify({ logger: false, forceCloseConnections: true, bodyLimit: 1024 * 1024 });
  app.addContentTypeParser(
    /^(multipart\/form-data|application\/octet-stream|audio\/)/,
    { parseAs: 'buffer', bodyLimit: 512 * 1024 * 1024 },
    (_request, body, done) => done(null, body),
  );
  const profile = () => PROFILES[config.profile];

  const authOf = (request: FastifyRequest): AuthResult => {
    if (config.apiKey === null) return 'keyless';
    const token = bearerOf(request);
    if (token === null) return 'none';
    return !config.rejectKey && token === config.apiKey ? 'valid' : 'invalid';
  };

  const deny = (reply: FastifyReply, path: string, auth: AuthResult) => {
    const message = auth === 'none' ? 'Not authenticated' : 'Invalid or expired API key';
    const body = path.startsWith('/v1/')
      ? { error: { message, type: 'authentication_error', param: null, code: null } }
      : { detail: message };
    return reply.code(401).send(body);
  };

  /** Registers an Unsloth route with overrides, latency and (optionally) the key check. */
  const route = (
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    protectedRoute: boolean,
    handler: (request: FastifyRequest, reply: FastifyReply, auth: AuthResult) => unknown,
  ) => {
    app.route({
      method,
      url: path,
      handler: async (request, reply) => {
        const auth = authOf(request);
        log.push({ method, path, auth, at: new Date().toISOString() });
        if (log.length > 500) log.shift();
        await sleep(config.latencyMs ?? profile().latencyMs);
        const override = config.routes[path];
        if (override?.missing) return reply.code(404).send(NOT_FOUND);
        if (override?.hang) return new Promise(() => undefined);
        if (override?.delayMs) await sleep(override.delayMs);
        if (override && (override.status !== undefined || override.body !== undefined)) {
          return reply.code(override.status ?? 200).send(override.body ?? {});
        }
        if (protectedRoute && auth !== 'valid' && auth !== 'keyless')
          return deny(reply, path, auth);
        return handler(request, reply, auth);
      },
    });
  };

  const resetModels = () => {
    settlePending?.({ kind: 'cancelled' });
    state.loaded = initialLoaded(profile());
    state.pending = null;
    state.telemetryReads = 0;
    state.activity = 0;
    stt = newSttState();
    image.generating?.cancel();
    image = newImageState();
  };

  route('GET', '/api/health', false, (_request, _reply, auth) =>
    healthBody(profile(), state, auth === 'valid' || auth === 'keyless'),
  );
  route('GET', '/api/system', true, () => systemBody(profile(), state));
  route('GET', '/api/system/hardware', true, (request) => {
    const query = request.query as Record<string, string | undefined>;
    return hardwareBody(profile(), query.include_details === 'true');
  });
  route('GET', '/api/inference/status', true, () => statusBody(profile(), state));
  route('GET', '/v1/models', true, () => modelsBody(profile(), state));
  route('GET', '/v1/props', true, () => propsBody(profile(), state));
  route('GET', '/api/inference/audio/stt/status', true, () => {
    expireIdle(stt, config.stt);
    return sttBody(profile(), stt);
  });
  route('GET', '/api/inference/images/status', true, () => imageStatusBody(profile(), image));
  route('GET', '/api/train/hardware', true, () => telemetryBody(profile(), state));
  route('GET', '/api/models/local', true, () => localModelsBody(profile()));
  route('GET', '/api/models/gguf-variants', true, (request, reply) => {
    const query = request.query as Record<string, string | undefined>;
    const answer = variantsBody(profile(), query.repo_id ?? '');
    if (!answer) {
      return reply.code(404).send({ detail: 'No cached GGUF variants available while offline.' });
    }
    return answer;
  });

  route('GET', '/api/inference/load-progress', true, () => {
    const pending = state.pending;
    if (!pending || pending.entry.format !== 'gguf') {
      return { phase: null, bytes_loaded: 0, bytes_total: 0, fraction: 0 };
    }
    const fraction = Math.min(1, (Date.now() - pending.startedAt) / pending.durationMs);
    return {
      phase: fraction < 0.9 ? 'mmap' : 'ready',
      bytes_loaded: Math.round(pending.bytesTotal * fraction),
      bytes_total: pending.bytesTotal,
      fraction: Number(fraction.toFixed(3)),
    };
  });

  route('POST', '/api/inference/load', true, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const modelPath = text(body.model_path) ?? '';
    const entry = findEntry(profile(), modelPath);
    if (!entry) return reply.code(400).send({ detail: `Invalid model identifier: ${modelPath}` });
    if ((entry.task !== null && entry.task !== 'text-generation') || entry.nLayers === 0) {
      return reply.code(400).send({
        detail: `${entry.displayName} is an image generation model, not a chat model.`,
      });
    }
    const wanted = text(body.gguf_variant);
    let quant: string | null = null;
    let sizeGb = entry.sizeGb;
    if (entry.format === 'gguf') {
      const match = entry.quants.find(
        (q) => q.quant.toLowerCase() === wanted?.toLowerCase() && q.downloaded && !q.partial,
      );
      if (!match) {
        return reply.code(400).send({
          detail: `${wanted ?? 'No quant'} of ${entry.displayName} is not on disk, and the mock does not download.`,
        });
      }
      quant = match.quant;
      sizeGb = match.sizeGb;
    }
    if (config.gpuBusy) {
      return reply
        .code(409)
        .send({ detail: { error: 'gpu_busy', message: 'Another account is using the GPU.' } });
    }
    if (state.pending) {
      return reply
        .code(409)
        .send({ detail: 'Another model is loading. The mock does not queue loads.' });
    }

    const gguf = entry.format === 'gguf';
    const requested = int(body.max_seq_length, 0);
    const next: LoadedModel = {
      entry,
      quant,
      requestedContextLength: requested,
      contextLength: requested > 0 ? requested : Math.min(entry.nativeContext, 32768),
      speculativeType: gguf ? (text(body.speculative_type) ?? 'auto') : null,
      cacheTypeKv: gguf ? (text(body.cache_type_kv) ?? 'f16') : null,
      parallelSlots: gguf ? int(body.n_parallel, 1) : null,
      reasoningBudget: int(body.reasoning_budget, -1),
      memoryWarning: config.memoryWarning,
      options: loadOptions(body, gguf),
    };
    const current = state.loaded;
    if (
      current &&
      body.force_reload !== true &&
      current.entry === entry &&
      current.quant === quant &&
      current.requestedContextLength === next.requestedContextLength &&
      current.speculativeType === next.speculativeType &&
      current.cacheTypeKv === next.cacheTypeKv &&
      current.parallelSlots === next.parallelSlots &&
      current.reasoningBudget === next.reasoningBudget &&
      JSON.stringify(current.options) === JSON.stringify(next.options)
    ) {
      return loadResponseBody(current, 'already_loaded');
    }

    // Like Unsloth, the previous model leaves memory before the new one loads, image models too.
    state.loaded = null;
    image.generating?.cancel();
    image.loaded = null;
    image.loading = null;
    const durationMs = config.loadMs ?? profile().loadMs;
    const failure = config.failNextLoad;
    config.failNextLoad = null;
    const outcome = new Promise<Outcome>((resolve) => {
      const timer = setTimeout(
        () => resolve(failure ? { kind: 'failed', message: failure } : { kind: 'done' }),
        failure ? durationMs / 2 : durationMs,
      );
      settlePending = (result) => {
        clearTimeout(timer);
        resolve(result);
      };
    });
    state.pending = {
      requestId: text(body.load_request_id),
      entry,
      quant,
      startedAt: Date.now(),
      durationMs,
      bytesTotal: Math.round(sizeGb * 1e9),
    };
    const settled = outcome.then((result) => {
      state.pending = null;
      settlePending = null;
      if (result.kind === 'done') {
        state.loaded = next;
        cachedPrompts.length = 0;
      }
      return result;
    });
    const answer = (result: Outcome): { status: number; body: unknown } =>
      result.kind === 'done'
        ? { status: 200, body: loadResponseBody(next, 'loaded') }
        : result.kind === 'cancelled'
          ? { status: 409, body: { detail: 'Model load cancelled' } }
          : { status: 500, body: { detail: result.message } };

    const early = await Promise.race([settled, sleep(config.padAfterMs).then(() => null)]);
    if (early) {
      const { status, body: payload } = answer(early);
      return reply.code(status).send(payload);
    }
    // Past the tunnel timer: commit to 200 and pad, reporting a late failure in the body.
    const stream = new PassThrough();
    const ticker = setInterval(() => stream.write(' '), config.padEveryMs);
    void settled.then((result) => {
      clearInterval(ticker);
      const { status, body: payload } = answer(result);
      const detail = (payload as { detail?: unknown }).detail;
      stream.end(
        JSON.stringify(
          status === 200 ? payload : { _deferred_error: { status_code: status, detail } },
        ),
      );
    });
    return reply
      .code(200)
      .type('application/json')
      .header('cache-control', 'no-cache')
      .send(stream);
  });

  route('POST', '/api/inference/unload', true, (request) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const modelPath = text(body.model_path) ?? '';
    const cancelId = text(body.cancel_load_request_id);
    const pending = state.pending;
    if (cancelId !== null) {
      if (pending && pending.requestId === cancelId) settlePending?.({ kind: 'cancelled' });
      return { status: 'unloaded', model: modelPath };
    }
    if (pending && pending.entry.loadId.toLowerCase() === modelPath.toLowerCase()) {
      settlePending?.({ kind: 'cancelled' });
      return { status: 'unloaded', model: modelPath };
    }
    state.loaded = null;
    return { status: 'unloaded', model: modelPath };
  });

  const openAiError = (reply: FastifyReply, status: number, message: string) =>
    reply
      .code(status)
      .send({ error: { message, type: 'invalid_request_error', param: null, code: null } });

  route('POST', '/v1/chat/completions', true, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const model = state.loaded;
    if (state.pending)
      return openAiError(reply, 409, 'A model is loading. Try again when it is ready.');
    if (!model) return openAiError(reply, 400, 'No model loaded. Call POST /inference/load first.');
    const factors = config.stream.speedFactors ?? [];
    const factor = factors.length > 0 ? (factors[chatRequests % factors.length] ?? 1) : 1;
    chatRequests += 1;
    const deps = {
      model,
      stream: config.stream,
      startupMs: (config.stream.startupMs ?? profile().startupMs) * factor,
      tokenMs: (config.stream.tokenMs ?? profile().tokenMs) * factor,
      monitor,
      cache: { prompts: cachedPrompts, keepsSeeded: profile().backend === 'mlx' },
      page: profile().backend === 'mlx' ? ('tidy' as const) : ('rough' as const),
      slots,
      onCancelId: (id: string, cancel: () => void) => {
        cancels.set(id, cancel);
        return () => cancels.delete(id);
      },
    };
    if (body.stream !== true) {
      // Non-streaming answers are only needed for warm-ups; keep them simple.
      const count = deps.stream.answerTokens;
      await sleep(deps.startupMs + count * deps.tokenMs);
      return {
        id: 'chatcmpl-plain',
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: model.entry.modelId,
        choices: [
          { index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' },
        ],
        usage: { prompt_tokens: 5, completion_tokens: count, total_tokens: 5 + count },
      };
    }
    reply.hijack();
    state.activeStreams += 1;
    try {
      await streamChat(request.raw, reply.raw, body, deps);
    } finally {
      state.activeStreams -= 1;
    }
    return reply;
  });

  /** The loaded tokenizer's count, here one token per word plus four for the chat template. */
  route('POST', '/v1/chat/count_tokens', true, (request, reply) => {
    const model = state.loaded;
    if (!model) return openAiError(reply, 400, 'No model loaded. Call POST /inference/load first.');
    const body = (request.body ?? {}) as { messages?: Array<{ content?: unknown }> };
    const words = (body.messages ?? [])
      .map((m) => (typeof m.content === 'string' ? m.content : ''))
      .join(' ')
      .split(/\s+/)
      .filter(Boolean).length;
    return { input_tokens: words + 4, model: model.entry.modelId };
  });

  /** Loads a speech model, as Unsloth's STT sidecar does; the mock never downloads. */
  const loadSpeechModel = async (
    model: string,
    wanted: SttEngine,
    device: string,
  ): Promise<{ status: number; detail: string } | null> => {
    const engine = servedEngine(profile(), wanted);
    if (!engine) return { status: 400, detail: `The ${wanted} engine is not available here.` };
    if (!STT_DOWNLOADED[engine].includes(model)) {
      // Unsloth's own words; a real load would not download either.
      return {
        status: 409,
        detail: `STT model '${model}'${engine === 'gguf' ? ' (GGUF)' : ''} is not downloaded. Download it in Settings, then Voice, before loading it.`,
      };
    }
    if (stt.loading) return { status: 409, detail: 'A speech model is already loading.' };
    if (stt.loaded?.model === model && stt.loaded.engine === engine) return null;
    stt.loaded = null;
    stt.loading = { model, engine, device };
    await sleep(sttLoadMs(profile(), config.stt));
    stt.loaded = stt.loading;
    stt.loading = null;
    stt.lastUsedAt = Date.now();
    return null;
  };

  route('POST', '/api/inference/audio/stt/load', true, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const model = text(body.model) ?? 'small';
    const engine = (STT_ENGINES as readonly string[]).includes(String(body.engine))
      ? (body.engine as SttEngine)
      : 'transformers';
    const device = text(body.device) ?? 'auto';
    const failed = await loadSpeechModel(model, engine, device);
    if (failed) return reply.code(failed.status).send({ detail: failed.detail });
    return { status: 'loaded', model, engine: stt.loaded?.engine ?? engine, device };
  });

  route('POST', '/api/inference/audio/stt/unload', true, () => {
    stt.loaded = null;
    return { status: 'unloaded' };
  });

  /**
   * Transcribes with the model on the engine asked for, loading it first when needed, as Unsloth's
   * sidecar does. Only the OpenAI-shaped route leaves a monitor row.
   */
  const serveTranscription = async (
    audio: Buffer,
    filename: string,
    model: string,
    engine: SttEngine,
    device: string,
    monitored: boolean,
  ): Promise<{ status: number; detail: string } | { text: string; seconds: number }> => {
    expireIdle(stt, config.stt);
    const served = servedEngine(profile(), engine);
    if (!stt.loaded || stt.loaded.model !== model || stt.loaded.engine !== served) {
      const failed = await loadSpeechModel(model, engine, device);
      if (failed) return failed;
    }
    const loaded = stt.loaded;
    if (!loaded) return { status: 409, detail: 'The speech model is not loaded.' };
    const heard = transcriptFor(profile(), loaded.engine, audio);
    const ms = processingMs(profile(), loaded.engine, heard.seconds, config.stt);
    const started = Date.now();
    const entry = {
      id: randomBytes(8).toString('hex'),
      endpoint: '/v1/audio/transcriptions',
      method: 'POST',
      model: loaded.model,
      via_api_key: true,
      prompt_preview: filename,
      reply_preview: '',
      status: 'streaming',
      started_at: started / 1000,
      updated_at: started / 1000,
      finished_at: null,
      duration_ms: null,
      prompt_tokens: null,
      completion_tokens: null,
      total_tokens: null,
      ttft_ms: null,
      tok_per_sec: null,
      prompt_tok_per_sec: null,
      decode_ms: null,
      stop_reason: null,
    } as MonitorEntry;
    if (monitored) {
      monitor.unshift(entry);
      if (monitor.length > 100) monitor.pop();
    }
    state.activeStreams += 1;
    try {
      await sleep(ms);
    } finally {
      state.activeStreams -= 1;
    }
    const finished = Date.now();
    Object.assign(entry, {
      status: 'done',
      reply_preview: heard.text.slice(0, 120),
      updated_at: finished / 1000,
      finished_at: finished / 1000,
      duration_ms: finished - started,
    });
    stt.lastUsedAt = finished;
    return heard;
  };

  /**
   * The OpenAI-shaped route. Like Unsloth, it serves a Whisper id with the default engine,
   * Transformers, whatever engine was loaded; only Qwen3-ASR ids go to mtmd.
   */
  route('POST', '/v1/audio/transcriptions', true, async (request, reply) => {
    const body = request.body;
    const parts = Buffer.isBuffer(body)
      ? parseMultipart(body, String(request.headers['content-type'] ?? ''))
      : null;
    const file = parts?.find((part) => part.name === 'file');
    if (!parts || !file)
      return openAiError(reply, 400, 'Send the audio as the multipart field "file".');
    const field = (name: string) => parts.find((part) => part.name === name)?.data.toString('utf8');
    const model = field('model') ?? 'small';
    const engine: SttEngine = /^qwen3-asr/i.test(model) ? 'mtmd' : 'transformers';
    const heard = await serveTranscription(
      file.data,
      file.filename ?? 'audio',
      model,
      engine,
      'auto',
      true,
    );
    if ('detail' in heard) return openAiError(reply, heard.status, heard.detail);
    const language = field('language') ?? 'en';
    const format = field('response_format') ?? 'json';
    if (format === 'text') return reply.type('text/plain').send(heard.text);
    if (format === 'verbose_json') {
      return {
        task: 'transcribe',
        language,
        duration: Number(heard.seconds.toFixed(3)),
        text: heard.text,
        segments: [],
      };
    }
    return { text: heard.text };
  });

  /** Unsloth's own route: the raw audio as the body, and the engine and device honoured. */
  route('POST', '/api/inference/audio/transcribe/raw', true, async (request, reply) => {
    const body = request.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      return reply.code(400).send({ detail: 'No audio provided.' });
    }
    const query = request.query as Record<string, string | undefined>;
    const model = query.model ?? 'small';
    const engine = (STT_ENGINES as readonly string[]).includes(query.engine ?? '')
      ? (query.engine as SttEngine)
      : 'transformers';
    const heard = await serveTranscription(
      body,
      'audio',
      model,
      engine,
      query.device ?? 'auto',
      false,
    );
    if ('detail' in heard) return reply.code(heard.status).send({ detail: heard.detail });
    return {
      text: heard.text,
      language: query.language ?? 'en',
      duration: Number(heard.seconds.toFixed(3)),
      model,
    };
  });

  const detail = (reply: FastifyReply, status: number, message: string) =>
    reply.code(status).send({ detail: message });

  /** Starts an image load in the background and answers at once, like Unsloth. */
  route('POST', '/api/inference/images/load', true, (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const modelPath = text(body.model_path) ?? '';
    const entry = findEntry(profile(), modelPath);
    if (!entry || entry.nLayers > 0) {
      return detail(
        reply,
        400,
        `Could not detect a supported image model family for ${modelPath}.`,
      );
    }
    const filename = text(body.gguf_filename);
    if (filename) {
      const files = variantsBody(profile(), entry.loadId)?.variants as
        Array<{ filename: string; downloaded: boolean }> | undefined;
      const file = files?.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      if (!file?.downloaded) {
        return detail(reply, 400, `${filename} is not on disk, and the mock does not download.`);
      }
    }
    if (image.loading) return detail(reply, 409, 'A diffusion load is already in progress.');
    // The GPU goes to the image model: the chat model is pushed out as the load starts.
    settlePending?.({ kind: 'cancelled' });
    state.loaded = null;
    state.pending = null;
    cachedPrompts.length = 0;
    image.generating?.cancel();
    image.loaded = null;
    image.loadError = null;
    const failure = config.image.failNextLoad;
    config.image.failNextLoad = null;
    image.loading = {
      repoId: entry.loadId,
      ggufFilename: filename,
      memoryMode: text(body.memory_mode) ?? 'auto',
      speedMode: text(body.speed_mode) ?? (filename ? 'default' : 'off'),
      startedAt: Date.now(),
      durationMs: imageTimes(profile(), config.image).loadMs,
      fails: failure,
    };
    return imageStatusBody(profile(), image);
  });

  route('GET', '/api/inference/images/load-progress', true, () => loadProgressBody(image));
  route('GET', '/api/inference/images/generate-progress', true, () => progressBody(image));

  route('POST', '/api/inference/images/generate', true, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const width = int(body.width, 1024);
    const height = int(body.height, 1024);
    const steps = int(body.steps, 9);
    const side = (v: number) => v >= 256 && v <= 2752 && v % 16 === 0;
    if (!side(width) || !side(height) || steps < 1 || steps > 100) {
      return reply.code(422).send({ detail: 'Invalid width, height or steps.' });
    }
    if (typeof body.seed === 'number' && (body.seed < 0 || !Number.isInteger(body.seed))) {
      return reply.code(422).send({ detail: 'seed must be between 0 and 2^53 - 1.' });
    }
    // One generation at a time: later ones wait their turn.
    const before = image.queue;
    let release = () => undefined as void;
    image.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await before;
    try {
      settleLoad(image);
      const loaded = image.loaded;
      if (!loaded) return detail(reply, 409, 'No diffusion model is loaded.');
      const times = imageTimes(profile(), config.image);
      const scale = (width * height) / (1024 * 1024);
      let cancelled = false;
      const current = {
        total: steps,
        step: 0,
        phase: 'steps' as 'steps' | 'decode' | 'save',
        cancel: () => {
          cancelled = true;
        },
      };
      image.generating = current;
      state.activeStreams += 1;
      try {
        for (let i = 0; i < steps && !cancelled; i += 1) {
          await sleep(times.stepMs * scale);
          current.step = i + 1;
        }
        if (!cancelled) {
          current.phase = 'decode';
          await sleep(times.decodeMs * scale);
          current.phase = 'save';
          await sleep(20);
        }
      } finally {
        state.activeStreams -= 1;
        if (image.generating === current) image.generating = null;
      }
      if (cancelled) return detail(reply, 409, 'Diffusion generation was cancelled.');
      const seed = typeof body.seed === 'number' ? body.seed : Math.floor(Math.random() * 2 ** 31);
      const id = newGalleryId();
      image.gallery.set(id, { seed, width, height, png: null });
      return { images: [galleryRecord(id, body, seed, loaded)] };
    } finally {
      release();
    }
  });

  route('POST', '/api/inference/images/generate/cancel', true, () => {
    const running = image.generating;
    running?.cancel();
    return { cancelled: running !== null };
  });

  route('GET', '/api/inference/images/gallery/:id/file', true, (request, reply) => {
    const { id } = request.params as { id: string };
    const entry = image.gallery.get(id);
    if (!entry) return detail(reply, 404, 'Image not found.');
    return reply.type('image/png').send(galleryPng(entry));
  });

  route('POST', '/api/inference/images/unload', true, () => {
    image.generating?.cancel();
    image.loaded = null;
    image.loading = null;
    return imageStatusBody(profile(), image);
  });

  /** Unsloth clears the caller's own rows; the mock has only one caller. */
  route('DELETE', '/api/inference/monitor', true, () => {
    const cleared = monitor.length;
    monitor.length = 0;
    return { cleared };
  });

  route('GET', '/api/inference/monitor', true, () => {
    const active = slots.active;
    const capacity = slots.size;
    return {
      status: state.pending ? 'loading' : state.loaded ? 'ready' : 'idle',
      server_time: Date.now() / 1000,
      active_model: state.loaded?.entry.modelId ?? null,
      context_length: state.loaded?.contextLength ?? null,
      active_requests: active,
      // Unsloth 2026.9 reports its request slots like this.
      queue: { capacity, active, queued: slots.queued, free: Math.max(0, capacity - active) },
      logging_enabled: true,
      entries: monitor,
    };
  });

  route('POST', '/api/inference/cancel', true, (request) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const cancel = typeof body.cancel_id === 'string' ? cancels.get(body.cancel_id) : undefined;
    cancel?.();
    return { cancelled: cancel ? 1 : 0 };
  });

  // Control routes for tests and manual poking. Not part of Unsloth.
  app.get('/__mock/config', async () => config);
  app.post('/__mock/config', async (request, reply) => {
    const patch = (request.body ?? {}) as Partial<
      Omit<MockConfig, 'routes' | 'stream' | 'stt' | 'image'>
    > & {
      routes?: Record<string, RouteOverride | null>;
      stream?: Partial<StreamConfig>;
      stt?: Partial<SttMockConfig>;
      image?: Partial<ImageMockConfig>;
    };
    if (patch.profile !== undefined && !PROFILE_NAMES.includes(patch.profile)) {
      return reply
        .code(400)
        .send({ detail: `Unknown profile. Use one of: ${PROFILE_NAMES.join(', ')}.` });
    }
    const routes = { ...config.routes };
    for (const [path, override] of Object.entries(patch.routes ?? {})) {
      if (override === null) delete routes[path];
      else routes[path] = override;
    }
    const { routes: _ignored, stream, stt: speech, image: images, ...rest } = patch;
    config = {
      ...config,
      ...rest,
      routes,
      stream: { ...config.stream, ...stream },
      stt: { ...config.stt, ...speech },
      image: { ...config.image, ...images },
    } as MockConfig;
    if (patch.profile !== undefined) resetModels();
    return config;
  });
  app.post('/__mock/reset', async () => {
    config = structuredClone(initial);
    chatRequests = 0;
    cachedPrompts.length = 0;
    resetModels();
    log.length = 0;
    monitor.length = 0;
    for (const cancel of cancels.values()) cancel();
    cancels.clear();
    return config;
  });
  app.get('/__mock/requests', async () => log);

  app.setNotFoundHandler((_request, reply) => reply.code(404).send(NOT_FOUND));

  const host = options.host ?? '127.0.0.1';
  await app.listen({ port: options.port ?? 0, host });
  const address = app.server.address();
  const port = typeof address === 'object' && address ? address.port : (options.port ?? 0);
  state.port = port;
  const urlHost = host.includes(':') ? `[${host}]` : host;

  return {
    url: `http://${urlHost}:${port}`,
    port,
    name: options.name ?? `mock-${config.profile}`,
    app,
    config: () => structuredClone(config),
    requests: () => [...log],
    close: async () => {
      settlePending?.({ kind: 'cancelled' });
      await app.close();
    },
  };
}
