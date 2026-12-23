# Model Duel v2: build plan

Status: draft v2.28, 2026-12-20. Supersedes the v1 "Model Duel" text. Build order: ROADMAP.md.
Unsloth facts below were verified against the Unsloth Studio backend source
(`studio/backend` in unslothai/unsloth, commit f9bffe2, 2026-09-24) and the public docs.
Re-verify them with the probe (section 3.1) against the versions actually installed.
v2.2 adds what phase 3 measured on two real machines: the streaming details in section 2.3, the
client and server agreement in section 4.1, and the per-run connection in section 8.
v2.3 records the session file, the stream messages and the measured send skew from phase 4, in
sections 3, 5.9 and 6. v2.4 records the RTT method and the gate as built in phase 5, in section 5. v2.5
records prefill, fixed length, pre-flight and the cache measurements of phase 6, in section 5. v2.6
records the telemetry measurements of phase 7, in sections 2.6 and 4.4. v2.7 records the report as
built in phase 8, in section 7. v2.8 and v2.9 recorded transcription
(phase 9) and image generation (phase 10), both removed in phase 28 at Mani's request. v2.10 records throughput mode as built in phase 11, in sections 4.1, 6 and 9. v2.11 records the agent and the
command workload of phase 12, in sections 3, 6 and 7. v2.12 adds result files (phase 13), in section 7.1. v2.13 adds cloud reference models (phase 14), in
sections 2.7, 6 and 9. v2.14 adds the Results tab (phase 15), in sections 6 and 7.2. v2.15 allows up to 100 rounds summed up by
median or average (phase 16), in sections 5 and 6. v2.16 sends runs to a public results service
(phase 17), in sections 6 and 7.3. v2.17 adds LM Studio machines (phase 18), in section 2.8. v2.18 removes the video encode workload and
its agent (phase 19), at Mani's request. v2.19 packages the controller for Docker (phase 20), in
sections 3 and 8, and records how far output length moves between rounds, in section 5. v2.20
makes it ready for production and open source (phase 21): an optional password and the security
measures in section 3, test servers that only the tests start in section 9, and no demo. v2.25 adds the code check, the page preview and the coding test preset (phase 24), in sections 4.1, 6 and 7. v3.0 (phase 28) removes the transcription and image workloads, adds the skill packs and the scorecard, and makes the standard conditions version 3, in sections 5.18 and 7.4. v2.28 (phase 27) adds graded HumanEval packs, the code grader's sandbox and the code check score kept with each run, in sections 5.17 and 8. v2.27 (phase 26) makes the standard conditions version 2, with how the model was loaded, adds a per-machine verdict to result files, a busy-GPU round flag, a standard-only history and a suite score that does not depend on the other machines, in sections 5.16 and 7.4. v2.26 (phase 25) adds the standard conditions of a test in section 5.16, standard suites and the suite index in section 7.4, and what a sweep for defects changed in sections 3 and 8. v2.21 makes LLM Bench the only results service, in section 7.3. v2.22 makes headlines use the servers' own numbers and sends only runs with a standard prompt, in sections 5 and 7.3. v2.23 (phase 22) adds Ollama and OpenAI-compatible machines in section 2.9, comparing runs and a machine's history in section 7.2, benchmark suites in section 7.4, and what a review of timing, size, shutdown and security changed, in sections 3 and 8. v2.24 (phase 23) adds Unsloth's KV cache, speculative decoding, vision and llama-server load settings, verified against the installed Unsloth Studio 2026.11.3 backend, in section 2.3, the comparisons they need in section 5, and forms that remember their settings in section 7.

## 0. Decisions so far

| Topic | Decision |
|---|---|
| Model servers | Unsloth Desktop / Studio on every machine (macOS and Linux). The app never runs models itself. |
| Controller placement | Any machine: a third one, or one of the two. Machine addresses and API keys are entered in the app. |
| Network | Wi-Fi. Every client-observed number is paired with a server-reported number so network noise is visible instead of hidden. |
| Workloads | Text generation, as latency or throughput. A video encode workload was built in phase 12 and removed in phase 19; transcription and image generation were built in phases 9 and 10 and removed in phase 28. |
| Models | Thinking models are in scope. Thinking is an explicit per-session switch, never the model default. |
| Quality | Blind vote, and graded tests. |
| Concurrency | Single-stream latency is the core. A "parallel requests" mode is an optional later phase. |
| Telemetry | Live GPU, CPU, RAM, power and temperature come from Unsloth's own routes, so nothing runs on the machines but Unsloth. |
| Cloud models | OpenAI, Anthropic and Google Gemini models join text races as references, never as machines (phase 14). |

Telemetry means the live hardware readings in the panes of the reference tool: GPU %, GPU power in watts,
CPU %, RAM used, GPU temperature. Unsloth Studio already collects these for its GPU monitor and serves them
over HTTP, so the app only polls.

## 1. Goal

A single-user local web app that runs the same AI workload on two or more machines that each run Unsloth
Studio, shows every machine live, and produces a fair comparison report. The workload is text generation
(streaming, thinking models). Look and feel follow the reference tool: one config bar, one pane per machine
with live telemetry, a scoreboard with ratio headlines, a results log.

## 2. Verified Unsloth Studio API surface

Everything below is what the app will call. Paths are relative to the machine's base URL.

### 2.1 Connection and auth

- Base URL `http://<ip>:8888` (default port). LAN exposure: Settings, API, Remote & LAN, Start
  ("Start automatically" keeps it on), or launch with `unsloth studio -H 0.0.0.0 -p 8888`.
  LAN traffic is plain HTTP; disable server-side tools on an exposed instance.
- Auth header `Authorization: Bearer sk-unsloth-...` (Settings, API, Create; the key is shown once).
  API keys are accepted by both `/v1/*` and `/api/*` routes. A few settings routes are UI-session-only,
  LAN start and stop among them, so LAN access is switched on in the Unsloth UI, not by the app.
- Keyless mode exists (off by default). Not relied on.

### 2.2 Discovery and provenance

| Route | Fields the app uses |
|---|---|
| `GET /api/health` | liveness; with bearer: `version`, `studio_version`, `device_type` |
| `GET /api/system` | `platform`, `device_backend`, `cpu.{logical_count,physical_count,usage_percent,frequency_mhz}`, `memory.{total_gb,available_gb,percent_used}`, `gpu`, `ml_packages` |
| `GET /api/system/hardware?include_details=true` | `gpu` summary, `gpus[]` (name, vram_total_gb), `versions`, `llama_cpp` |
| `GET /v1/models` | loaded and on-disk models with `id` and `loaded`; image and video models carry a `task`; a GGUF entry shows one `quant` only |
| `GET /api/models/local` | every model on disk: the `id` a load needs (a repo id, or an opaque `ref:` handle for LM Studio and other folders), `model_id`, `source`, `model_format`, `task`, `partial` |
| `GET /api/inference/status` | `active_model`, `model_identifier`, `is_gguf`, `is_mlx`, `gguf_variant`, `context_length`, `native_context_length`, `max_context_length`, `supports_reasoning`, `reasoning_style`, `reasoning_always_on`, `reasoning_effort_levels`, `reasoning_budget`, `cache_type_kv`, `speculative_type`, `spec_drafter_kind`, `spec_fallback_reason`, `parallel_slots`, `gpu_layers`, `memory_warning`, `llama_cpp_installed_tag`, `loading[]`, `loaded[]` |
| `GET /api/models/gguf-variants?repo_id=<load id>&offline=true` | the quants on disk, each with `downloaded` and `partial`; 404 "No cached GGUF variants available while offline." when none; never contacts Hugging Face |
| `GET /v1/props` | llama-server props: `default_generation_settings.n_ctx`, `total_slots`, `chat_template`, `build_info` |

### 2.3 Text generation

Lifecycle:

- `POST /api/inference/load` with `{model_path, max_seq_length (0 = backend picks), gguf_variant,
  n_parallel (1..64, GGUF only), cache_type_kv, reasoning_budget, speculative_type, llama_extra_args[],
  load_request_id, force_reload}`. `model_path` is the id from `/api/models/local`.
- More load fields, read from the `LoadRequest` model of Unsloth Studio 2026.11.3 (installed on the RTX
  machine, `studio/backend/models/inference.py`) in phase 23. Each is optional, and a null or the default
  keeps Unsloth's or llama.cpp's own behaviour. Unsloth ignores fields it does not know, so older versions
  load as before. GGUF only unless noted:
  - `spec_draft_n_max` (1..16): tokens drafted per step for MTP, DSpark or DFlash, GGUF and MLX; unset
    means 2 on a GPU and 3 on a CPU or Mac. `spec_draft_cache_type`: the KV type of a separate draft
    model's context (default f16). `spec_draft_model` (MLX only, a cached drafter) is not used.
  - `mlx_kv_quant` (MLX only): `auto` (unquantized), `8`, `6`, `5`, `4`, `3`, `2`, or TurboQuant `tq-4`,
    `tq-3.5`, `tq-3`, `tq-2`. A quantized MLX cache turns MLX speculative decoding off (`kv_quant`).
  - `disable_vision`: load a model that has a projector (mmproj) as text-only. The offline quant listing
    `gguf-variants` says whether the model has one (`has_vision`).
  - `gpu_memory_mode` `auto` (Unsloth picks GPUs and caps the context to fit) or `manual`; in manual mode
    `gpu_layers` -1 hands placement to llama.cpp's `--fit`, 0 or more pins that many layers, and
    `n_cpu_moe` keeps that many MoE expert layers on the CPU.
  - `n_batch` and `n_ubatch` (1..65536; llama.cpp defaults 2048 and 512), `load_mode` (`auto`, `none`,
    `mmap`, `mlock`, `mmap+mlock`, `dio`), `ctx_checkpoints` (0..256, default 32), `cache_ram` (MiB, -1
    for no limit, 0 off, default 8192).
  - Not used: `tensor_parallel`, `tensor_split` and `gpu_ids` (multi-GPU), the managed vLLM and SGLang
    engines, `chat_template_override`, `trust_remote_code`, and the experimental MLX prefill switches.
  Status reads them back: `disable_vision`, `vision_disabled_by_user`, `mmproj_fallback_reason`
  (`cpu_offload` keeps vision on the CPU, the others mean text-only), `spec_draft_n_max`,
  `offloaded_layers` (what llama.cpp placed on the GPU, the only account of an auto placement),
  `n_cpu_moe`, `mlx_kv_quant`, and `requested_n_batch`, `requested_n_ubatch`, `requested_load_mode`,
  `requested_ctx_checkpoints`, `requested_cache_ram`, `requested_spec_draft_cache_type` and
  `requested_llama_extra_args`, each null when the load left llama.cpp's default. A version without a
  field leaves it out, which Model Duel keeps apart from a default. Model Duel sends only what applies to
  the model's format and keeps the rest at the defaults in its load record; a reload (after a slot change,
  or pre-flight's "Reload with N slots") reuses Model Duel's last load of that model, or else what the
  status shows.
  Blocks until loaded and returns `LoadResponse` with `status: loaded` or `already_loaded`, `model`,
  `is_gguf`, `context_length`, `memory_warning`. The load duration is itself a metric.
- A load or unload that runs past 15 s answers 200 at once and pads the body with a space every 20 s.
  A later failure then arrives in the body as `{"_deferred_error": {"status_code", "detail"}}`, so the
  status line alone proves nothing. Early errors keep their status: 400 "Invalid model identifier", 400
  for a non-chat model, 409 with a `gpu_busy` object, 409 "Model load cancelled", 500 "Failed to load
  GGUF model". A disconnect does not stop a load.
- A load of files that are not on disk starts a download, so the app offers only complete quants.
- `GET /api/inference/load-progress` gives `{phase: mmap | ready | null, bytes_loaded, bytes_total, fraction}`.
- `POST /api/inference/unload` with `{model_path, force_cancel_active}`, or with
  `cancel_load_request_id` to cancel one load in flight. Answers `{status: unloaded, model}`.

Inference: `POST /v1/chat/completions`. The app always sends every sampling field explicitly so server
defaults cannot differ between versions or machines:

```json
{
  "model": "<id from /v1/models>",
  "messages": [{"role": "user", "content": "..."}],
  "stream": true,
  "stream_options": {"include_usage": true},
  "temperature": 0, "top_p": 0.95, "top_k": 20, "min_p": 0.01, "repetition_penalty": 1.0,
  "max_tokens": 1024,
  "enable_thinking": true,
  "reasoning_effort": "medium",
  "seed": 42
}
```

`enable_thinking`, `reasoning_effort` and `cancel_id` are Unsloth extensions; `stop` is available.
With no model loaded the route answers 400 "No model loaded. Call POST /inference/load first."
Stream shape (SSE, `data:` lines), verified against Unsloth 2026.9.11 on two machines in phase 3:

- The response carries `Connection: close`, so every streamed run opens a new TCP connection and a
  keep-alive agent cannot help. The handshake is part of the client's time to first token.
- The first chunk carries only `delta.role`.
- `delta.content` for answer text; `delta.reasoning_content` for thinking. Unsloth canonicalises the
  `reasoning` alias to `reasoning_content`, and reasoning-only deltas carry `content: ""`.
- A model can skip its thinking block even with `enable_thinking: true`. Its reasoning then arrives as
  plain `content`, with no tags to split on. Seen once in three runs of a 2-bit quant; the run is flagged.
- `: keep-alive` comments fill quiet gaps, for example during a long prompt.
- A chunk with `choices: []` may carry `context_truncated` when the prompt was cut to fit the context.
  The run is flagged.
- An error after the headers arrives in band as `data: {"error": {"message", "type", "code"}}`,
  followed by `[DONE]`.
- Final chunk with `choices: []`, `usage {prompt_tokens, completion_tokens, total_tokens,
  prompt_tokens_details.cached_tokens}` and `timings {prompt_n, prompt_ms, prompt_per_second,
  predicted_n, predicted_ms, predicted_per_second, cache_n}`. llama-server shape; the MLX backend maps
  its stats onto the same shape. Only sent when `stream_options.include_usage` is true. `prompt_n`
  counts only the prompt tokens processed; the cached ones are in `cache_n`. With speculative decoding
  on, `timings` also carries `draft_n` and `draft_n_accepted`.
- Then `data: [DONE]`.
- Chunks with a top-level `type` (Unsloth tool frames) or without `choices` or `usage` are ignored. Tool
  frames are only sent when the request has the `X-Unsloth-Events` header.
- `usage.completion_tokens_details.reasoning_tokens` reads 0 even when the model thought, so thinking is
  measured by timing and characters, not by that field.

Cancelling: closing the connection stops generation. `POST /api/inference/cancel {"cancel_id"}` stops a
request by the id it was sent with and answers `{"cancelled": N}`. The app does both.

Server-side observation: `GET /api/inference/monitor` returns `entries[]` with `endpoint`, `model`,
`status`, `started_at`, `duration_ms`, `ttft_ms`, `prompt_tokens`, `completion_tokens`,
`prompt_tok_per_sec`, `tok_per_sec`, `decode_ms`, `stop_reason` and `prompt_preview`
(`"user: <prompt>"`, cut at 360 characters), plus `server_time` and a `queue` object
`{capacity, active, queued, free}`. `DELETE /api/inference/monitor` clears the caller's own entries. The
app takes the newest chat completion whose `prompt_preview` starts with its prompt and that finished within
60 s of `server_time`, and retries briefly because the row can trail the stream.

Behaviours that matter:

- Prompt cache. llama.cpp's `cache_prompt` is on by default. Any request with a fixed `seed` turns it
  off for that request (Unsloth sets `cache_prompt = false` for seeded requests). The MLX backend keeps a
  six-entry prompt cache regardless of seed. So `seed` is not a symmetric cache switch; see section 5.
- Admission control is on by default: requests beyond `n_parallel` slots queue FIFO instead of failing.
  Slots are fixed at load time.
- Idle auto-unload is off by default for chat models.
- One GPU owner at a time. Loading an image or video model in Unsloth evicts the chat model and vice versa.
- Auto-switch and auto-download of models named in `/v1` requests are off by default. The app loads models
  explicitly and never relies on them.
- Speculative decoding. GGUF loads take `speculative_type`: `auto` (DSpark or DFlash when the model ships a
  drafter, MTP on MTP GGUFs, ngram-mod for small models), `mtp`, `dspark`, `dflash`, `ngram`, `mtp+ngram`,
  `off`. The engaged method depends on the model, the llama.cpp build and the platform, so two machines can
  decode with different methods. The desktop app keeps its own global choice in browser storage, which API
  loads do not inherit, so the app always sends `speculative_type` and reads back `speculative_type`,
  `spec_drafter_kind` and `spec_fallback_reason` from status. In phase 3, models loaded in the desktop app
  with `auto` ran MTP on both machines: the RTX 3060 kept 0 of 64 drafted tokens, and the Radeon 780M kept
  202 of 336. Kept drafts arrive together, so gaps between chunks become uneven.
- Partial offload. Status reports a `memory_warning` when the weights do not fit and llama.cpp pages
  them from disk. Such a load is not a fair GPU comparison. `gpu_layers` is only the manual-mode
  request; in the default auto mode it reads -1 whatever landed on the GPU.
- Token counting. `POST /v1/chat/count_tokens` with the chat messages returns `input_tokens` from the
  loaded tokenizer. It answers 503 while a generation is running, so it is only used before a round.

### 2.4 and 2.5 Transcription and image generation

Removed in phase 28. The routes, as verified for phases 9 and 10, are in this file's history.

### 2.6 Telemetry

- `GET /api/train/hardware` returns `{available, backend, devices: [{index, gpu_utilization_pct,
  temperature_c, vram_used_gb, vram_total_gb, vram_utilization_pct, power_draw_w, power_limit_w,
  power_utilization_pct}]}`. NVIDIA via nvidia-smi, AMD via amd-smi or rocm-smi, Apple Silicon via
  IOReport (GPU energy) and SMC (temperature) with no sudo. The first Apple power sample is null because it
  needs a delta. `GET /api/train/hardware/visible` lists every visible GPU.
- `GET /api/system` gives `cpu.usage_percent`, `memory.percent_used`, `memory.available_gb`.
- Poll both at 2 Hz during a run, stamp on arrival, store samples with the run. Polling adds a little load
  on the machine under test, so it can be switched off for a clean run.
- Verified in phase 7 on the RTX 3060: the hardware route answers in about 77 ms, and its readings matched
  `nvidia-smi` exactly (GPU %, power to 0.01 W, temperature, VRAM). Polling at 2 Hz costs Unsloth about 0.1
  CPU core with its child processes (1.22 s of CPU per 10 s polled against 0.26 s idle); decode speed and
  time to first token showed no difference beyond run-to-run noise. As built, each sample is stamped at the
  middle of its request, on fresh connections (reused ones stall 40 ms), and the next poll starts only when
  the last one is done. The `backend` of the hardware route tells unified memory (`mps`, `mlx`) apart, where
  there is no VRAM to report.

### 2.7 Cloud reference models

Not Unsloth, but raced beside it on the Text tab. Contracts as documented by each provider and
checked on 2026-09-25; `shared/src/cloud.ts` holds them and the stand-in providers in `test-servers/src/cloud.ts`
copy them.

- **Participants.** A cloud participant is a machine record with `cloud: {provider, model}`: its key
  is `apiKey` and its API address `baseUrl` (https unless typed otherwise). The provider cannot change
  after it is saved, and a saved key is used only for its own provider. `model` is chosen from the
  provider's list and keeps what the model accepts: context window, output limit, `thinking`
  (`always`, `optional`, `none`), the style of thinking control, effort levels and sampling fields.
- **Model lists.** OpenAI `GET /v1/models` (Bearer key) lists ids only, so what a model accepts comes
  from its family, and embedding, moderation, audio, realtime, image and video ids are dropped.
  Anthropic `GET /v1/models?limit=1000` (`x-api-key`, `anthropic-version: 2023-06-01`, pages by
  `after_id`) gives display names, token limits and capabilities: thinking types (adaptive, enabled)
  and effort levels. Gemini `GET /v1beta/models?pageSize=1000` (`x-goog-api-key`, pages by
  `pageToken`) gives limits, generation methods and `thinking`; only `generateContent` models that are
  not TTS, live, image, embedding and similar are kept.
- **Requests.** OpenAI: `POST /v1/responses` with `stream`, `store: false`, `max_output_tokens`,
  `reasoning {effort, summary: auto}`; temperature and top-p only for non-reasoning models or effort
  `none`; no seed or top-k. `minimal` is only for the first GPT-5 models. Anthropic: `POST /v1/messages`
  with `max_tokens`, `thinking {type: adaptive, display: summarized}` or `{type: disabled}` (or
  `enabled` on older models, with a budget of 60 percent of Max tokens and at least 1024, sent only
  when Max tokens is above 1024), `output_config.effort`, and no sampling fields, which newer models refuse. Gemini:
  `POST /v1beta/models/{id}:streamGenerateContent?alt=sse` with `maxOutputTokens`,
  `thinkingConfig {includeThoughts, thinkingLevel}` on Gemini 3 (which cannot stop thinking) or
  `thinkingBudget` on 2.5, sampling only before Gemini 3, and the seed with cold prefill.
- **Effort.** With Thinking on, the level asked for, or the nearest one the model takes. With Thinking
  off, the lowest (`none`, `minimal` or `low`), so a model that always thinks thinks as little as it can.
- **Streams.** Each provider's events become Unsloth's: OpenAI `response.output_text.delta`,
  `response.reasoning_summary_text.delta`, `response.completed` or `response.incomplete` with usage;
  Anthropic `content_block_delta` (`thinking_delta`, `text_delta`), `message_delta` with the stop reason
  and usage, `message_stop`; Gemini chunks with `parts[].thought`, `finishReason` and `usageMetadata`,
  finished by the end of the stream. `max_output_tokens`, `max_tokens` and `MAX_TOKENS` become
  `length`. Errors in every shape become a run error in words: a refused key, rate limiting,
  overload.
- **Tokens.** Output tokens count what streamed: thinking a provider kept hidden is subtracted from
  its billed output, while summarised thinking counts in full. The decode speed is then approximate for
  summarised thinking, and the report says so. The provider's own usage, request id and OpenAI's
  `openai-processing-ms` are kept in the run's server details.
- **Everything else.** No status, probe, telemetry, energy, slots or cancel id; the run ends by closing
  the connection. Pre-flight errors when no model is chosen or Max tokens is above the model's output
  limit, and notes the thinking mismatch and that times include the internet and the provider's queue.

### 2.8 LM Studio machines

A machine can run LM Studio 0.4 or newer instead of Unsloth Studio (`server: lmstudio`, default port
1234). Checked against LM Studio's docs and a real 0.4.25 on 2026-09-26; `shared/src/lmstudio.ts`
holds the contract and `test-servers/src/lmstudio.ts` copies it.

- **Identify and list.** `GET /lmstudio-greeting` answers `{"lmstudio": true}` without a token.
  `GET /api/v1/models` lists every downloaded model: `key`, `display_name`, `type` (llm or embedding),
  `format` (gguf or mlx), `quantization.name`, `params_string`, `max_context_length`,
  `capabilities.reasoning.allowed_options` and `loaded_instances[]` with `id` and `config`
  (`context_length`, `parallel`, `flash_attention`, `eval_batch_size`, `offload_kv_cache_to_gpu`). A 404
  means LM Studio before 0.4. An optional bearer token.
- **Status.** The loaded chat model is read into Unsloth's `ModelStatus` (`server: lmstudio`, plus
  `lmstudio` details), so pre-flight, the report, provenance and the Results tab read both alike.
  Reasoning options give thinking support and effort levels; `parallel` gives the slots. KV cache
  type, GPU layers, speculative decoding and GPU memory mode are not reported and stay null.
- **Races.** `POST /api/v1/chat` with `model` (the loaded instance), `input`, `stream`, `store: false`,
  `max_output_tokens`, `temperature`, `top_p`, `top_k`, `min_p`, `repeat_penalty` and `reasoning`
  (off, on, or an effort the model allows). No seed and no `context_length`, which would reload.
  Named SSE events: `reasoning.delta` and `message.delta` carry text; `model_load.start` means LM
  Studio is loading a model just in time and fails the run; `error`; and `chat.end` with `stats`
  (`input_tokens`, `total_output_tokens`, `reasoning_output_tokens`, `tokens_per_second`,
  `time_to_first_token_seconds`, `model_load_time_seconds`). There is no stop reason: output at Max
  tokens counts as `length`. Closing the connection cancels.
- **Loading.** `POST /api/v1/models/load {model, context_length, flash_attention, parallel}` answers
  when loaded; `POST /api/v1/models/unload {instance_id}`. `parallel` is in the changelog (0.4.7) but
  not the docs.
- **Hardware.** LM Studio reports none. The probe borrows GPU, memory and system from the last probe
  of an Unsloth machine on the same host, and says so. No telemetry.
- **Pre-flight.** Exactly one chat model loaded; no token count; a warning when Unsloth and LM
  Studio race together; settings LM Studio does not report are compared among Unsloth machines only.

### 2.9 Ollama and OpenAI-compatible servers

Two more servers (phase 22), held in `shared/src/engines.ts` with stand-ins in
`test-servers/src/engines.ts`. `MACHINE_SERVERS` is `unsloth`, `lmstudio`, `ollama` and `openai-compatible`;
`otherServer` is true for all but Unsloth, which alone reports telemetry. Contracts from Ollama's
`docs/api.md`, llama.cpp's `tools/server/README.md` and vLLM's docs, read on 2026-10-21; neither has been
checked against a real machine yet.

- **Ollama** (default port 11434, no key unless a proxy asks for one). The probe reads
  `GET /api/version`, `/api/ps` (loaded: `name`, `size`, `size_vram`, `context_length` in newer
  versions, `expires_at`, `details.quantization_level`) and `/api/tags` (downloaded). A status read
  adds `POST /api/show` for the loaded model's `capabilities` (thinking, vision) and
  `<architecture>.context_length`. Races post `/api/chat` with `messages`, `stream`,
  `keep_alive: 30m`, `think` (true or false; a level for gpt-oss, which cannot stop thinking; left
  out for a model that cannot think, which Ollama refuses) and `options` (`num_predict`,
  `temperature`, `top_p`, `top_k`, `min_p`, `repeat_penalty`, `seed` for cold prefill). `num_ctx`
  is never sent: another value reloads the model. The answer is one JSON object per line
  (`NdjsonParser`, the SSE parser's byte-level reading with lines as messages), with
  `message.thinking` and `message.content`, and a last object with `done_reason` and durations in
  nanoseconds. `prompt_eval_count/duration` and `eval_count/duration` become llama.cpp's
  `timings`, which they mean the same as, so the server's decode and prompt speeds need nothing
  new. A `load_duration` over a second means Ollama loaded the model for this run: the run fails.
  Loading is `POST /api/generate {model, keep_alive: 30m}` without a prompt; unloading the same
  with `keep_alive: 0`. More than one loaded model, or a model partly on the CPU (`size_vram` under
  `size`), is a pre-flight error or warning.
- **OpenAI-compatible** (default port 8080, llama-server's; vLLM uses 8000; optional bearer key).
  The probe reads `GET /v1/models`, `/props` (llama-server: `default_generation_settings.n_ctx`,
  `total_slots`, `build_info`, `model_path`) and `/version` (vLLM). The software is llama.cpp when
  `/props` has a build, else named by the first model's `owned_by` (`llamacpp`, `vllm`, `sglang`).
  The first served model is raced. Races post `/v1/chat/completions` with standard fields,
  `stream_options.include_usage`, `top_k`, `min_p`, the repetition penalty as both
  `repeat_penalty` (llama-server) and `repetition_penalty` (vLLM), `seed` for cold prefill, and
  `chat_template_kwargs.enable_thinking`. The stream is Unsloth's: llama-server ends it with
  llama.cpp `timings`; vLLM and SGLang with token counts only, so their runs are timed by Model
  Duel alone. The quant comes from the model's file name. There is nothing to load or unload.
- **Everywhere else.** Every check that meant "not Unsloth" covers all three: hardware borrowed
  from a probed Unsloth machine on the same host, no telemetry, cancel by closing the connection,
  no admission queue, no token count before a race, unreported settings compared among Unsloth
  machines only, and a warning when machines run different servers. `serverName` names an
  OpenAI-compatible server by its software. Runs carry `server.source`, the server that reported
  their numbers. Results rows have a **Server version** column; result files and share records
  take the four values of `server`.

## 3. Architecture

- Controller: Node 22.19 or newer (undici 8 needs it), TypeScript 6.0, Fastify. Serves the SPA, drives every Unsloth instance, owns
  all timestamps, persists sessions under `./data/`. The browser never talks to the machines.
- Packaging: `npm start` on Node, or the same build in Docker (phase 20): a multi-stage image on the
  same Node version, and `docker-compose.yml` with every setting as an environment variable. Each
  server option has one, and the command line wins. In a container the controller binds 0.0.0.0
  and the published port decides who reaches it; `host.docker.internal` is the computer Docker
  runs on.
- Client: React, Vite, TypeScript, plain CSS. Dark theme, one accent colour per machine.
- Packages: `server/`, `client/`, `shared/` (types, metric math, SSE parser),
  `test-servers/` (stand-in servers for the tests), `fixtures/` (recorded streams), `data/`.
- Machine record: `{id, name, baseUrl, apiKey, notes, probe}`. Keys live in `data/machines.json`
  (mode 600) and are never written into session files or exports. The controller binds to loopback
  and refuses requests addressed to unknown host names, which blocks DNS rebinding. As built in phase 21:
  an optional password (`DUEL_PASSWORD`) guards every route but the health check behind an HttpOnly,
  SameSite=Strict session cookie signed with a secret in `data/auth.json`; every answer carries a strict
  Content-Security-Policy and framing, sniffing and referrer headers; a saved key goes only to the address
  it was saved with; and answers from machines are read with size limits, streams included. Since
  phase 22 a session token is `<expiry>.<random id>.<mac>`, and signing out records the id in
  `auth.json` (schema 2) until it expires, so a copied cookie stops working; the cookie is Secure
  when the request came over HTTPS, directly or through a proxy named by `DUEL_TRUST_PROXY`
  (Fastify's `trustProxy`). Sign-in failures count per address, an IPv6 address by its /64; past
  10,000 tracked addresses new ones wait, and past 100 failures from all addresses every check
  waits 2 s more. `UnslothClient` masks the machine's key in any answer that echoes it.
- Session record: `{id, workload, config, machines[], rounds[], provenance, telemetry, votes,
  schemaVersion}`. Sides are a list, not A and B. As built in phase 4, `data/sessions/<id>.json` holds
  `schemaVersion: 1`, `createdAt`, `finishedAt`, `state` (running, done, failed, cancelled or
  interrupted), `config` with the sampling sent, `machines[]` as they were at the time, `rounds[]` with
  `sendSkewMs` and one run per machine, `provenance[]` per machine (probe versions and GPUs, status
  before and after, the exact request body) and the event-loop lag. Each run keeps its raw events in a
  compact form, `[t, read, 'r' | 'c', text]` for tokens and `[t, read, event]` otherwise, with times
  from its own request, so metrics can be recomputed later. A file left `running` by a crash is marked
  interrupted at startup; unreadable files and files from a newer schema are skipped, not fatal, and
  so, since phase 22, are files that fail to migrate. Files are fsynced before they are renamed into
  place.
- A session's `workload` is always `text`. The start-up scan skips sessions saved for a removed workload
  (`REMOVED_WORKLOADS`) with one log line that counts them, and leaves their session, result and media
  files as they are.

### 3.1 Probe

`POST /api/machines/:id/probe` calls health, system, hardware, status, models, props and one hardware
telemetry read. It records which routes answered, versions and GPU inventory. The machine card shows the
result. Anything the probe found missing is greyed out in the UI instead of failing during a session.

## 4. Workloads

### 4.1 Text generation

Config: model per machine (dropdown from `/v1/models`, Load button per machine, context length request),
prompt preset or custom prompt, `max_tokens`, thinking on or off plus effort, rounds, warm-up, prefill mode
(warm or cold), sampling fields.

Presets: Short (one-line question); 8K and 32K built from a public-domain text (Mill's On Liberty from
Project Gutenberg) with a fixed instruction, the token count confirmed from `usage.prompt_tokens` after the
first run and displayed; a reasoning puzzle; a code task; and since 2.3 one large coding task, a
procedurally generated Three.js floating island, at two lengths (Island · medium, roughly 1,400 tokens,
and Island · large, roughly 4,800 tokens, `shared/src/islandPrompts.ts`) to compare prompt processing on a
medium and a long prompt for the same request. Their previews show the whole prompt. Since 2.4 a third
text, Island · day and night (roughly 1,800 tokens), is the coding test: the medium brief plus a day mode
and a night mode, each described closely enough to judge two answers side by side, with a Day button
(`id="mode-day"`) and a Night button (`id="mode-night"`) that the preview can press. A preset's text never
changes under its id; a new text gets a new id.

Per-run timestamps on the controller, monotonic, relative to the moment the request is handed to the
network, connection setup included (Unsloth closes streaming connections): `t_headers`, `t_first_token`
(any kind), `t_first_reasoning`, `t_first_answer`, `t_last_token`, `t_end`.

Metrics: TTFT (first token of any kind), time to first answer (perceived wait), thinking duration, decode
tok/s as `(N - 1) / (t_last - t_first)`, end-to-end tok/s, prefill tok/s from Unsloth's
`timings.prompt_per_second` (a client estimate `prompt_tokens / (TTFT - RTT)` only means something for
long prompts, since Unsloth spends about 20 ms before its clock starts), characters per second, inter-chunk latency (mean, median, p95, max, with
coalesced reads flagged), reasoning versus answer token estimates from delta counting, and the exact totals
from `usage`.

Server-reported, shown in a second column per machine: `timings.prompt_per_second`,
`predicted_per_second`, `prompt_ms`, `predicted_ms`, `cache_n`, and the monitor's `ttft_ms`. The gap
between client and server TTFT is network plus HTTP overhead: in phase 3 it was 20 ms when the app
ran on the same computer as Unsloth, all of it Unsloth's own request handling, and 50 to 71 ms over
Wi-Fi. Client and server decode speeds agreed within 0.3 percent on both machines.

Flags on a run: `context_truncated` seen; `cache_n > 0` or `cached_tokens > 0` (prefix cache hit);
coalesced-read ratio; `stop_reason = length` (hit `max_tokens`); thinking requested but none arrived on
its own; speculative decoding engaged (`draft_n > 0`); the loaded model changed during the run.

Throughput mode (built in phase 11): N identical requests per machine, sent in the same tick, each with
its own `cancel_id` (the round's id and its number). The first streams into the pane; each is measured
on its own. Aggregate tok/s is every finished request's output tokens over the time from the first
request sent to the last done, so prompt processing and slot waits count against it. Also the median
request speed, TTFT median and 95th percentile (nearest rank), and the admission queue read from the
monitor's `queue` every 250 ms: peak active, peak queued, and the time at least one request waited.
Energy covers the whole batch, and tokens per joule uses every request's tokens. Pre-flight takes the
slots from `parallel_slots` in the status, else `total_slots` in `/v1/props`; more requests than slots
is an error with a "reload with N slots" shortcut, unknown slots a warning, and a prompt plus Max
tokens over the context divided by the slots a warning, since llama.cpp may split the context. On
the RTX machine, with 4 slots and a 15,360-token context, `/v1/props` also reported `n_ctx` 15,360.
Sessions are schema version 8: `mode` and `concurrency` in the text config, `throughput` on each run.

### 4.2 and 4.3 Transcription and image generation

Removed in phase 28; `docs/phases/phase-09.md` and `docs/phases/phase-10.md` keep the records.

### 4.4 Telemetry and energy

Poll per section 2.6 during every run and for five seconds before and after as baseline. Derived: peak GPU
%, peak VRAM, mean power during decode, energy per run (trapezoid integral of power), tokens per joule.
Energy is labelled approximate: board power on NVIDIA, GPU rail on Apple. As built, the integral skips pairs
of samples more than 2 s apart or with a null reading, and a run whose power readings cover under half of it
gets no energy. On the RTX 3060 the integral came within 2 to 4 percent of mean power times duration, about
0.14 tokens per joule at 164 W.

## 5. Fairness and methodology

1. Identical request bodies except `model` and the machine's own key. Every sampling field explicit.
2. `max_tokens` always explicit and printed. It includes thinking tokens on these backends.
3. Thinking is an explicit switch (`enable_thinking`) plus `reasoning_effort` where the model uses it. Both
   appear in the report.
4. Warm-up: one short request per machine, discarded. It also opens the keep-alive socket.
5. Rounds: N (default 3). Median plus min, mean and stdev; every raw round kept.
6. Prefill mode. Warm: same prompt every round, no seed, cache allowed on both. Cold (default): a random
   nonce line is prepended to the user message each round and a fixed seed is sent, so llama.cpp's cache is
   off by the seed and MLX's cache is defeated by the nonce. `cache_n` and `cached_tokens` are shown either
   way, so a cache hit is always visible. Measured in phase 6 on the RTX machine with the 8K preset: cold
   rounds reported 0 cached tokens and took 15.3 to 15.7 s to the first token; warm rounds 2 and 3 reused
   7,543 of 7,547 prompt tokens and took 285 and 258 ms. As built, a run counts as a cache hit above 64
   cached tokens, so a chat template (about 30 tokens) never triggers the flag. The nonce line is the same
   in every round (only the nonce changes), and all machines in a round get the same nonce and the same
   `cancel_id`, so their bodies differ only in `model`.
7. Output-length confound: ratio headlines only on TTFT, tok/s, prompt processing and energy per token
   (characters per second left the headlines in v2.22: it measures the tokenizer as much as the machine).
   Since v2.22 a headline uses the machine's server's number (`SERVER_METRICS` in `shared/src/compare.ts`:
   `ttftServer`, `decodeServer`, `rtfServer`, `processingServer`) when every machine compared reports it,
   and Model Duel's measurement for all of them otherwise, so the network and the controller stay out
   of the headline and no machine's server number is set against another's measurement.
   Totals are shown next to token counts. Optional fixed-length mode: `max_tokens = N` with a prompt that
   always overruns it; `stop_reason` must be `length` on both sides or the round is flagged. As built it is
   a preset: a request for an essay of at least 3,000 words. Endless-counting prompts do not work: the model
   counted to ten and stopped, and asked to write out 5,000 numbers it declined after 56 tokens.
   Qwen3.8 27B finished the essay in 2,647 to 4,541 tokens (phase 20), so the preset binds only with
   `max_tokens` at about 2,000 or less; above that the rounds are flagged. Without it, a thinking
   model's output moves a lot between rounds, because the nonce changes the prompt and sampling runs
   hot: 148 to 2,126 tokens for one question at low effort on the RTX machine.
8. RTT: three round trips before each round, shown per machine. As built in phase 5 they are TCP handshakes
   to the Unsloth port, not `GET /api/health` on a keep-alive socket: Unsloth's HTTP answers on a reused
   connection stall for about 40 ms (Nagle's algorithm meeting delayed ACKs), measured with curl and undici
   alike, while a fresh connection answers in 2.5 ms and the handshake itself takes 0.15 ms on loopback.
   When the controller runs on one of the machines, that side has near-zero RTT; compare the
   server-reported columns first.
9. Sequencing: concurrent across machines by default; sequential ABBA mode when two endpoints resolve to
   the same host. Every machine's status is read first, then all requests are handed to the network in one
   synchronous loop. The spread of those moments is recorded as the send skew: under 1 ms on the mocks,
   1.1 ms between the two real machines.
10. Timeouts: idle (no bytes) and total, both configurable. Cancel aborts the upstream socket. Settle delay
    between rounds. A failed side never stops the other.
11. Context: request the same `max_seq_length` on both, read `context_length` back from status into the
    report, abort the round if `context_truncated` appears. As built, pre-flight has each machine count the
    exact prompt with `POST /v1/chat/count_tokens` (verified on Unsloth 2026.9.11: it answers
    `{input_tokens, model}`) and refuses a race whose prompt plus `max_tokens` does not fit a context. A
    `context_truncated` that still arrives stops the round and the session, because every later round would
    be cut the same way.
12. Provenance per session: Unsloth version, llama.cpp version, backend (GGUF or MLX), model id, quant,
    context length, `n_parallel`, speculative decoding method and drafter, KV cache type, GPU memory mode,
    GPU inventory, the `/api/system` snapshot, the exact request bodies, machine notes.
13. Self-checks: controller event-loop lag sampled during runs, coalesced-read ratio, admission queue state
    from the monitor. Rounds with lag over a threshold are flagged.
14. Winner gate: a winner is highlighted only when the per-round ranges do not overlap or the median gap
    exceeds ten percent; otherwise the scoreboard says tie. As built, the gap is the ratio of the two medians
    (more than 1.10), the leader is compared with the runner-up only, and ranges count only when both
    machines have at least five finished rounds (`RANGE_MIN_ROUNDS`; two until phase 25, when a
    simulation of two identical machines with 1 percent of noise showed a ranges win in 33 percent
    of 2-round races and 10 percent of 3-round ones, against under 1 percent with 5). Phase 5 measured the noise floor on the RTX machine at a
    decode-speed standard deviation of 1.6 percent of the median over five rounds, well inside the gate.
    Since phase 16 the plan's `statistic` (`median` by default, or `mean`) picks what the gate, the
    comparison, the scoreboard, the exports and the result file compare; a finished race can switch,
    and races without the field used the median. A race runs 1 to 100 rounds.
15. Decoding path: `speculative_type` is sent explicitly and identically at load, `off` by default for
    benchmarks; `auto` can be tested as a labelled variant. Pre-flight compares the engaged speculative
    method, KV cache type, backend (GGUF or MLX) and GPU memory mode across machines, and a
    `memory_warning` blocks the run. As built, differences of model, quant, backend, context length,
    speculative method, KV cache type and GPU memory mode are warnings the user must accept with "Race
    anyway". Phase 23 adds the drafted tokens per step to the speculative comparison, and the prompt
    batch and micro-batch sizes, which set how fast a long prompt is read; a machine that cannot race, a prompt that does not fit, a memory warning and thinking asked of
    a model that cannot think are errors.

## 6. Controller API (server to browser)

- Machines: `GET/POST/PUT/DELETE /api/machines`, `POST /api/machines/:id/probe`,
  `GET /api/machines/:id/models`, `GET /api/machines/:id/status`, `POST /api/machines/:id/load`
  `POST /api/machines/:id/unload`,
  `GET /api/machines/:id/telemetry` (SSE at 2 Hz).
- Sessions: `POST /api/sessions` with `{workload, config, machineIds[]}` returns the session (409 while
  another runs; one at a time); `GET /api/sessions/:id/stream` (SSE; the first event is a snapshot so a
  page reload resumes); `POST /api/sessions/:id/cancel`; `GET /api/sessions` (summaries, newest first);
  `GET /api/sessions/:id`; `DELETE /api/sessions/:id` (409 while running);
  `GET /api/sessions/:id/export.(json|csv|md)`; `POST /api/sessions/:id/vote`.
- Cloud models (phase 14): machines take `cloud: {provider, model}`; `POST /api/cloud/models
  {provider, apiKey?, baseUrl?, machineId?}` answers `{models}` from the provider, with a saved
  participant's key when `apiKey` is empty, or 502 with the provider's refusal in words. A cloud
  participant answers 400 to a probe and is left out of hosts, status and telemetry.
- `POST /api/sessions/:id/statistic {statistic: median | mean}` switches a finished race and rewrites
  its result file (phase 16). Session summaries carry `statistic`.
- Sharing (phase 17): `GET /api/share/settings` (address, masked token, public key, fingerprint,
  what was sent), `PUT /api/share/settings {token}` (since v2.21), `POST /api/share/preview
  {sessionId, machineId, options}` answering `{record, sha256, endpoint, notStandard}` (since v2.22),
  and `POST /api/share/send` with the
  same and the preview's `sha256`. Every non-GET request is refused with 403 when `Origin` names
  another host or `Sec-Fetch-Site` says `cross-site` or `same-site`.
- Results (phase 15): `GET /api/runs` answers `{runs}`, one row per machine per finished race,
  newest race first (section 7.2).
- `POST /api/machines/:id/reload-slots {slots}` loads the machine's chat model again with that many
  slots and its other settings, through the load manager, and answers 202 with the load job.
- SSE messages as built in phase 4: `snapshot {session}`, `delta {round, runs: [{machineId, state,
  reasoning, answer, live}]}` every 50 ms, `run {round, run}` when one machine finishes, and
  `finished {session}`. A snapshot and the deltas after it never repeat text: joining flushes pending
  text to the existing listeners first. The events below arrive with their phases.
- Planned SSE events: `session.started`, `prepare.progress {machine, phase, fraction}`, `round.started`,
  `run.token {machine, kind: reasoning | content, text, t_ms, coalesced}`,
  `run.telemetry {machine, sample}`,
  `run.finished {machine, metrics, serverSide, flags}`, `run.error`, `round.finished`,
  `session.finished {report}`.
- Forwarding to the browser is batched every 50 ms. Timestamps are taken on arrival before anything else.
- `GET /api/health` answers `{ok, app, version, mode, build}`. `mode` is `dev` behind the Vite dev server.
  `build` is the id of the page build the server found at startup, from the `build.json` Vite writes next
  to the page. The page compares it with its own id and asks for a restart when they differ, because a
  server left running through a rebuild serves the new page without its new routes.
- `GET /api/sessions/:id/preview/:runId` answers the HTML page in one run's answer, for a sandboxed frame
  (section 7, Code check): the page as written, with a reporting script first. `?download` answers the
  page alone as a file. 404 when the run has no page.
- An unknown `/api/` route answers 404 `{"error": "no_route"}`. The page reads that, and the bare
  "Not found." of servers before phase 3, as a server older than the page.

## 7. UI

Tabs: MACHINES, MODELS, TEXT, SUITES, RESULTS. Top bar: preset chips, rounds, START and CANCEL. One pane per
machine: name, model line, telemetry chips (GPU %, power W, CPU %, RAM, temperature), big live numbers
(first token, tok/s, elapsed), streamed text with the thinking block (expanded while thinking, collapsed
once the answer starts). Below the panes: scoreboard sentences with ratios and the confidence gate; race
chart (cumulative tokens against time, both machines overlaid, reasoning in a lighter shade); comparison
table with client and server columns; per-round table; telemetry chart overlaying power on token rate;
results log (history, reloadable); blind-vote control that hides machine names until a vote is cast; export
buttons. As built in phase 8: the comparison, round and setup tables are shared table models that the page,
the CSV and the Markdown all render, so the three cannot disagree; each run keeps a token timeline of at
most 400 points for the chart; the blind vote shows only the answers, sides shuffled per round, records
`{round, left, right, choice}` in the session, and the tally counts per pair of model-and-quant labels
across sessions; charts use uPlot. Machine setup screen: cards with base URL, API key, name, notes, a Probe
button showing versions, GPU and engines, model dropdowns with Load buttons and load progress.

Remembered settings (phase 23). The Load dialog keeps each model's last load settings and quant, and the
last load's settings for a model never loaded, in the browser's storage (at most 40 models); it opens on
the last model loaded. The Text tab keeps its whole form (machines, prompt and preset, Max tokens,
thinking and effort, prefill, mode, requests at once, sampling and the plan) the same way, as it changes.
Max tokens is kept per prompt and thinking setting, and only where the user typed one: every other
prompt shows its default from `SUGGESTED_MAX_TOKENS` in `shared/src/presets.ts` (phase 24), sized to
the answer the prompt asks for, so a page of code is not cut off at the 2,048 a short answer needs.
Both have Reset to defaults. Browser storage is per browser and origin: a viewer whose storage is off or
cleared gets the defaults, and nothing is shared between browsers. Server-side storage was not used, so
browser tests, which share one server, cannot leak settings into each other.

Code check (phase 24). Under a finished text round whose answers hold code, the Text tab shows what a
static read of each answer finds (`shared/src/codeCheck.ts`), one column per machine. The code is the
longest HTML document in the answer, fenced or not, or else every fenced block. Delivery asks whether a
whole file arrived: one document, complete (closing tag, closed fence, not stopped at Max tokens),
brackets, strings and comments that close, scripts that parse (each inline script of a page, and
plain JavaScript blocks, read with acorn as a module or a classic script; the first syntax error is
named with its line, and since such a script never starts, Delivery then scores zero), no placeholders (TODO, "rest of the code"), nothing loaded
from the network beyond what the task allows. Craft asks how it is written: comments, the longest
function (over 120 lines is a Check, over 250 a Fail), brace nesting (over 7, over 10), the longest line
(over 160, over 400), repeated long lines (over 10%, over 25%), `var`, and leftovers (console.log and
debugger a Check; eval and document.write a Fail). For the island presets a third part lists 19 parts of
the brief, 21 for the coding test, and whether the code, comments left out, mentions each; a mention is
not proof that the part works, and the page says so. Score: a Pass counts 1, a Check 0.5, a Fail 0; the
parts weigh 40% delivery, 25% craft, 35% brief, or 60% and 40% with no brief. The score is worked out in
the browser from the stored answer and is in no file, export or sent run.

The pages run only when asked. Each is a frame with `sandbox="allow-scripts allow-pointer-lock"`, loaded
from the preview route, whose own Content-Security-Policy repeats the sandbox (so the page has an origin
of its own even opened in a tab, holds no cookie and cannot read the app), allows inline scripts and
modules from jsDelivr, unpkg, esm.sh, cdnjs, jspm and Skypack, and allows no connection to anything
else, this server included; only the app may frame it. The app's own policy is unchanged: model code
never runs in the app's origin. The script put first in the page counts uncaught errors, failed loads,
blocked requests, console.error and console.warn, and animation frames, and posts them to the tab once a
second; the tab accepts messages only from its own frames and clamps every field. Day and Night post a
message to every frame, and the script clicks `#mode-day` or `#mode-night`, or a button whose text starts
with the word; a page with neither is named. Frames per second is this browser's, with every page sharing
one graphics card, so it compares pages on one screen and is not a benchmark.

### 7.1 Result files

Every finished race is also written as a result file in `data/results/`, in a public, versioned format meant
for sharing (`format: "model-duel-result"`, `formatVersion: 1`), separate from the session file so that the
app's own storage can change freely. It holds the settings, the machines' hardware, software, model state,
exact request and setup table, every round and run with a uniform `metrics` map keyed by
`metricDefinitions`, the measured details, telemetry, token timelines and raw events, the statistics, the
scoreboard and the votes. Keys and tokens never enter it; machine addresses and notes are left out, and
local paths and network addresses in messages and settings are replaced. A SHA-256 over the file's canonical
JSON (sorted keys, no spaces) detects damaged or edited copies; it is not a signature. The format, its
privacy rules and its versioning are described in `docs/result-format.md`, with a JSON Schema generated from
the zod definition in `shared/src/result.ts`. Built in phase 13.

### 7.2 Results tab

A RESULTS tab lists every machine's run in every finished race, one row each, built by `deviceRuns` in
`shared/src/runs.ts` from the session's provenance and `sessionStats`, so its numbers are the report's
medians. A row holds the hardware from the probe taken with the race (GPU names and memory added up,
platform, RAM, system, versions); the model, quant and engine that ran; the context, KV cache type, GPU
layers, slots, speculative decoding and GPU memory mode; the prompt, prompt tokens, prefill, thinking and
Max tokens; every metric's median and average; the metrics it won in its race; and its state (`done`,
`partial`, `failed`, `cancelled`, `interrupted`). Unsloth reports the KV cache's type, not its size.

The server builds a race's rows once and keeps them until the race is saved again or deleted. The
page picks a workload (each has its own metric columns; "all" shows one headline metric), filters
by search and by lists of the values present, each counted under the other filters, sorts by any
column, stars the best value of each metric among the rows shown, lets the viewer pick columns per
workload (kept in the browser), and downloads the rows shown as CSV with raw values. Column
definitions, shared by the page and the CSV, are `runColumns` in the same module.

**Comparing runs and a machine's history (phase 22).** Ticking 2 to 6 rows of one kind compares
them side by side; **History** follows one machine, model, quant and engine over time.

- **Where the logic lives.** `shared/src/comparison.ts` builds a comparison from Results rows
  (`compareRuns`), checks what can be compared (`cannotCompare`, 2 to 6 runs of one kind), finds
  what the runs were asked differently (`requestDifferences`, `likeForLikeNote`), works out ratios
  (`ratioTo`, `ratioText`, with words per unit from `ratioWords`) and reads and writes the hash
  (`resultsLink`, `parseResultsLink`). `shared/src/history.ts` picks a history's runs
  (`inHistoryOf`, `runHistory`), builds one series per headline number with the source of each
  point, sets the latest against the best, and finds and numbers the changes between consecutive
  runs (`runChanges`, `marks` with each change's effect). Both are tested in `shared/test`; the
  client only draws them.
- **One definition of a setting.** Setup rows and changes reuse the Results table's columns
  (`runColumns`), so a value reads the same in the table, the comparison and the history, and
  "default" KV cache or "auto" GPU layers need no second formatter. Differences compare the
  column's raw value, except the prompt, which compares the whole prompt text, so two custom
  prompts that start alike still differ.
- **Server numbers.** The comparison keeps the servers' and Model Duel's numbers in separate rows,
  so no cell sets one against the other. The history's chart shows the server's number where the
  run has it, as asked, and marks each point's source by shape; the latest-against-best line and
  each change's effect compare only numbers of the same source, by the headlines' rule.
- **The address is the state.** The comparison and the history are opened by the hash, so Back
  closes them, a link opens them, and opening a history keeps the comparison. The ticked runs are
  page state; a comparison opened from a link ticks its runs.
- **Speed with hundreds of rows.** The table's filtering, sorting, facets and best values are
  memoized, and each row is a memoized component with stable callbacks, so ticking a box draws one
  row again. The history scans the runs once per change of its filter.
- **Charts.** The history uses the existing uPlot `Chart` component: evenly spaced points in race
  order, so many runs on one day stay readable, a y axis from zero, so noise does not look like a
  collapse, change marks drawn in a `draw` hook, and a tooltip in uPlot's overlay. No new
  dependency.
- **Left out.** The comparison and history do not pick their own median or average; they follow
  the page. Failed and cancelled runs have no point in a history. LM Studio versions are not
  recorded by Model Duel, so they cannot be marked. The history's filter toggles are not part of
  the link.

### 7.3 Sending runs to a results service

Mani plans a public service that collects runs from anyone. Each Results row has a **Send** button that
sends that run, after a dialog shows the record exactly as it will go; the server builds, checks, signs and
sends it, and the browser supplies only which run, two options (a display name, and whether to include a
custom prompt) and the preview's checksum, so nothing but the previewed record can leave. The format is
`model-duel-run` version 1 (`shared/src/share.ts`, JSON Schema in `docs/share-format.schema.json`): race,
machine, model and settings as in the Results row, every metric with its per-round values, and a submission
id stable per sender, race and machine. It holds no keys, machine names, addresses, notes, answers,
thinking, file names or paths, the OS as family and version only, and strings are cleaned of control and
direction characters and redacted like result files. The envelope adds the SHA-256 of the record's canonical
JSON and an Ed25519 signature over the same bytes, with a key pair made per installation and kept in
`data/share.json` (mode 600) with the address and optional bearer token. The address must be https (http
only to loopback, for testing) without credentials; sends time out after 20 seconds, follow no redirects,
read at most 64 KB of the answer and use only a checked `id`, a `url` on the service's host and a short
plain-text `message`. `docs/share-api.md` is the contract and the security checklist for the service;
`test-servers/src/share.ts` is a working reference. After phase 21 the service became LLM Bench, a separate
project at `https://llm-bench.selfhostapps.com`, and at Mani's request the only one: records go to
`SHARE_SERVICE_ENDPOINT` and nowhere else, the settings hold just its token, and a token an earlier version
saved for another service is dropped. LLM Bench needs the token, so Model Duel refuses to send without one,
and it shows runs without names, so records always carry a null display name. Since v2.22 only runs with a
standard prompt can be sent (`standardPrompt` in `shared/src/share.ts`): a text preset. `settings.prompt`
names it and `settings.promptText` carries its public text (null for the 8K and 32K presets); `POST
/api/share/send` answers 409 `not_standard` for anything else, and the preview says why. The "include my
prompt" option is gone.

16. Standard conditions (phase 25, `shared/src/standard.ts`, version 1). A standard test is a
    standard prompt with: the Max tokens of `SUGGESTED_MAX_TOKENS` for its thinking setting, the
    default sampling, cold prefill, a warm-up and at least 3 rounds. Thinking, effort, mode and
    order are settings of a test. `standardDeviations(config, plan)` lists how a race differs, from
    what it was asked for, so nothing is stored and earlier races are judged the same way; the
    race's report and the Results tab's `standard` column show it. The conditions follow what the
    tools in use agree on: a fixed workload shape (llama-bench's 512 prompt and 128 generated
    tokens, Artificial Analysis's 1k, 10k and 100k input tokens, MLPerf's fixed dataset),
    repetitions with their spread, and stated definitions, since GenAI-Perf and LLMPerf differ on
    inter-token latency and on the window of tokens per second. Decode speed here is the inverse
    of GenAI-Perf's inter-token latency, `(N - 1) / (t_last - t_first)`; end-to-end speed is
    Artificial Analysis's output speed. A cell's spread adds the coefficient of variation
    (`variation`, standard deviation over the mean), and above `NOISY_CV` (5 percent) the word
    "noisy". Conditions never change under a version.

    Version 2 (phase 26) adds the load, judged per machine by `loadDeviations(status)` from the
    status read just before the race (`provenance.statusBefore`), so old races are judged too:
    speculative decoding off (`speculativeOn`, a fallback counts as off, and drafted tokens in a
    run's timings count as on: `machineLoadDeviations`), no layers off the GPU (`offloadedLayers`, else a non-negative
    `gpuLayers`, against `totalLayers`), no CPU expert layers, Ollama's whole model in VRAM, no
    batch or micro-batch size and no extra llama-server arguments. Only reported fields count, so
    LM Studio, vLLM and SGLang runs are judged on the request alone. `runStandardDeviations` joins
    both lists for a Results row; result files carry `machines[].standard` = `{version, met,
    deviations}` with paths redacted (optional, so `formatVersion` stays 1). With telemetry on and
    a pause of at least 1.5 s, a round is flagged `busy` when the median GPU use read between
    half a second into the pause and the request is 25 percent or more (`busyFlags`). A server test
    holds a hash of every standard prompt's text, so a change under an id fails it. The KV cache
    is a setting of the test, as thinking is (Mani's choice, 2026-12-20, since a q4_0 cache is
    how his 27B models fit): `kvCacheSetting(status)` (null for unset or f16) goes beside the
    verdict in result files (`standard.kvCache`), the race note names a quantized one, History
    has `sameKvCache` (on by default, `kvCacheKey` folds f16 into the default), and a scorecard
    is `comparable` only with one KV cache over its races (`ScorecardRow.kvCache`).

17. Graded packs (phase 27, `shared/src/packs.ts`, `server/src/packs.ts`, `server/src/grader.ts`).
    `humaneval` (164 problems) and `humaneval-quick` (`HUMANEVAL_QUICK`, every fourth from 0, 41)
    are presets whose race has a round per problem: `SessionManager.start` sets `plan.rounds` to
    the pack's size and `roundConfig` puts the round's problem into `config.prompt`, as
    `codePrompt` (EvalPlus's chat instruction). Latency mode only (`textConfigSchema`). When a
    round ends, before the settle pause, `judgeRound` keeps each done run's `codeCheck` (the code
    check's score, for any answer with code) and, for a pack, its `grade` from `gradeAnswer`:
    `gradingProgram` takes the last Python block that defines the entry point (else the last
    Python block, else a bare `def`), adds the problem's import lines and, for a body, its
    signature, and splits into `setup` and `check`. `CodeGrader` sends them, one at a time, to
    `server/grader/sandbox.mjs` in a child process: `node --permission --allow-fs-read=<pyodide>/*
    --allow-fs-read=<script> --disallow-code-generation-from-strings`, `env: {}`; Pyodide's
    `process.binding('constants')` is shimmed, `js` and `pyodide_js` unregistered, network and
    process globals deleted, and builtins and `sys.modules` restored after each job. A raise in
    `setup` is `error`, in `check` `fail`; 10 s kills and restarts the sandbox (`timeout`); a
    sandbox that cannot start gives `unavailable`, which `counted: false` keeps out of the rate.
    The `pass` metric (`passFail`) is 100 or 0 a run, summed up by its mean whatever the plan's
    statistic, and judged by `pairedGate` (exact McNemar, p < 0.05, reason `test`) instead of the
    noise gate; `optional` metrics (`pass`, `codeScore`) are left out of a race with no values, out
    of suites without a pack, and out of LLM Bench records. `packSummary` gives pass@1 with a
    Wilson interval per machine and the paired split. LLM Bench is not sent pack races.

18. Skill packs and the scorecard (phase 28). A pack is a list of `PackItem` (`server/src/packs.ts`):
    id, prompt, `AnswerKey` and a reference reply. Keys are `code` (hidden tests in the sandbox),
    `answer` (`finalAnswer` reads the last `ANSWER:` line, `answerMatches` forgives units and
    separators), `rules` (`brokenRules`) and `verdict` (`parseVerdict`, `findingProblem`). The
    Scorecard's five skills are `CORE_PACKS`: `reasoning` 40, `instructions` 30, `code-hard` 20, `security` 30,
    `recall` 20. Their content is in `server/src/presets/packs`; reasoning and recall are generated
    from fixed seeds. `presets-frozen.test.ts` holds a hash of every prompt and key, and
    `pack-keys.test.ts` runs every reference reply through the real grader. A pack round has no
    nonce line, and `roundFlags` flags its cache use only above half of the prompt, since a pack's
    problems share their first words. The `code` preset is graded too (`CODE_TASK`), with a
    stand-in `pytest` in the sandbox, where an answer now runs as a module named `answer`, so its
    `__main__` block does not run. `STANDARD_VERSION` 3 adds `standardSampling`: temperature 0 for
    packs without thinking.

19. Twelve more skills (phase 29), 20 problems each: `maths`, `physics`, `intuition`, `science`,
    `patterns`, `tricks`, `spatial`, `planning`, `honesty`, `tools`, `bugfix`, `languages`. `SKILLS`
    lists all 17, and the Deep suites race them all. New keys: `measure` (`measureMatches`, 2
    percent, the unit optional but never another), `plan` (`planProblem` carries the plan out;
    `shortestPlan` finds the reference and the limit) and `call` (`finalCall`, `callProblem`). An
    `answer` key may `accept` other wordings, and `honesty` grades carry the mistakes `made-up` and
    `held-back`. A pattern puzzle is kept only if every rule or pair of rules that fits its
    examples gives the same answer. Every `bugfix` problem is right code with one replaced piece,
    and a test proves the hidden tests fail it.

20. The page check (phase 30, `shared/src/pageCheck.ts`). `?check` on the preview route serves the page
    with `PAGE_CHECK_SOURCE` added to the shim: it keeps WebGL buffers readable, shrinks every canvas
    to 96 by 60 cells and measures colours, change over 2 s, and brightness by day and by night,
    pressing the page's own controls. `parsePageReport` trusts none of it; the client posts the
    measurements to `POST /api/sessions/:id/page-check/:runId`, and `judgePage` scores them there
    (`run.pageCheck`, metric `pageScore`). No verdict is kept when the CDN is out of reach, the
    canvas cannot be read (WebGPU), or the page does not answer in 100 s. A change to a measurement or a
    threshold needs a new `PAGE_CHECK_VERSION`. A `Vote` with `pages` was cast on running pages.

### 7.4 Benchmark suites

Since phase 25 a suite request has `standardMaxTokens` (false in earlier files): with it, each race
takes `suggestedMaxTokens(preset, thinking)` and `maxTokens` is not an axis, so a suite is prompts
by thinking settings; without it, at least one Max tokens value is needed, as before. The page
starts with it on. `STANDARD_SUITES` (Scorecard and Deep, each also with thinking, Speed, HumanEval, Coding
tasks; other sets before 3.0) are sets of prompts and thinking
settings that fill the form at the standard conditions; they are not stored, and a suite started
from one is an ordinary suite. `suiteIndex(suite)` sums a finished suite of two or more machines
up: for each headline metric with a better direction, each race where every machine has a number
above zero gives each machine the ratio of its number to the best machine's (the reciprocal for a
lower-is-better metric), and the index is the geometric mean of a machine's ratios, times 100. The
geometric mean is the only mean of normalised numbers whose ranking does not depend on the
reference machine, which is why SPEC uses it. `suiteIndexCsv` exports it.

The index moves when a machine joins or leaves, so `scorecards(suite)` (`shared/src/scorecard.ts`,
since phase 28, in place of phase 26's `suiteScore`, which averaged unlike prompts per metric)
scores each machine on its own, once per thinking setting. Quality is the mean of the skills' pass
rates, with a 95% margin from the skills' variances (each with two passes and two failures added,
so 20 of 20 is not taken for certain). Speed is `100 * sqrt(write / 30 * read / 500)`, where `write`
is the geometric mean of decode speed over `fixed-length`, `speed-4k` and `speed-16k`, and `read`
that of 4,000 and 16,000 over their time to first token. The reference numbers are fixed for good:
changing them would move every past score. They are not blended into one score; `perMinute` and
`perWattHour` (right answers over time and energy) join them with a unit. The quality verdict is
`mcnemarP` over all shared problems, the speed verdict the noise gate's 10 percent.
`SuiteMachineResult` keeps, since 3.0, `graded` (`answers` as a string of 1, 0 and -, `ms`,
`joules`), `model`, `quant` and `standardVersion`, so a scorecard needs only the suite's file.
A row is `comparable` when `standardSuiteOf(settings)` names a standard suite (the same prompts and
thinking settings as one of `STANDARD_SUITES` in any order, `standardMaxTokens`, latency, cold
prefill, a warm-up, at least 3 rounds, medians), every race finished for the machine, was graded
whole and had an empty `standardDiff` under the current `STANDARD_VERSION`, and the model and KV
cache stayed the same; `why` lists what fails. `SuiteSummary.board` holds the comparable rows, and
`board()` sorts those of every suite for the Suites tab. A pass rate is left out of the index, since
0 has no ratio.


A suite queues a matrix of text races and runs them unattended, one after another. Its axes are
one or more standard presets (`SUITE_PRESET_IDS` in `shared/src/suite.ts`: every preset but
`custom`), one or more thinking settings (`{thinking, reasoningEffort}`: off, on at the model's
default, or on at a level) and one or more Max tokens values. The machines, the run plan, the mode
and concurrency, the prefill and whether to accept pre-flight warnings are fixed for the suite, and
sampling is `DEFAULT_SAMPLING`. `suiteRequestSchema` validates the request with the text config's
own limits (`maxTokensSchema`, `concurrencySchema`, `machineIdsSchema`), refuses repeated values and
caps the product at `MAX_SUITE_RACES` (50), saying how many it would be. `expandSuite` orders the
races prompt by prompt, then by thinking setting, then by Max tokens, and `comboRequest` turns each
into the request `POST /api/sessions` takes, with the preset's prompt filled in by the server.

Every race now starts through `RaceStarter` (`server/src/races.ts`), the one race slot: the
machine check, the busy check (a race running or in pre-flight), pre-flight and its refusals are
the same for a tab and a suite. A suite claims the slot when it starts, if no race or other suite
has it, and holds it until it ends; meanwhile only races carrying its id start, and anything else
answers 409 `suite_running`. A suite asked for while a race runs answers 409 `busy`. The checks and
the claim run without an await between them, so a race and a suite asked for at the same moment
cannot both start.

`SuiteManager` (`server/src/suites.ts`) runs the races in order. A refusal (pre-flight errors,
warnings without `acknowledgeWarnings`, a machine deleted since) makes the race `skipped` with the
refusal's message and pre-flight's errors and warnings; a race whose session ends `failed` is
`failed`; either way the next race starts. When a race ends, `suiteResults` keeps each machine's
state, rounds and headline numbers in the suite: for each metric of `headlineMetrics(kind)`, the
row `headlineRows` picks, so the servers' number (`SERVER_METRICS`) where every machine reported
it and Model Duel's for all otherwise, summed up by the race's own statistic, with `source`
`server`, `measured`, or null for a metric with one kind. The suite keeps this snapshot rather than
reading the sessions again, so it still shows after a race is deleted or switched to averages.
`suiteColumns`, `suiteRows` and `suiteCsv` build the page's table and the CSV from the same column
definitions; the CSV adds a "from" column after each metric with a server and a measured kind.

Cancel sets the suite cancelled and cancels the race in progress through
`SessionManager.cancel`, so the machines stop generating; a race that pre-flight was still checking
is cancelled the moment it starts. Races not yet started become `cancelled`. On shutdown the
manager starts no more races and does not write the suite again, so its file still says
`running`; `SuiteStore.init` marks such a suite `interrupted` at the next start, its running race
`interrupted` ("Model Duel stopped during this race") and the races after it `interrupted`
("before this race started"). Nothing resumes by itself.

Suites are `data/suites/<id>.json`, schema version 1: `{schemaVersion, id, createdAt, finishedAt,
state, error, machines: [{id, name, color}], settings, races: [{index, combo, state, sessionId,
startedAt, finishedAt, error, issues, results}]}`, with suite states `running | done | cancelled |
failed | interrupted` and race states `queued | running | done | failed | skipped | cancelled |
interrupted`. They are written atomically with `writeFileAtomic` (mode 600, directory 700), ids are
checked against the UUID pattern before a path is built, and files that are not suites, or come
from a newer version, are skipped with a warning. The races themselves are ordinary sessions and
result files.

API, behind the same sign-in and cross-site checks as every route: `POST /api/suites` (201 with
the suite; 400 for a bad request, 404 for an unknown machine, 409 `suite_running` or `busy`),
`GET /api/suites` (`{suites}`: summaries newest first, with a count of races per state),
`GET /api/suites/:id`, `POST /api/suites/:id/cancel` (the suite as it ended) and
`DELETE /api/suites/:id` (204; the suite's file only, never its races; 409 while it runs). An id
that is not a UUID answers 404 like an unknown one. The **Suites** tab (`#/suites`, `#/suites/<id>`)
reads a running suite every 2 seconds rather than streaming it: a suite changes once per race, and
each race has its own stream on the Text tab.

## 8. Timing discipline

Phase 25 sweep, what changed here and in section 3. A file write that fails removes its temporary file. A
model load checks again for a load or a race after reading the model list, and LM Studio and Ollama loads
count as loads for a race about to start. Deleting a race waits for a vote or a change of statistic still
being saved. A machine cannot be deleted while a race or a load uses it (409 `busy`). An event stream whose
reader stopped reading is closed at 16 MB unsent (`STREAM_BACKLOG_BYTES`); signing out ends the open
streams; the page opens the telemetry stream again after an answer that was not a stream. Result files for
earlier races go on after one that cannot be read. Public result files redact the non-token raw events, home
folders with spaces, more providers' keys and bearer tokens. Known and left: decode speed assumes one token
per chunk, so a server that batches tokens reads fast unless it reports its own speed; the Results index and
a running race's export read large files on the event loop.


`performance.now()` only. Stamp first in the data handler, then parse. Parse SSE events, not raw reads, and
mark events from the same read as coalesced. Each run gets its own connection, because Unsloth answers
streams with `Connection: close`; its headers and body timeouts are the run's idle timeout. An event-loop
delay histogram runs during every run, and the result warns above 50 ms. TTFB is recorded but labelled
diagnostic, since servers flush headers at different moments. Measure with the production build, not the
dev server; the dev server shows a banner. The production build in Docker measures the same as on
the host within noise (phase 20 record).

Since phase 22, nothing large is copied or written while tokens arrive. Reading or joining a
running race copies its public view, with raw events already dropped (copying the raw events of a
100-round race took seconds). A race keeps at most `RAW_EVENT_BUDGET` (about 64 MB) of raw events;
later runs keep their measurements and the number of events left out (`raw.omitted`), so no
machine can make a race too large to save (V8's string limit is about 537 M characters).
Finished races stay in memory as public views only. Result files and exports are indented only
under 4 MB. Writing missing result files at startup waits while a race runs, and reads only those
races. Large JSON answers are gzipped on the thread pool. Telemetry is attached after every round
and saved with it, so the three-hour sample buffer no longer limits a race, and a crash keeps the
readings of saved rounds. Shutdown (SIGTERM) stops the suite, cancels and saves the races in
Fastify's `preClose`, ends the live streams, and
exits after 20 seconds at the latest; Compose allows 30.

## 9. Test servers

`test-servers/` holds stand-ins that only the automated tests start; they are never built, shipped or
started by the app, and there is no demo mode (phase 21). The stand-in Unsloth implements the routes in
section 2 with configurable startup delay, per-token latency, jitter, a reasoning phase of N tokens, usage
and timings in the final chunk, `context_truncated` injection, stalls, dropped connections, in-band error
frames, tool frames, keep-alive comments, thinking sent as answer text, monitor rows and cancel by id, loads
that refuse models not on disk, request slots with a first-in, first-out admission queue and a slowdown per
busy slot, and telemetry that ramps during runs. It can also replay recorded fixtures with their original
timing. `test-servers/src/cloud.ts` is a stand-in OpenAI, Anthropic or Gemini API: model lists with models
to leave out, streaming in each provider's events, usage, key checks, and each provider's error body on
demand. `e2e/serve.ts` starts them for the browser tests. The smoke tests in `smoke/` check a real install
and use none of them.

## 10. Recorder

`npm run record -- --machine <name> --effort low` saves the raw stream with the arrival time of every
network read, the request body, the metrics and the monitor row into `fixtures/streams/`, without the key.
It builds the test fixtures and is the first thing to run against a new Unsloth version. Phase 3 records
text with a custom prompt.

## 11. Tests and acceptance

- Unit: SSE parser fuzzed by splitting fixtures at every byte offset, including inside multibyte
  characters; adapter on fixtures (GGUF, MLX, thinking, `context_truncated`, tool frame ignored); metric
  math with an injected clock; aggregation; CSV and Markdown export equal the table.
- Integration on two mocks: one side timing out, cancel mid-stream, reload mid-session resumes.
- Acceptance on the real machines: probe passes; a text session with a thinking model shows the thinking
  block and a report with client and server columns.

## 12. Phases

The build order lives in ROADMAP.md: twenty phases in six milestones, each phase ending in a complete,
testable app.

## 13. Open questions

1. Which models exactly, and are the same GGUF quant files present on both machines? On a Mac, GGUF
   (llama.cpp on Metal) and MLX give different numbers and different cache behaviour; pick one backend for
   the comparison.
2 to 4. About speech and image models, removed in phase 28.
5. Unsloth version on each machine (About screen), so the probe result can be checked against it.

## 14. Non-goals

No user accounts or roles (one optional password for the whole app, phase 21), no multi-user, no servers besides Unsloth Studio and LM Studio (section 2.8), no
cloud models except as text references (section 2.7), no
video encode benchmark (built in phase 12, removed in phase 19), no transcription or image generation
(built in phases 9 and 10, removed in phase 28), no model downloads, no training, no
i18n.

## 15. Definition of done

`npm install && npm run dev` serves the app. Add two machines with URL and key; the probe is green; load a
model on each; run a text session with a thinking model; watch both streams with thinking blocks and
telemetry; get the report with client and server columns, scoreboard, race chart and exports. The README
covers Unsloth setup: LAN access, API key, placing the same models on both machines.
