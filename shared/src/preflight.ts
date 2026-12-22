import type { TextConfig } from './chat';
import { CLOUD_INFO, type CloudConfig } from './cloud';
import { serverName } from './engines';
import type { ModelStatus } from './models';
import { backendLabel, speculativeOn } from './session';

/** What pre-flight knows about one machine just before a race. */
export interface PreflightMachine {
  id: string;
  name: string;
  status: ModelStatus | null;
  /** Why the status could not be read. */
  error: string | null;
  loading: boolean;
  /** The exact prompt length from the machine's own tokenizer, or null when it could not count. */
  promptTokens: number | null;
  tokenError: string | null;
  /** Requests the loaded model serves at once, from its status or llama-server's props. */
  slots?: number | null;
  /** Set for a cloud reference model, which has no status, tokenizer or slots to check. */
  cloud?: CloudConfig | null;
}

export interface PreflightIssue {
  /** Errors stop a race; warnings need the user to race anyway on purpose; notes only inform. */
  level: 'error' | 'warning' | 'note';
  code:
    | 'unreachable'
    | 'loading'
    | 'no-model'
    | 'memory'
    | 'no-fit'
    | 'no-thinking'
    | 'model'
    | 'quant'
    | 'backend'
    | 'context'
    | 'speculative'
    | 'kv-cache'
    | 'gpu-memory'
    | 'batch'
    | 'tokens'
    | 'slots'
    | 'context-slots'
    | 'cloud'
    | 'cloud-model'
    | 'lmstudio'
    | 'engine'
    | 'server';
  machineId: string | null;
  text: string;
}

export interface PreflightResult {
  checkedAt: string;
  issues: PreflightIssue[];
  /** Prompt tokens per machine id, from each machine's tokenizer. */
  promptTokens: Record<string, number | null>;
  /** Words in the prompt that will be sent, before any nonce. */
  promptWords: number;
}

const n = (value: number) => value.toLocaleString('en-US');

function speculativeLabel(status: ModelStatus): string {
  if (!speculativeOn(status)) return 'off';
  const draft = status.specDraftMax ? `${n(status.specDraftMax)} draft tokens a step` : null;
  return [status.speculativeType, status.specDrafterKind, draft].filter(Boolean).join(' · ');
}

/** Prompt batch and micro-batch, which set how fast a long prompt is read. */
function batchLabel(status: ModelStatus): string {
  const { batchSize: batch, microBatchSize: micro } = status;
  if (typeof batch !== 'number' && typeof micro !== 'number') return 'the default batch sizes';
  const size = (value: number | null | undefined) =>
    typeof value === 'number' ? n(value) : 'default';
  return `batch ${size(batch)}, micro-batch ${size(micro)}`;
}

/**
 * The fairness checks before a race. Errors make a race impossible or meaningless; warnings mean
 * it compares more than the hardware, which can be what the user wants.
 */
export function preflightIssues(
  machines: readonly PreflightMachine[],
  config: Pick<TextConfig, 'maxTokens' | 'thinking'> &
    Partial<Pick<TextConfig, 'mode' | 'concurrency'>>,
): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const error = (code: PreflightIssue['code'], machineId: string | null, text: string) =>
    issues.push({ level: 'error', code, machineId, text });
  const warning = (code: PreflightIssue['code'], machineId: string | null, text: string) =>
    issues.push({ level: 'warning', code, machineId, text });

  const note = (code: PreflightIssue['code'], machineId: string | null, text: string) =>
    issues.push({ level: 'note', code, machineId, text });
  for (const m of machines) {
    if (m.cloud) {
      const provider = CLOUD_INFO[m.cloud.provider].label;
      const model = m.cloud.model;
      if (!model) {
        error(
          'cloud-model',
          m.id,
          `Pick a ${provider} model for ${m.name} on the Machines screen.`,
        );
        continue;
      }
      if (model.maxOutput !== null && config.maxTokens > model.maxOutput) {
        error(
          'cloud-model',
          m.id,
          `${model.id} writes at most ${n(model.maxOutput)} tokens. Lower Max tokens to race ${m.name}.`,
        );
      }
      if (config.thinking && model.thinking === 'none') {
        note('cloud', m.id, `${model.id} does not think, so ${m.name} answers straight away.`);
      } else if (!config.thinking && model.thinking === 'always') {
        note(
          'cloud',
          m.id,
          `${model.id} always thinks, so ${m.name} thinks with Thinking off too.`,
        );
      }
      continue;
    }
    const s = m.status;
    if (m.error) {
      error('unreachable', m.id, `${m.name} is not answering: ${m.error}`);
      continue;
    }
    if (m.loading) {
      error('loading', m.id, `A model is loading on ${m.name}. Wait for it to finish.`);
      continue;
    }
    if (!s?.activeModel) {
      error('no-model', m.id, `No model is loaded on ${m.name}. Load one on the Models tab.`);
      continue;
    }
    if (s.server === 'ollama' || s.server === 'openai-compatible') {
      const name = serverName(s.server, s);
      const others = s.engine?.otherLoaded ?? [];
      if (others.length > 0) {
        error(
          'engine',
          m.id,
          s.server === 'ollama'
            ? `Ollama on ${m.name} has more than one model loaded: ${[s.activeModel, ...others].join(', ')}. Unload all but the one to race, on the Models tab, so they do not share the GPU.`
            : `The server on ${m.name} serves more than one model: ${[s.activeModel, ...others].join(', ')}. Races use the first; start the server with only the model to race.`,
        );
      }
      const e = s.engine;
      if (e?.sizeBytes && e.sizeVramBytes !== null && e.sizeVramBytes < e.sizeBytes * 0.99) {
        warning(
          'engine',
          m.id,
          `${s.activeModel} on ${m.name} is only ${Math.round((e.sizeVramBytes / e.sizeBytes) * 100)}% in GPU memory, so part of it runs on the CPU and its speed measures that too.`,
        );
      }
      note(
        'engine',
        m.id,
        `${name} cannot count tokens before a race, so pre-flight cannot check that the prompt and Max tokens fit ${m.name}'s context${s.contextLength !== null ? ` of ${n(s.contextLength)}` : ''}.`,
      );
    }
    if (s.server === 'lmstudio') {
      const others = s.lmstudio?.otherLoaded ?? [];
      if (others.length > 0) {
        error(
          'lmstudio',
          m.id,
          `LM Studio on ${m.name} has more than one model loaded: ${[s.activeModel, ...others].join(', ')}. Unload all but the one to race, on the Models tab or in LM Studio, so they do not share the GPU.`,
        );
      }
      if (s.contextLength !== null) {
        note(
          'lmstudio',
          m.id,
          `LM Studio cannot count tokens before a race, so pre-flight cannot check that the prompt and Max tokens fit ${m.name}'s context of ${n(s.contextLength)}.`,
        );
      }
    }
    if (s.memoryWarning) {
      error(
        'memory',
        m.id,
        `${m.name} is short of memory for its model (${s.memoryWarning}), so part of it runs from disk. That is not a fair comparison; load a smaller quant or a shorter context.`,
      );
    }
    if (config.thinking && !s.supportsReasoning) {
      error(
        'no-thinking',
        m.id,
        `The model on ${m.name} cannot think. Turn Thinking off to race it.`,
      );
    }
    const context = s.contextLength;
    if (m.promptTokens !== null && context !== null) {
      if (m.promptTokens >= context) {
        error(
          'no-fit',
          m.id,
          `The prompt alone is ${n(m.promptTokens)} tokens, longer than ${m.name}'s context of ${n(context)}. Pick a shorter prompt, or load the model with a longer context.`,
        );
      } else if (m.promptTokens + config.maxTokens > context) {
        error(
          'no-fit',
          m.id,
          `The prompt (${n(m.promptTokens)} tokens) and Max tokens (${n(config.maxTokens)}) do not fit ${m.name}'s context of ${n(context)}. Lower Max tokens to ${n(context - m.promptTokens)} or less, or load a longer context.`,
        );
      }
    } else if (m.tokenError) {
      warning(
        'tokens',
        m.id,
        `${m.name} could not count the prompt's tokens (${m.tokenError}), so pre-flight could not check that it fits.`,
      );
    }
    if (config.mode === 'throughput') {
      const count = config.concurrency ?? 1;
      const slots = m.slots ?? null;
      if (slots === null) {
        warning(
          'slots',
          m.id,
          `${m.name} does not say how many requests it serves at once, so some of the ${count} may wait for a slot.`,
        );
      } else if (count > slots) {
        error(
          'slots',
          m.id,
          `${m.name} serves ${slots} ${slots === 1 ? 'request' : 'requests'} at once, so ${count - slots} of the ${count} would wait in the queue, which measures the queue rather than the machine. ${s.server === 'lmstudio' ? `Load it again in LM Studio with ${count} parallel requests.` : s.server === 'openai-compatible' ? `Start the server with ${count} parallel slots (llama-server --parallel ${count}).` : s.server === 'ollama' ? `Start Ollama with OLLAMA_NUM_PARALLEL=${count}.` : `Reload its model with ${count} slots.`}`,
        );
      } else if (slots > 1 && context !== null && m.promptTokens !== null) {
        const share = Math.floor(context / slots);
        if (m.promptTokens + config.maxTokens > share) {
          warning(
            'context-slots',
            m.id,
            `If llama.cpp splits ${m.name}'s context of ${n(context)} between its ${slots} slots, each request gets about ${n(share)} tokens, fewer than the prompt and Max tokens need (${n(m.promptTokens + config.maxTokens)}).`,
          );
        }
      }
    }
  }

  const clouds = machines.filter((m) => m.cloud?.model);
  if (clouds.length > 0) {
    const named = clouds.map(
      (m) => `${m.name} (${CLOUD_INFO[m.cloud?.provider ?? 'openai'].label})`,
    );
    note(
      'cloud',
      null,
      `${named.join(', ')} ${named.length === 1 ? 'is a cloud model' : 'are cloud models'}, raced as a reference: times include the internet and the provider's own queue, and each request is billed to the key.`,
    );
  }
  const loaded = machines.filter(
    (m): m is PreflightMachine & { status: ModelStatus } =>
      !m.cloud && !m.error && !m.loading && !!m.status?.activeModel,
  );
  if (loaded.length < 2) return issues;
  const compare = (
    code: PreflightIssue['code'],
    what: string,
    pick: (s: ModelStatus) => string,
  ) => {
    const values = loaded.map((m) => pick(m.status));
    if (new Set(values).size > 1) {
      const each = loaded.map((m, i) => `${m.name} has ${values[i]}`).join(', ');
      warning(code, null, `The machines run different ${what}: ${each}.`);
    }
  };
  compare('model', 'models', (s) => s.activeModel ?? 'none');
  const sameModel = new Set(loaded.map((m) => m.status.activeModel)).size === 1;
  if (sameModel) compare('quant', 'quants', (s) => s.quant ?? 'unknown');
  compare('backend', 'backends', (s) => backendLabel(s.backend));
  compare('context', 'context lengths', (s) =>
    s.contextLength === null ? 'unknown' : `${n(s.contextLength)} tokens`,
  );
  const servers = loaded.map((m) => serverName(m.status.server ?? 'unsloth', m.status));
  if (new Set(servers).size > 1) {
    const each = loaded.map((m, i) => `${m.name} runs ${servers[i]}`).join(', ');
    warning(
      'server',
      null,
      `The machines run different servers: ${each}. Each builds and sets up its inference engine its own way, so the race compares the servers as well as the hardware.`,
    );
  }
  // The other servers do not report these, so they are compared between Unsloth machines only.
  const unsloth = loaded.filter((m) => m.status.server === undefined);
  const compareUnsloth = (
    code: PreflightIssue['code'],
    what: string,
    pick: (s: ModelStatus) => string,
  ) => {
    if (unsloth.length < 2) return;
    const values = unsloth.map((m) => pick(m.status));
    if (new Set(values).size > 1) {
      const each = unsloth.map((m, i) => `${m.name} has ${values[i]}`).join(', ');
      warning(code, null, `The machines run different ${what}: ${each}.`);
    }
  };
  compareUnsloth('speculative', 'speculative decoding', speculativeLabel);
  compareUnsloth('kv-cache', 'KV cache types', (s) => s.cacheTypeKv ?? 'the default');
  compareUnsloth('gpu-memory', 'GPU memory modes', (s) => s.gpuMemoryMode ?? 'the default');
  compareUnsloth('batch', 'prompt batch sizes', batchLabel);
  const speculative = loaded.filter((m) => speculativeOn(m.status));
  if (speculative.length > 0 && speculative.length === loaded.length) {
    warning(
      'speculative',
      null,
      `Speculative decoding is on for every machine, so tokens arrive in groups and speed depends on how many drafts each model keeps. Load with speculative decoding off for a like-for-like race.`,
    );
  }
  return issues;
}

export const hasErrors = (issues: readonly PreflightIssue[]) =>
  issues.some((issue) => issue.level === 'error');
export const hasWarnings = (issues: readonly PreflightIssue[]) =>
  issues.some((issue) => issue.level === 'warning');
