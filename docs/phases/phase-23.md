# Phase 23 record

- Date: 2026-11-09
- Commit and tag: branch `phase-23`, not yet committed or merged.
- Asked by Mani: "for the llm benchmark test I need more settings involved. focusing on the unsloth
  model settings, bring kv cache setting, loading vision model, speculative decoding settings, etc
  when loading models. make the llm runs preserve the setting for multiple runs."

## Gate

- [x] Typecheck, lint, unit, integration and end-to-end tests pass: 513 unit and integration tests
      (501 before), 75 browser tests (73 before).
- [x] `npm run build`, and `npm run smoke` against the built app on a spare port with an empty data
      folder.
- [x] No-GPU tests: the stand-in Unsloth in `test-servers/` takes the new load fields, reports them
      in its status the way Unsloth 2026.11.3 does, and gives gemma-4-12b-it-GGUF a vision projector.
- [ ] Real machines: not run. Unsloth Studio was not running on the RTX machine, and a load changes
      GPU memory, which needs Mani's go-ahead. The load fields were read from the backend installed
      on this machine (Unsloth Studio 2026.11.3, `studio/backend/models/inference.py` and
      `models/models.py`); see the check to run below.
- [x] No dead UI: every new field is sent and read back; fields a model's format does not use are
      hidden, and draft settings are greyed out while the method cannot draft.
- [x] Earlier data still opens: loads saved by 2.2 read with the new settings at their defaults and
      reload the same; races recorded before show "not recorded" for the prompt batch; result files
      keep their format (the model status in them is free-form).
- [x] README, PLAN.md (sections 2.3, 5 and 7) and ROADMAP.md (phase 23) updated.

## What changed

**Load settings.** The Load dialog groups Unsloth's load settings by what they change:

| Group | Settings | Unsloth field |
| --- | --- | --- |
| Context and reasoning | Context length, reasoning budget | `max_seq_length`, `reasoning_budget` |
| KV cache | KV cache type (GGUF); MLX cache width, 8 to 2 bits or TurboQuant (MLX) | `cache_type_kv`, `mlx_kv_quant` |
| Speculative decoding | Method; draft tokens per step (1 to 16); the draft model's KV cache type | `speculative_type`, `spec_draft_n_max`, `spec_draft_cache_type` |
| Vision | Load the vision projector (on by default; offered when the model has one) | `disable_vision` |
| Advanced | Parallel slots; GPU placement (Unsloth's fit, llama.cpp's fit, or pinned layers with MoE layers on the CPU); batch and micro-batch; load mode; context checkpoints; prompt cache RAM; extra arguments | `n_parallel`, `gpu_memory_mode`, `gpu_layers`, `n_cpu_moe`, `n_batch`, `n_ubatch`, `load_mode`, `ctx_checkpoints`, `cache_ram`, `llama_extra_args` |

Every field is sent with every load, a blank one as null, which keeps Unsloth's or llama.cpp's own
default. Unsloth ignores fields it does not know, so older versions load as before. The load manager
keeps only what the model's format uses (`settingsForFormat`), so a load record says what applied.
The model list reads `has_vision` from the offline quant listing.

**Read back.** The model's pane shows the vision projector (loaded, left out, on the CPU, or none),
drafted tokens and the draft cache type, what llama.cpp placed on the GPU, batch sizes, load mode,
checkpoints and prompt cache. A field an Unsloth version does not send stays unknown rather than
reading as the default. Pre-flight warns when Unsloth machines draft a different number of tokens
per step or read prompts in other batch sizes; the race's setup table has rows for the prompt batch
and the vision projector.

**Reloads keep the settings.** "Reload with N slots" and the reload after an image race reuse
Model Duel's last load of the model, now with every setting, and for a model loaded elsewhere they
read all of them from the status, including the extra arguments.

**Settings that stay.** The Load dialog opens on the last model loaded, with that model's last
settings and quant; a model never loaded from here takes the last load's settings, and the dialog
says which. The Text tab keeps its whole form: machines, prompt and preset, Max tokens, thinking and
effort, prefill, mode, requests at once, sampling and the round plan, across races, tab changes and
page reloads. Both have **Reset to defaults**. They live in the browser's storage (`model-duel.`
keys), so another browser starts from the defaults; server-side storage would have let the browser
tests, which share one server, leak settings into each other.

**Island coding prompts.** Asked by Mani on 2026-11-12: two more text presets for testing medium
against long prompt processing, both deriving from his floating-island prompt (a procedurally
generated Three.js island in one HTML file). **Island · medium** is a detailed brief of 976 words
(roughly 1,400 tokens); **Island · large** is a numbered full specification of 3,379 words (roughly
4,800 tokens) for the same program, with exact sizes, counts, colours, shader terms, a code structure,
a performance budget and an acceptance checklist. Both are in the Text tab and in Suites, their
preview shows the whole prompt (only the On Liberty presets are cut), and sending a run carries their
id with no text, as for 8K and 32K, since both are over 4,000 characters. LLM Bench refuses any id it
does not know, so it needs `island-medium` and `island-large` added to its `src/prompts.ts` (text
`null`) before runs with these prompts can be sent there. The token counts are estimates from the
word count; pre-flight counts them with each machine's own tokenizer.

Not done: races that send images to a vision model, multi-GPU placement (`tensor_split`, `gpu_ids`,
`tensor_parallel`), Unsloth's managed vLLM and SGLang engines, an MLX companion drafter
(`spec_draft_model`), and remembering the Transcribe and Image tabs' forms.

## Check on a real machine

With Mani's go-ahead, on the RTX machine with Unsloth Studio running:

1. Load a vision GGUF (for example a Gemma 4 GGUF with its mmproj) with **Load the vision
   projector** off, KV cache `q8_0`, MTP with 3 draft tokens, and batch 4096. The pane should show
   "Left out at load", `q8_0`, "MTP · … · 3 draft tokens a step" and "4,096 / default micro".
2. Load it again with the projector on: the pane should show "Loaded", and `nvidia-smi` a few
   hundred MB more.
3. Run a Throughput race with more requests than slots and press **Reload with N slots**: the pane
   should keep every setting of the last load, with the new slot count.
