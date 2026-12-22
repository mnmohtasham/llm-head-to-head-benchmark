import {
  availabilityOf,
  DEFAULT_LOAD_SETTINGS,
  draftsWithDrafter,
  KV_CACHE_TYPES,
  LOAD_MODE_LABELS,
  LOAD_MODES,
  loadSettingsSchema,
  MAX_DRAFT_TOKENS,
  MLX_KV_QUANT_LABELS,
  MLX_KV_QUANTS,
  sameId,
  settingsForFormat,
  SPECULATIVE_LABELS,
  SPECULATIVE_TYPES,
  splitArgs,
  type KvCacheType,
  type LoadMode,
  type LoadRequest,
  type LoadSettings,
  type MachineModelsView,
  type MachineView,
  type MlxKvQuant,
  type ModelFormat,
  type SpeculativeType,
} from '@duel/shared';
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { fieldNumber, formProblem } from '../fields';
import { formatTokens } from '../format';
import { readLoadMemory, rememberedFor, rememberLoad } from '../loadMemory';
import { useModal } from '../useModal';

/** The number fields by their path in the load settings. */
const LOAD_LABELS: Readonly<Record<string, string>> = {
  contextLength: 'Context length',
  reasoningBudget: 'Reasoning budget',
  parallelSlots: 'Parallel slots',
  specDraftMax: 'Draft tokens per step',
  gpuLayers: 'GPU layers',
  cpuMoeLayers: 'MoE layers on the CPU',
  batchSize: 'Batch size',
  microBatchSize: 'Micro-batch size',
  contextCheckpoints: 'Context checkpoints',
  cacheRamMib: 'Prompt cache RAM',
};

/** Where the weights go: Unsloth's fit, llama.cpp's fit, or a pinned number of layers. */
type GpuPlacement = 'auto' | 'fit' | 'layers';

/** The form as typed: numbers stay text until the load is sent, so a typo can be named. */
interface LoadForm {
  context: string;
  budget: string;
  slots: string;
  speculative: SpeculativeType;
  draftMax: string;
  draftKv: '' | KvCacheType;
  kvCache: '' | KvCacheType;
  mlxKv: '' | MlxKvQuant;
  vision: boolean;
  placement: GpuPlacement;
  gpuLayers: string;
  cpuMoe: string;
  batch: string;
  microBatch: string;
  loadMode: '' | LoadMode;
  checkpoints: string;
  cacheRam: string;
  extraArgs: string;
}

const optionalText = (value: number | null) => (value === null ? '' : String(value));
/** A blank optional field keeps the default; anything else must be a number. */
const optionalNumber = (text: string) => (text.trim() === '' ? null : Number(text));

function toForm(s: LoadSettings): LoadForm {
  return {
    context: String(s.contextLength),
    budget: String(s.reasoningBudget),
    slots: String(s.parallelSlots),
    speculative: s.speculativeType,
    draftMax: optionalText(s.specDraftMax),
    draftKv: s.specDraftCacheType ?? '',
    kvCache: s.cacheTypeKv ?? '',
    mlxKv: s.mlxKvQuant ?? '',
    vision: s.vision,
    placement: s.gpuMemoryMode === 'auto' ? 'auto' : s.gpuLayers < 0 ? 'fit' : 'layers',
    gpuLayers: s.gpuLayers >= 0 ? String(s.gpuLayers) : '',
    cpuMoe: String(s.cpuMoeLayers),
    batch: optionalText(s.batchSize),
    microBatch: optionalText(s.microBatchSize),
    loadMode: s.loadMode ?? '',
    checkpoints: optionalText(s.contextCheckpoints),
    cacheRam: optionalText(s.cacheRamMib),
    extraArgs: s.extraArgs.join(' '),
  };
}

function fromForm(f: LoadForm): Record<string, unknown> {
  const layers = f.placement === 'layers';
  return {
    contextLength: fieldNumber(f.context),
    speculativeType: f.speculative,
    reasoningBudget: fieldNumber(f.budget),
    parallelSlots: fieldNumber(f.slots),
    cacheTypeKv: f.kvCache || null,
    extraArgs: splitArgs(f.extraArgs),
    mlxKvQuant: f.mlxKv || null,
    vision: f.vision,
    specDraftMax: draftsWithDrafter(f.speculative) ? optionalNumber(f.draftMax) : null,
    specDraftCacheType: draftsWithDrafter(f.speculative) ? f.draftKv || null : null,
    gpuMemoryMode: f.placement === 'auto' ? 'auto' : 'manual',
    gpuLayers: layers ? fieldNumber(f.gpuLayers) : -1,
    cpuMoeLayers: layers ? fieldNumber(f.cpuMoe) : 0,
    batchSize: optionalNumber(f.batch),
    microBatchSize: optionalNumber(f.microBatch),
    loadMode: f.loadMode || null,
    contextCheckpoints: optionalNumber(f.checkpoints),
    cacheRamMib: optionalNumber(f.cacheRam),
  };
}

interface ModelOption {
  modelId: string;
  format: ModelFormat;
  machinesWith: number;
  quants: Array<{ quant: string; machinesWith: number }>;
  nativeContextLength: number | null;
  /** True when a selected machine has a vision projector for it, null when none could say. */
  hasVision: boolean | null;
}

/** Every model the selected machines can load, most widely available first. */
function modelOptions(
  models: Record<string, MachineModelsView>,
  selected: readonly string[],
): ModelOption[] {
  const byId = new Map<string, ModelOption>();
  for (const machineId of selected) {
    for (const model of models[machineId]?.models ?? []) {
      if (model.format === 'gguf' && model.quants.length === 0) continue;
      const key = model.modelId.toLowerCase();
      const option = byId.get(key) ?? {
        modelId: model.modelId,
        format: model.format,
        machinesWith: 0,
        quants: [],
        nativeContextLength: model.nativeContextLength,
        hasVision: null,
      };
      option.machinesWith += 1;
      for (const q of model.quants) {
        const known = option.quants.find((x) => sameId(x.quant, q.quant));
        if (known) known.machinesWith += 1;
        else option.quants.push({ quant: q.quant, machinesWith: 1 });
      }
      option.nativeContextLength ??= model.nativeContextLength;
      if (model.hasVision !== null) option.hasVision = option.hasVision || model.hasVision;
      byId.set(key, option);
    }
  }
  return [...byId.values()].sort(
    (a, b) =>
      b.machinesWith - a.machinesWith ||
      a.modelId.localeCompare(b.modelId, undefined, { sensitivity: 'base' }),
  );
}

function bestQuant(option: ModelOption | undefined): string | null {
  if (!option || option.format !== 'gguf') return null;
  return [...option.quants].sort((a, b) => b.machinesWith - a.machinesWith)[0]?.quant ?? null;
}

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : ` on ${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
};

interface Props {
  machines: MachineView[];
  models: Record<string, MachineModelsView>;
  initialMachineIds: readonly string[];
  initialModelId: string | null;
  busyMachineIds: ReadonlySet<string>;
  onSubmit: (request: LoadRequest) => Promise<void>;
  onClose: () => void;
}

export function LoadDialog({
  machines,
  models,
  initialMachineIds,
  initialModelId,
  busyMachineIds,
  onSubmit,
  onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // Read once per opening: the dialog starts from the last load of the model it shows.
  const memory = useMemo(readLoadMemory, []);
  const [selected, setSelected] = useState<string[]>([...initialMachineIds]);
  const options = useMemo(() => modelOptions(models, selected), [models, selected]);
  const [pickedModel, setPickedModel] = useState<string>(initialModelId ?? '');
  // Until a model is picked, the last one loaded, else the first offered: the lists may arrive
  // after the dialog opens.
  const lastModel = options.find((o) => sameId(o.modelId, memory.lastModelId))?.modelId;
  const offered = lastModel || (options[0]?.modelId ?? '');
  // The first model offered stays the one shown: the order of the list changes as machines are
  // ticked, and the model in the form must not change under the user with it.
  const [firstOffered, setFirstOffered] = useState('');
  if (!firstOffered && offered) setFirstOffered(offered);
  const kept = options.some((o) => sameId(o.modelId, firstOffered)) ? firstOffered : '';
  const modelId = pickedModel || kept || offered;
  const chosen = options.find((option) => sameId(option.modelId, modelId));
  const [pickedQuant, setPickedQuant] = useState<string | null>(null);
  // A quant the chosen model is not offered in falls back to its most common one.
  const quant = chosen
    ? (chosen.quants.find((q) => pickedQuant !== null && sameId(q.quant, pickedQuant))?.quant ??
      bestQuant(chosen))
    : pickedQuant;

  const [form, setForm] = useState<LoadForm>(() => toForm(memory.last ?? DEFAULT_LOAD_SETTINGS));
  const [source, setSource] = useState<string | null>(() =>
    memory.last ? 'Settings from your last load.' : null,
  );
  // When the model shown changes, its own last settings and quant come back, if it has any.
  const [formModel, setFormModel] = useState('');
  if (modelId.toLowerCase() !== formModel) {
    setFormModel(modelId.toLowerCase());
    const saved = modelId ? rememberedFor(memory, modelId) : null;
    if (saved) {
      setForm(toForm(saved.settings));
      setPickedQuant(saved.quant);
      setSource(`Settings from your last load of this model${formatDate(saved.at)}.`);
    } else if (modelId && memory.last) {
      setSource('This model has no earlier load here, so the last settings carry over.');
    }
  }
  const set = <K extends keyof LoadForm>(key: K, value: LoadForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useModal(ref);

  const format: ModelFormat = chosen?.format ?? 'gguf';
  const gguf = format === 'gguf';
  const mlx = format === 'mlx';
  const rows = machines.map((machine) => {
    const availability = availabilityOf(
      models[machine.id]?.models ?? null,
      modelId,
      gguf ? quant : null,
    );
    const machineBusy = busyMachineIds.has(machine.id);
    return {
      machine,
      availability,
      busy: machineBusy,
      ready: availability.state === 'ready' && !machineBusy,
    };
  });
  const readyCount = rows.filter((row) => row.ready && selected.includes(row.machine.id)).length;

  const toggle = (machineId: string, on: boolean) =>
    setSelected((current) =>
      on ? [...current, machineId] : current.filter((x) => x !== machineId),
    );

  const pickModel = (next: string) => {
    setPickedModel(next);
    setPickedQuant(bestQuant(options.find((option) => sameId(option.modelId, next))));
  };

  const reset = () => {
    setForm(toForm(DEFAULT_LOAD_SETTINGS));
    setSource(null);
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const parsed = loadSettingsSchema.safeParse(fromForm(form));
    if (!parsed.success) {
      setError(formProblem(parsed.error, LOAD_LABELS));
      return;
    }
    if (!modelId) {
      setError('Pick a model.');
      return;
    }
    const settings = settingsForFormat(parsed.data, format);
    const loadQuant = gguf ? quant : null;
    setBusy(true);
    try {
      await onSubmit({ machineIds: selected, modelId, quant: loadQuant, settings });
      rememberLoad(modelId, loadQuant, settings);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
      setBusy(false);
    }
  };

  const native = chosen?.nativeContextLength;
  const count = selected.length;
  const speculates = format !== 'safetensors';
  const drafts = draftsWithDrafter(form.speculative);

  return (
    <dialog
      ref={ref}
      className="dialog dialog-wide"
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
    >
      <form onSubmit={(event) => void submit(event)} noValidate>
        <h2 id={`${id}-title`} className="dialog-title">
          Load model
        </h2>

        <fieldset className="field">
          <legend>Machines</legend>
          <div className="machine-checks">
            {rows.map(({ machine, availability, busy: machineBusy, ready }) => (
              <label className="machine-check" key={machine.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(machine.id)}
                  onChange={(event) => toggle(machine.id, event.target.checked)}
                />
                <span className="machine-check-name" style={{ color: machine.color }}>
                  {machine.name}
                </span>
                <span
                  className={`availability availability-${machineBusy ? 'busy' : availability.state}`}
                  data-testid={`availability-${machine.name}`}
                >
                  {machineBusy
                    ? 'A load is running here.'
                    : ready
                      ? 'Ready'
                      : `${availability.message} It will be skipped.`}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor={`${id}-model`}>Model</label>
          <select
            id={`${id}-model`}
            value={chosen?.modelId ?? modelId}
            onChange={(event) => pickModel(event.target.value)}
          >
            {options.length === 0 ? (
              <option value="">No model on the selected machines</option>
            ) : null}
            {chosen === undefined && modelId ? <option value={modelId}>{modelId}</option> : null}
            {options.map((option) => (
              <option key={option.modelId} value={option.modelId}>
                {option.modelId}
                {count > 1 ? `, on ${option.machinesWith} of ${count}` : ''}
              </option>
            ))}
          </select>
        </div>

        {gguf ? (
          <div className="field">
            <label htmlFor={`${id}-quant`}>Quant</label>
            <select
              id={`${id}-quant`}
              value={quant ?? ''}
              onChange={(event) => setPickedQuant(event.target.value || null)}
            >
              {chosen === undefined ? (
                <option value={quant ?? ''}>{quant ?? 'No quant on the selected machines'}</option>
              ) : null}
              {(chosen?.quants ?? []).map((q) => (
                <option key={q.quant} value={q.quant}>
                  {q.quant}
                  {count > 1 ? `, on ${q.machinesWith} of ${count}` : ''}
                </option>
              ))}
            </select>
            <p className="field-hint">
              Only quants fully downloaded on a machine are offered. Model Duel never downloads.
            </p>
          </div>
        ) : null}

        <div className="remembered-line">
          <p className="field-hint" data-testid="load-source">
            {source ?? 'Unsloth’s default settings.'} Model Duel remembers the settings of each load
            for the next one.
          </p>
          <button type="button" className="btn btn-quiet btn-small" onClick={reset}>
            Reset to defaults
          </button>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor={`${id}-context`}>Context length</label>
            <input
              id={`${id}-context`}
              inputMode="numeric"
              value={form.context}
              onChange={(event) => set('context', event.target.value)}
            />
            <p className="field-hint">
              0 lets Unsloth choose.
              {native ? ` The model allows up to ${formatTokens(native)}.` : ''}
            </p>
          </div>
          <div className="field">
            <label htmlFor={`${id}-budget`}>Reasoning budget</label>
            <input
              id={`${id}-budget`}
              inputMode="numeric"
              value={form.budget}
              onChange={(event) => set('budget', event.target.value)}
            />
            <p className="field-hint">
              -1 keeps the model default. 0 turns thinking off where allowed.
            </p>
          </div>
        </div>

        {gguf || mlx ? (
          <fieldset className="load-group">
            <legend>KV cache</legend>
            {gguf ? (
              <div className="field">
                <label htmlFor={`${id}-kv`}>KV cache type</label>
                <select
                  id={`${id}-kv`}
                  value={form.kvCache}
                  onChange={(event) => set('kvCache', event.target.value as '' | KvCacheType)}
                >
                  <option value="">Unsloth default</option>
                  {KV_CACHE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <p className="field-hint">
                  q8_0 or q4_0 halve or quarter the cache’s memory, which leaves room for more
                  context, at some cost in quality and speed.
                </p>
              </div>
            ) : (
              <div className="field">
                <label htmlFor={`${id}-mlx-kv`}>MLX KV cache</label>
                <select
                  id={`${id}-mlx-kv`}
                  value={form.mlxKv}
                  onChange={(event) => set('mlxKv', event.target.value as '' | MlxKvQuant)}
                >
                  <option value="">Unsloth default</option>
                  {MLX_KV_QUANTS.map((quantization) => (
                    <option key={quantization} value={quantization}>
                      {MLX_KV_QUANT_LABELS[quantization]}
                    </option>
                  ))}
                </select>
                <p className="field-hint">A quantized cache turns MLX speculative decoding off.</p>
              </div>
            )}
          </fieldset>
        ) : null}

        {speculates ? (
          <fieldset className="load-group">
            <legend>Speculative decoding</legend>
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${id}-speculative`}>Method</label>
                <select
                  id={`${id}-speculative`}
                  value={form.speculative}
                  onChange={(event) => set('speculative', event.target.value as SpeculativeType)}
                >
                  {SPECULATIVE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {SPECULATIVE_LABELS[type]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`${id}-draft-max`}>Draft tokens per step</label>
                <input
                  id={`${id}-draft-max`}
                  inputMode="numeric"
                  value={drafts ? form.draftMax : ''}
                  disabled={!drafts}
                  placeholder="Default"
                  onChange={(event) => set('draftMax', event.target.value)}
                />
              </div>
              {gguf ? (
                <div className="field">
                  <label htmlFor={`${id}-draft-kv`}>Draft model KV cache</label>
                  <select
                    id={`${id}-draft-kv`}
                    value={drafts ? form.draftKv : ''}
                    disabled={!drafts}
                    onChange={(event) => set('draftKv', event.target.value as '' | KvCacheType)}
                  >
                    <option value="">Default (f16)</option>
                    {KV_CACHE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
            <p className="field-hint">
              Off keeps a comparison fair: every machine decodes the same way. Draft tokens apply to
              MTP, DSpark and DFlash, 1 to {MAX_DRAFT_TOKENS}; blank keeps Unsloth’s 2 on a GPU, 3
              on a CPU or Mac. The draft KV cache applies when a separate drafter is attached.
            </p>
          </fieldset>
        ) : null}

        {gguf ? (
          <fieldset className="load-group">
            <legend>Vision</legend>
            {chosen?.hasVision === false ? (
              <p className="field-hint" data-testid="no-vision">
                This model has no vision projector on the selected machines: it loads as text-only.
              </p>
            ) : (
              <>
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={form.vision}
                    onChange={(event) => set('vision', event.target.checked)}
                  />
                  Load the vision projector
                </label>
                <p className="field-hint">
                  {chosen?.hasVision
                    ? 'This model ships a vision projector (mmproj). '
                    : 'Applies when the model ships a vision projector (mmproj). '}
                  Off loads it as text-only and frees the projector’s memory; text speed is the
                  same.
                </p>
              </>
            )}
          </fieldset>
        ) : null}

        <details className="advanced">
          <summary>Advanced</summary>
          <div className="advanced-body">
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${id}-slots`}>Parallel slots</label>
                <input
                  id={`${id}-slots`}
                  inputMode="numeric"
                  value={form.slots}
                  onChange={(event) => set('slots', event.target.value)}
                />
              </div>
              {gguf ? (
                <div className="field">
                  <label htmlFor={`${id}-placement`}>GPU placement</label>
                  <select
                    id={`${id}-placement`}
                    value={form.placement}
                    onChange={(event) => set('placement', event.target.value as GpuPlacement)}
                  >
                    <option value="auto">Auto: Unsloth fits model and context</option>
                    <option value="fit">llama.cpp fits the layers</option>
                    <option value="layers">Pin a number of layers</option>
                  </select>
                </div>
              ) : null}
            </div>
            {gguf && form.placement === 'layers' ? (
              <div className="field-row">
                <div className="field">
                  <label htmlFor={`${id}-gpu-layers`}>GPU layers</label>
                  <input
                    id={`${id}-gpu-layers`}
                    inputMode="numeric"
                    value={form.gpuLayers}
                    onChange={(event) => set('gpuLayers', event.target.value)}
                  />
                  <p className="field-hint">
                    A number at or above the model’s layers puts all on the GPU.
                  </p>
                </div>
                <div className="field">
                  <label htmlFor={`${id}-cpu-moe`}>MoE layers on the CPU</label>
                  <input
                    id={`${id}-cpu-moe`}
                    inputMode="numeric"
                    value={form.cpuMoe}
                    onChange={(event) => set('cpuMoe', event.target.value)}
                  />
                  <p className="field-hint">
                    Mixture-of-experts models only. 0 keeps all on the GPU.
                  </p>
                </div>
              </div>
            ) : null}
            {gguf ? (
              <>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor={`${id}-batch`}>Batch size</label>
                    <input
                      id={`${id}-batch`}
                      inputMode="numeric"
                      value={form.batch}
                      placeholder="2048"
                      onChange={(event) => set('batch', event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-micro-batch`}>Micro-batch size</label>
                    <input
                      id={`${id}-micro-batch`}
                      inputMode="numeric"
                      value={form.microBatch}
                      placeholder="512"
                      onChange={(event) => set('microBatch', event.target.value)}
                    />
                  </div>
                </div>
                <p className="field-hint">
                  Larger batches read a long prompt faster and take more GPU memory. Blank keeps
                  llama.cpp’s default.
                </p>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor={`${id}-load-mode`}>Load mode</label>
                    <select
                      id={`${id}-load-mode`}
                      value={form.loadMode}
                      onChange={(event) => set('loadMode', event.target.value as '' | LoadMode)}
                    >
                      <option value="">llama.cpp default</option>
                      {LOAD_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {LOAD_MODE_LABELS[mode]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-checkpoints`}>Context checkpoints</label>
                    <input
                      id={`${id}-checkpoints`}
                      inputMode="numeric"
                      value={form.checkpoints}
                      placeholder="32"
                      onChange={(event) => set('checkpoints', event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${id}-cache-ram`}>Prompt cache RAM (MiB)</label>
                    <input
                      id={`${id}-cache-ram`}
                      inputMode="numeric"
                      value={form.cacheRam}
                      placeholder="8192"
                      onChange={(event) => set('cacheRam', event.target.value)}
                    />
                  </div>
                </div>
                <p className="field-hint">
                  Checkpoints let a sliding-window model reuse a prompt; 0 turns them off. Prompt
                  cache RAM keeps evicted prompts in system memory; 0 turns it off, -1 lifts the
                  limit.
                </p>
                <div className="field">
                  <label htmlFor={`${id}-args`}>Extra llama-server arguments</label>
                  <input
                    id={`${id}-args`}
                    value={form.extraArgs}
                    onChange={(event) => set('extraArgs', event.target.value)}
                    placeholder="--threads 8"
                    spellCheck={false}
                  />
                  <p className="field-hint">Unsloth refuses flags it manages itself.</p>
                </div>
              </>
            ) : null}
          </div>
        </details>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="dialog-actions">
          <button type="button" className="btn btn-quiet" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || readyCount === 0}>
            {busy
              ? 'Starting…'
              : `Load on ${readyCount} ${readyCount === 1 ? 'machine' : 'machines'}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}
