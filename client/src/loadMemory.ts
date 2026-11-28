import { loadSettingsSchema, type LoadSettings } from '@duel/shared';
import { isRecord, recall, remember } from './remember';

const KEY = 'load-settings.v1';
/** Enough for every model a lab keeps on disk; the oldest are dropped first. */
const MAX_MODELS = 40;

export interface RememberedLoad {
  settings: LoadSettings;
  quant: string | null;
  at: string;
}

export interface LoadMemory {
  /** The model of the last load started from the Load dialog. */
  lastModelId: string | null;
  /** The settings of that load, for a model that was never loaded before. */
  last: LoadSettings | null;
  /** The last load of each model, by lower-case model id. */
  models: Record<string, RememberedLoad>;
}

const settingsOf = (raw: unknown): LoadSettings | null => {
  const parsed = loadSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** What the Load dialog remembers. Anything unreadable is left out, so the defaults apply. */
export function readLoadMemory(): LoadMemory {
  const raw = recall(KEY);
  const memory: LoadMemory = { lastModelId: null, last: null, models: {} };
  if (!isRecord(raw)) return memory;
  memory.lastModelId = typeof raw.lastModelId === 'string' ? raw.lastModelId : null;
  memory.last = settingsOf(raw.last);
  if (isRecord(raw.models)) {
    for (const [key, entry] of Object.entries(raw.models)) {
      if (!isRecord(entry)) continue;
      const settings = settingsOf(entry.settings);
      if (!settings) continue;
      memory.models[key] = {
        settings,
        quant: typeof entry.quant === 'string' ? entry.quant : null,
        at: typeof entry.at === 'string' ? entry.at : '',
      };
    }
  }
  return memory;
}

export function rememberedFor(memory: LoadMemory, modelId: string): RememberedLoad | null {
  return memory.models[modelId.toLowerCase()] ?? null;
}

/** Keeps a load's settings for the next one, of this model and of any model never loaded. */
export function rememberLoad(modelId: string, quant: string | null, settings: LoadSettings): void {
  const memory = readLoadMemory();
  memory.lastModelId = modelId;
  memory.last = settings;
  memory.models[modelId.toLowerCase()] = { settings, quant, at: new Date().toISOString() };
  const newest = Object.entries(memory.models)
    .sort(([, a], [, b]) => b.at.localeCompare(a.at))
    .slice(0, MAX_MODELS);
  remember(KEY, { ...memory, models: Object.fromEntries(newest) });
}
