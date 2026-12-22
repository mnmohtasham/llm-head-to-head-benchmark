# Model Duel roadmap

Status: v1, 2026-09-24. Companion to PLAN.md, which holds the details; this file sets the build order.
When the two disagree, fix PLAN.md first, then this file.

## How this roadmap works

- Twenty-two phases in six milestones. Each phase ends with a complete app that can be installed, run and
  tested on its own, with nothing half-built on screen.
- Every phase has the same shape: what you can do at the end, scope, what waits for later, mock additions,
  automated tests, a script for the real machines, and an exit checklist.
- The mock Unsloth backend grows with the app, so every phase can be tested on a laptop without GPUs. The
  real-machine script then confirms the phase on the Mac and the Linux machine.
- One phase section plus the PLAN.md sections it cites is a complete brief for whoever implements it,
  person or coding agent. A reference such as "PLAN.md 5.6" means section 5, item 6.

## Phase gate

A phase is finished only when all of these hold. "Completely testable" means exactly this list.

1. **Clean start.** From a fresh clone, `npm install` then `npm run dev` serves the app at
   http://localhost:3000 with every feature of the phase working. `npm run build` then `npm start` serves
   the production build, which is the build used for real measurements. From phase 20,
   `docker compose up -d --build` serves the same build in a container.
2. **No-GPU tests.** Every feature of the phase works against the stand-in servers in `test-servers/`, so
   the tests run on any laptop and in CI. Until phase 21 this was `npm run demo`, which phase 21 removed.
3. **Automated checks.** `npm run typecheck`, `npm run lint`, `npm test` (unit and integration against the
   stand-ins) and `npm run test:e2e` (Playwright, running the phase's scenario against the production build
   and the stand-ins) pass. From phase 21, `npm run smoke:docker -- --browser` passes too.
4. **Real machines.** The phase's real-machine script has run once against the Mac and the Linux machine,
   and the results are written to `docs/phases/phase-NN.md` using the template at the end of this file.
5. **No dead UI.** Nothing on screen is unfinished. Tabs and options from later phases are hidden, not
   disabled.
6. **Data carries forward.** Machines and sessions saved by earlier phases still open, backed by a
   migration test, or the phase record states a deliberate reset.
7. **Docs.** The README covers the phase's features and setup. PLAN.md is corrected wherever the phase
   proved it wrong.
8. **Tagged.** Phase N is tagged `v0.N`. Phase 10 is `v1.0`; phases 11 to 19 are `v1.1` to `v1.9`,
   phases 20 to 22 are `v2.0` to `v2.2`.

## Running a phase

1. Branch `phase-NN` from main.
2. Build the mock additions and the tests first, then the feature, so the suite stays green throughout.
3. Run the automated checks, then the real-machine script, then write the phase record.
4. Merge and tag. Findings that affect later phases go into this file before the next phase starts.

## Overview

| # | Phase | At the end you can | Needs | Size | Tag |
|---|---|---|---|---|---|
| 1 | Foundation and machines | Add each machine by URL and API key, probe it, and see what it supports | none | M | v0.1 |
| 2 | Model management | Load the same model and quant on every machine from one screen, with progress | 1 | S | v0.2 |
| 3 | Single-machine text run | Stream a prompt on one machine with a live thinking block and metrics that match Unsloth's own | 2 | M | v0.3 |
| 4 | Text race | Race two or more machines side by side and reopen any past race | 3 | M | v0.4 |
| 5 | Rounds and statistics | Run several rounds with warm-up and get medians, spread and an honest tie | 4 | S | v0.5 |
| 6 | Presets, cache control and pre-flight | Use Short, 8K and 32K presets with cold prefill, and let pre-flight stop unfair runs | 5 | M | v0.6 |
| 7 | Live telemetry and energy | Watch GPU, power, CPU, RAM and temperature live and get energy per run | 4 | M | v0.7 |
| 8 | Report and sharing | Read a scoreboard with charts and provenance, export it, blind-vote on answers | 5, 7 | M | v0.8 |
| 9 | Transcription | Race speech-to-text with real-time factor and word error rate | 8 | M | v0.9 |
| 10 | Image generation | Race image generation with a live step timeline and the images side by side | 8 | M | v1.0 |
| 11 | Throughput mode | Measure aggregate tokens per second under parallel requests | 6 | S | v1.1 |
| 12 | Agent and command workloads | Removed in phase 19: video encodes through a small agent | 8 | L | v1.2 |
| 13 | Result files | Keep every race as a shareable JSON result in a documented, versioned format | 8 | S | v1.3 |
| 14 | Cloud reference models | Race ChatGPT, Claude and Gemini models next to local machines as references | 6 | M | v1.4 |
| 15 | Results tab | Filter, sort and download every machine's run from every race in one table | 8 | S | v1.5 |
| 16 | Long races and averages | Run up to 100 rounds and sum them up by median or average | 5 | S | v1.6 |
| 17 | Sending runs | Send a run from the Results tab to a public results service, safely | 15 | M | v1.7 |
| 18 | LM Studio machines | Race LM Studio next to Unsloth on the Text tab, and load its models | 4 | M | v1.8 |
| 19 | Remove video encodes | The Command tab and its agent are gone, as Mani asked | 12 | S | v1.9 |
| 20 | Docker | Run Model Duel on Linux, macOS or Windows with one `docker compose` command | 19 | S | v2.0 |
| 21 | Production and security | An optional password, security headers and limits, no demo or stand-in servers in the app, smoke tests, MIT license | 20 | M | v2.1 |
| 22 | More servers, suites and history | Race Ollama and OpenAI-compatible servers, run a matrix of races unattended, compare any runs and follow a machine over time | 21 | L | v2.2 |
| 23 | Load settings that stay | Load Unsloth models with KV cache, speculative decoding, vision and llama-server settings, and keep the load and race settings for the next run | 22 | S | v2.3 |

Sizes are rough and assume one developer working with a coding agent: S is 1 to 2 days, M is 3 to 5 days,
L is 1 to 2 weeks.

Milestones:

- **M1 First race** (phases 1 to 4, v0.4): a usable two-machine text benchmark.
- **M2 Trustworthy numbers** (phases 5 to 8, v0.8): results that survive scrutiny and can be shared.
- **M3 Three workloads** (phases 9 and 10, v1.0): transcription and images on the same machinery. This is 1.0.
- **M4 Extensions** (phases 11 and 12): throughput testing, and command workloads, since removed.
- **M5 Sharing and references** (phases 13 to 17): result files ready for a public results website,
  cloud models as reference points, one table of every run, long races summed up either way, and
  sending runs to a public results service. Added on 2026-09-25 at Mani's
  request, after phase 12.
- **M6 Open source** (phases 20 to 22, v2.2): anyone clones the repository and runs it in Docker on
  any platform, safely, under the MIT license, against the servers people actually run. Added on
  2026-09-27 and 2026-09-28 at Mani's request; phase 22 on 2026-10-21.

Why this order: measurement is checked on one machine against Unsloth's own numbers (phase 3) before
concurrency adds noise (phase 4). Statistics, pre-flight, telemetry and the report (phases 5 to 8) are
built once for text, so transcription and images plug into them instead of each needing their own.
Phase 7 can be built alongside phases 5 and 6. Phases 9 and 10 are independent of each other, and so are
phases 11 and 12.

```mermaid
flowchart LR
  P1[1 Foundation] --> P2[2 Models] --> P3[3 Single run] --> P4[4 Race]
  P4 --> P5[5 Rounds] --> P6[6 Presets]
  P4 --> P7[7 Telemetry]
  P5 --> P8[8 Report]
  P7 --> P8
  P8 --> P9[9 Transcription]
  P8 --> P10[10 Images]
  P6 --> P11[11 Throughput]
  P8 --> P12[12 Agent, removed]
  P8 --> P13[13 Results]
  P6 --> P14[14 Cloud]
  P8 --> P15[15 Results tab]
  P5 --> P16[16 Averages]
  P15 --> P17[17 Sending runs]
  P4 --> P18[18 LM Studio]
  P12 --> P19[19 Remove video encodes]
```

## Phase 1: Foundation and machines

**You can** add each machine by URL and API key, probe it, and see its versions, hardware and which
workloads it supports.
Needs: nothing. Size: M. Cites PLAN.md 2.1, 2.2, 2.6, 3, 3.1, 9.

Scope
- Repository: git, npm workspaces `server`, `client`, `shared`, `mock`, `e2e`; TypeScript strict; ESLint
  and Prettier; Vitest; Playwright; `data/` ignored by git. One `npm run dev` runs server and client.
  Optional CI that runs the automated checks on every push.
- Controller: Fastify serving the built client and `/api/*`. It binds 127.0.0.1 by default. `--host
  0.0.0.0` is opt-in and prints a warning, since the controller has no login.
- Machine registry: add, edit, delete. Fields: name, base URL, API key, notes, accent colour. URLs are
  normalised for scheme, default port 8888 and trailing slash. Stored in `data/machines.json` with file
  mode 600. The key is write-only: responses carry a masked form and logs never contain it.
- Probe: health, system, hardware details, inference status, `/v1/models`, `/v1/props`, STT status, image
  status, one telemetry read, and three health round trips for RTT. Each capability is ok, missing or
  error, and the raw responses are kept.
- Machines screen: one card per machine with capability chips (reachable, key accepted, text, STT engines,
  image, telemetry), Unsloth and llama.cpp versions, GPU inventory, RTT, last probe time and an "Export
  probe" button.
- Plain-language errors for the usual failures: LAN access off or a firewall, a wrong or revoked key, a
  wrong port.

Not in this phase: loading models, running anything, live telemetry.

Mock additions: the probe routes; the API key check; two profiles, `mac-mlx` and `linux-cuda`; a control
route `POST /__mock/config` that switches profiles and injects failures at runtime for the tests.

Automated tests
- Unit: URL normalisation, probe classification from recorded responses, key masking.
- Integration: probe both mock profiles; a wrong key; an unreachable host with a short timeout; the key
  never appears in any response or log line.
- End-to-end, also the manual demo script: add two mock machines and probe them, all chips green; switch
  one mock to reject the key and see the auth error.

Real-machine script (prerequisites: Unsloth running on both machines)
1. On each machine, open Unsloth Settings, API, Remote & LAN, press Start and turn on "Start
   automatically", then create an API key.
2. On the third machine, add both machines and probe them.
3. Run the app on the Linux machine instead, with its own Unsloth at 127.0.0.1 and the Mac over the LAN,
   and probe both.
4. Export both probes and compare them with PLAN.md section 2.

Exit checklist
- [ ] Phase gate passes.
- [ ] Probe exports for both machines saved in `docs/phases/phase-01/`.
- [ ] PLAN.md section 2 confirmed or corrected for the installed Unsloth versions (open question 5).

## Phase 2: Model management

**You can** see every machine's models and load the same model and quant everywhere with one action, with
progress and the resolved settings read back.
Needs: 1. Size: S. Cites PLAN.md 2.2, 2.3, 5.15.

Scope
- Model list per machine from `/api/models/local` (the id each load needs, with partial downloads and
  image models left out) and `/v1/models` (which one is loaded). Loaded models first, with a text filter.
- Quants for GGUF models from `/api/models/gguf-variants` with the model's load id and `offline=true`,
  which never contacts Hugging Face. Only complete quants are offered.
- Load dialog: model, quant, context length (0 lets the backend choose), speculative decoding (default
  `off`, PLAN.md 5.15), reasoning budget (default -1). Advanced: `n_parallel`, KV cache type, extra
  llama-server arguments. Every field is sent explicitly.
- The load call runs with a 30 minute timeout while `/api/inference/load-progress` is polled at 2 Hz for
  the progress bar. Load time is recorded.
- "Load on all machines": the same model, quant and settings on every selected machine, with a warning
  where a machine lacks the files.
- Status panel per machine from `/api/inference/status`: active model, backend (GGUF or MLX), quant,
  context length, speculative method and drafter, KV cache type, GPU memory mode, reasoning support. A
  `memory_warning` shows in red.
- Cancel a running load. Unload with confirmation. Errors shown plainly: GPU busy, invalid model, and
  Unsloth's own load failure message, including one that arrives late inside a padded answer.

Not in this phase: STT and image models (phases 9 and 10), running prompts.

Mock additions: load, load-progress, unload and status transitions with simulated durations; quant
variants; failure injection; a memory warning on demand.

Automated tests
- Unit: list merge; matching the same model and quant across machines.
- Integration: load, progress and unload on the mock, including a failed load and a load with a memory
  warning.
- End-to-end, also the manual demo script: "Load on all machines" on two mocks; both bars finish; both
  status panels show the same model and settings.

Real-machine script (prerequisite: the same thinking-model GGUF quant downloaded on both machines)
1. Load it on both from the app with speculative decoding off, and compare load times.
2. Confirm that context length and speculative method read back as requested, with no memory warning.
3. Unload, then load again with a different context length.
4. Decide GGUF or MLX for the Mac (open question 1) and record the decision.

Exit checklist
- [ ] Phase gate passes.
- [ ] Text benchmark model, quant, backend and load settings recorded in the phase record.

## Phase 3: Single-machine text run

**You can** send a prompt to one machine, watch the thinking block and the answer stream live, and get
metrics whose client and server columns agree.
Needs: 2. Size: M. Cites PLAN.md 2.3, 4.1, 8, 10.

Scope
- TEXT tab with one machine selected. The chat `model` field is only informational in Unsloth, so the run
  reads the active model from status before and after, and flags a change.
- Request per PLAN.md 2.3 with `stream_options.include_usage`, thinking on or off within what
  `reasoning_always_on` and `reasoning_effort_levels` allow, and an explicit `max_tokens`. Other sampling
  fields use fixed defaults until phase 6.
- Streaming client: one keep-alive agent per machine with a long idle timeout. (Changed during the phase:
  Unsloth answers streams with `Connection: close`, so each run gets its own connection whose idle
  timeout is the run's. See PLAN.md 8.) The SSE parser in `shared/`
  stamps each read on arrival, splits events, marks coalesced events, and handles `reasoning_content`,
  `content`, `usage`, `timings`, `context_truncated`, error frames, Unsloth tool frames (ignored) and
  `[DONE]`.
- Metrics in `shared/` as pure functions of events and a clock: TTFT, first reasoning token, first answer
  token, thinking duration, decode tok/s, end-to-end tok/s, characters per second, inter-chunk statistics,
  usage totals.
- Server column: `timings` from the final chunk and the matching `/api/inference/monitor` row (`ttft_ms`,
  `tok_per_sec`, `prompt_tok_per_sec`).
- Browser: controller-to-browser SSE batched every 50 ms. One pane with the thinking block (open while
  thinking, collapsed at the first answer token), live chips (first token, tok/s, elapsed) and a final
  table with client and server columns.
- Cancel aborts the upstream socket. Idle and total timeouts.
- An event-loop lag sampler on the controller, and a banner when measuring from the dev server.
- Recorder: `npm run record` saves the raw stream with timestamps, the monitor row and the request body
  into `fixtures/`, without credentials.

Not in this phase: several machines, rounds, presets.

Mock additions: streaming chat completions with configurable startup delay, reasoning and answer token
counts, per-token latency and jitter; final usage and timings; monitor rows; injectable stalls,
disconnects, error frames and tool frames.

Automated tests
- Unit: every recording fed to the parser split at every byte offset, including inside multibyte
  characters; metric math on an injected clock; the thinking-block state machine.
- Integration: with a 300 ms mock startup delay, measured TTFT is within 20 ms of it on loopback; cancel
  stops the mock's generation; a stall trips the idle timeout; an error frame surfaces as an error.
- End-to-end, also the manual demo script: run on a mock, see the thinking block and then the answer, the
  table fills, cancel works.

Real-machine script (prerequisite: the phase 2 model loaded on both machines)
1. Run the same thinking prompt on each machine separately, with at least 256 generated tokens.
2. Check that client TTFT exceeds the server's `ttft_ms` by roughly one RTT, and that client decode tok/s
   is within 10 percent of the server's `predicted_per_second`. Explain larger gaps in the phase record.
3. Record one stream from each machine and add parser tests for both recordings.

Exit checklist
- [ ] Phase gate passes.
- [ ] Recordings from both machines committed to `fixtures/` with tests.
- [ ] Client and server agreement recorded.

## Phase 4: Text race

**You can** run the same prompt on two or more machines at once, watch them side by side, get a
comparison table, and reopen any past race.
Needs: 3. Size: M. Cites PLAN.md 3, 5.9, 5.10, 6, 7.

Scope
- Machine picker for two or more machines; panes side by side, two to four across, wrapping beyond that.
- Start check: every selected machine has a model loaded, with a warning when models, quants or backends
  differ.
- START sends identical bodies to all machines in the same tick and records the send skew between them.
- Failure isolation: a failed or timed-out machine shows FAILED with partial metrics while the others
  finish. Cancel stops all of them.
- Comparison table: metric rows by machine columns, best value highlighted. The confidence gate arrives in
  phase 5.
- Sessions saved to `data/sessions/<id>.json` with `schemaVersion: 1`, already shaped for many rounds and
  many machines: config, machines, rounds (one for now), raw events, metrics, server values, and a
  provenance snapshot of probe, status and request bodies.
- Results log: list, open, delete. Reloading the page mid-race resumes from a snapshot event.
  (As built: the running notes panel of every tab is now called Activity, and Results log is the list
  of saved races. Total time and token counts are not starred, since they depend on output length.)

Not in this phase: several rounds, statistics, telemetry, charts, exports.

Mock additions: none beyond giving the two demo mocks clearly different speeds.

Automated tests
- Integration: send skew under 5 ms on the mock; one mock killed mid-race while the other completes;
  cancel; save and reopen round trip; snapshot resume.
- End-to-end, also the manual demo script: race two mocks and the faster one wins; stop one mock mid-race
  and the other still finishes.

Real-machine script (run on the two Linux machines while the Mac was unreachable)
1. Race the Mac against the Linux machine with the phase 2 model.
2. Reopen the race from the results log.
3. Check that the provenance snapshot names both models, quants and backends.

Exit checklist
- [ ] Phase gate passes. Tag v0.4 marks milestone M1.

## Phase 5: Rounds and statistics

**You can** run several rounds with warm-up and get medians, spread, RTT per round and a tie when the
difference is within noise.
Needs: 4. Size: S. Cites PLAN.md 5.4, 5.5, 5.8, 5.9, 5.13, 5.14.

Scope
- Rounds 1 to 10 (default 3), a warm-up toggle (one short request per machine, discarded), and a settle
  delay between rounds (default 2 s).
- RTT before each round: three health requests on the keep-alive socket, per machine. A streamed run
  opens a new connection (PLAN.md 8), so its network share is about two RTTs plus Unsloth's own request
  handling, which phase 3 measured at 20 ms. (Changed during the phase: the RTT is three
  TCP handshakes, because Unsloth's HTTP answers on a reused connection stall for about 40 ms. See PLAN.md
  5.8.)
- Per metric: median, min, max, mean and sample standard deviation. A per-round table; raw rounds kept.
- Winner gate: a winner only when per-round ranges do not overlap or the median gap exceeds 10 percent;
  otherwise "tie".
- Sequencing: concurrent by default. Sequential ABBA order is offered, and suggested automatically when two
  machines resolve to the same host.
- Round flags: event-loop lag over a threshold, a high coalesced-read ratio, a failed machine.

Not in this phase: presets and cache control.

Mock additions: per-round variance and jitter settings.

Automated tests
- Unit: statistics with odd and even counts, a single round, failed rounds excluded; the gate; ABBA order;
  warm-up excluded from results.
- End-to-end, also the manual demo script: three rounds on the mocks give a three-row round table with
  medians; two mocks set to equal speed give "tie".

Real-machine script (run on the RTX machine alone while the Lenovo was offline and the Mac unreachable)
1. Run five rounds, Mac against Linux.
2. Record the RTT row and the spread as the baseline noise level of this setup.

Exit checklist
- [ ] Phase gate passes.
- [ ] Baseline noise level recorded.

## Phase 6: Presets, cache control and pre-flight

**You can** benchmark with the Short, 8K and 32K presets, cold or warm prefill and full sampling control,
and pre-flight stops runs that would not be fair.
Needs: 5. Size: M. Cites PLAN.md 2.3, 4.1, 5.1 to 5.3, 5.6, 5.7, 5.11, 5.15.

Scope
- Presets: Short; 8K and 32K built from Mill's On Liberty (Project Gutenberg) with a fixed instruction; a
  reasoning puzzle; a code task; a custom prompt.
- Sampling panel: temperature, top_p, top_k, min_p, repetition_penalty, seed, `max_tokens`, thinking on or
  off, reasoning effort. Every field is always sent.
- Prefill mode: cold by default (a random nonce at the start of the first user message plus a fixed seed),
  warm as an option.
- Run flags: a cache hit when cached tokens exceed a threshold (default 64, so chat-template tokens do not
  trigger it); `context_truncated` aborts the round; a stop on length is shown.
- Fixed-length mode: `max_tokens` N with a prompt that always overruns it. Both machines must stop on
  length, or the round is flagged. (As built: a preset asking for a 3,000-word essay. A never-ending
  counting prompt made the model stop at ten.)
- Pre-flight before START, with blocking errors and warnings: same model, quant and backend; same context
  length; exact prompt tokens from `/v1/chat/count_tokens` fit the context; same engaged speculative
  method, KV cache type and GPU memory mode; no memory warning; thinking supported where requested.

Not in this phase: throughput mode.

Mock additions: a prefix cache keyed by prompt prefix, where the `linux-cuda` profile skips the cache for
seeded requests and the `mac-mlx` profile keeps it, as Unsloth does; a context limit that produces
`context_truncated`; stops on length; the token-count route.

Automated tests
- Unit: nonce uniqueness; golden request bodies identical across machines except `model`; flag rules;
  pre-flight rules.
- End-to-end, also the manual demo script: warm mode shows cache hits from round two while cold mode shows
  none; the 32K preset against a mock with a 16K context is blocked by pre-flight.

Real-machine script (run on the RTX machine alone; the Lenovo was offline and the Mac unreachable)
1. Run the 32K preset cold for three rounds. Cached tokens stay under the threshold on both machines,
   including an MLX Mac.
2. Switch to warm mode and see cache hits from round two.
3. Run fixed-length mode and see both machines stop on length.

Exit checklist
- [ ] Phase gate passes.

## Phase 7: Live telemetry and energy

**You can** watch GPU %, GPU power, CPU %, RAM and GPU temperature on every machine live, and get peak
values and energy for every run.
Needs: 4. Size: M. Cites PLAN.md 2.6, 4.4.

Scope
- One poller per machine at 2 Hz over `/api/train/hardware` and `/api/system`, shared by the Machines
  screen and sessions, with backoff for unreachable machines and a global off switch.
- Chips on machine cards and race panes, as in the reference tool: GPU %, GPU power, CPU %, RAM used and
  total, GPU temperature, and VRAM on GPUs with their own memory.
- Samples stored with each run, with 5 s of baseline before and after.
- Per run: peak GPU %, peak memory, mean power while decoding, energy by trapezoid integral, and tokens per
  joule, all labelled approximate.
- Edge cases: the first Apple power sample is null; missing sensors show "n/a"; a slow read never overlaps
  the next poll.

Not in this phase: Neural Engine and CPU power, which Unsloth does not report. The agent in phase 12 can
add them.

Mock additions: telemetry that ramps with activity, and a null first power sample on the Mac profile.

Automated tests
- Unit: energy with irregular sampling and gaps; aligning samples to run phases.
- Integration: poller backoff and recovery.
- End-to-end, also the manual demo script: chips move during a race on the mocks.

Real-machine script (run on the RTX machine alone, against nvidia-smi, while the Lenovo was offline)
1. Compare the chips with Unsloth's own GPU monitor on each machine.
2. Check that energy per run is close to mean power times duration.
3. Run the same round with telemetry on and off, and record the cost of polling.

Exit checklist
- [ ] Phase gate passes.
- [ ] Polling cost recorded.

## Phase 8: Report and sharing

**You can** read a finished race as a scoreboard with charts and provenance, export it, and blind-vote on
the answers.
Needs: 5, 7. Size: M. Cites PLAN.md 5.7, 5.12, 5.14, 7.

Scope
- A scoreboard band with ratio sentences on length-independent metrics only, subject to the winner gate.
- Race chart: cumulative tokens against time per machine, with reasoning shaded. Telemetry chart: power
  and token rate over time. One small charting library, uPlot suggested.
- Provenance panel: Unsloth and llama.cpp versions, backend, model, quant, context length, slots,
  speculative method, KV cache type, GPU memory mode, GPU inventory, system snapshot, exact request bodies,
  machine notes.
- Exports: JSON (the full session), CSV (comparison and round tables), and a Markdown summary. API keys
  are never included.
- Blind vote: names and colours hidden, pane order shuffled, a vote per round (left, right or tie), reveal
  after voting, and a tally per model pair across sessions.
- A session schema bump if needed, with a migration and its test.

Not in this phase: new workloads.

Mock additions: none.

Automated tests
- Unit: golden tests that CSV and Markdown match the on-screen tables; scoreboard sentence rules; blind
  mode puts no machine identity in the page before the reveal.
- End-to-end, also the manual demo script: export all three formats and parse them; complete a blind vote.

Real-machine script (run on the RTX machine alone while the Lenovo was offline and the Mac unreachable)
1. Produce the 8K, cold, five-round report for Mac against Linux.
2. Read the Markdown export outside the app and check that it stands alone.

Exit checklist
- [ ] Phase gate passes. Tag v0.8 marks milestone M2.

## Phase 9: Transcription

**You can** race speech-to-text across machines and get processing time, real-time factor and word error
rate.
Needs: 8. Size: M. Cites PLAN.md 2.4, 4.2.

Scope
- TRANSCRIBE tab. Per machine: model (tiny to large-v3, or a Hugging Face id), engine (transformers, gguf,
  mtmd) and device, with availability from STT status. The engine and device that actually served are read
  back and shown.
- Audio: a bundled clip of LibriSpeech test-clean utterances from one speaker (CC BY 4.0, verified
  transcripts), a "long" preset that repeats it to N minutes as 16 kHz mono WAV, or an uploaded file with
  optional reference text.
- Each round: make sure the model is loaded (the sidecar unloads after five idle minutes), clear the
  monitor, send with `verbose_json` and an explicit language, stamp body sent and response start, then read
  the monitor row.
- Metrics: upload time, processing time (client and server), real-time factor, model load time, and word
  error rate after normalising case, punctuation and numbers.
- Transcripts side by side, with differences from the reference highlighted.
- Rounds, statistics, telemetry, scoreboard and exports come from phases 5 to 8.

Not in this phase: segment timestamps, which the local engines do not return.

Mock additions: STT status, load, unload and transcription routes; processing delay per audio second by
profile; deterministic word errors; idle unload on a short test timer.

Automated tests
- Unit: WER normalisation and alignment; WAV concatenation; the upload and processing split.
- End-to-end, also the manual demo script: a transcription race on the mocks shows real-time factor and
  WER.

Real-machine script (prerequisites: the same STT model on both machines; whisper-server built, open
question 2. In phase 9 only pre-flight ran, on the RTX machine: a race loads a speech model next to the
chat model, which waits for Mani's go-ahead)
1. Run large-v3-turbo with the gguf engine on both machines for three rounds.
2. Confirm the served engine on each machine. A Mac without whisper-server must show that it fell back to
   transformers.

Exit checklist
- [ ] Phase gate passes.

## Phase 10: Image generation

**You can** race image generation with a live step timeline and see the images side by side.
Needs: 8. Size: M. Cites PLAN.md 2.5, 4.3.

Scope
- IMAGE tab. Per machine image model load: repo, checkpoint file or quant, memory mode, speed mode (off by
  default), quant options. Resolved settings are read back from image status: engine, device, dtype,
  transformer quant, offload policy, speed optimisations.
- Pre-flight warns when resolved settings differ, which is expected across CUDA and Apple Silicon, and the
  report prints them.
- GPU hand-off: loading an image model evicts the chat model on that machine. The UI says so, and the
  session can reload the previous text model at the end.
- Generation with a fixed prompt, size, steps, guidance and seed. Generate-progress is polled at 10 Hz and
  the image is fetched from the gallery.
- Metrics: load time, time to first step, steps per second, total, decode tail, seconds per image, energy
  per image. Step times have 100 ms resolution, which the UI states.
- Images side by side with their seeds and settings.

Not in this phase: image editing workflows, LoRAs, video.

Mock additions: image status, load, load-progress, generate, generate-progress, gallery file and unload; a
step clock per profile; a deterministic PNG per seed; chat eviction on image load.

Automated tests
- Unit: step rate and decode tail from progress timelines; eviction handling.
- End-to-end, also the manual demo script: an image race on the mocks shows progress and both images.

Real-machine script (prerequisite: the same image model and quant on both machines, open question 3. In
phase 10 only pre-flight and the model list ran, on the RTX machine: a race unloads its chat model, which
waits for Mani's go-ahead)
1. Run three rounds at 1024 by 1024 with a fixed seed.
2. Record the resolved settings of both machines in the phase record.

Exit checklist
- [ ] Phase gate passes. Tag v1.0 marks milestone M3.

## Phase 11: Throughput mode

**You can** measure how many tokens per second each machine delivers under N parallel requests.
Needs: 6. Size: S. Cites PLAN.md 2.3, 4.1.

Scope
- A TEXT tab mode switch: latency (default) or throughput with N concurrent requests per machine.
- Pre-flight: N must not exceed the loaded slots (`parallel_slots` in status, `total_slots` in
  `/v1/props`), with a shortcut to reload with more slots.
- Metrics: aggregate output tok/s, per-request TTFT median and p95, queue wait from the monitor's queue
  state, total time.

Not in this phase: mixed workloads.

Mock additions: slots, a FIFO queue, and per-slot speed that falls as concurrency rises.

Automated tests
- Unit: throughput aggregation; queue accounting.
- End-to-end, also the manual demo script: a throughput run on the mocks with four concurrent requests.

Real-machine script (run on the RTX machine alone, whose model was already loaded with four slots)
1. Load the model with four slots on both machines, then run with one, two and four concurrent requests.
2. Record the throughput curve in the phase record.

Exit checklist
- [ ] Phase gate passes.

## Phase 12: Agent and command workloads (removed)

Built in v1.2: video encodes (HEVC and ProRes on the video encoder, x265 on the CPU) run through a
small agent on each machine, raced on a COMMAND tab. Removed in phase 19 at Mani's request, with the
agent; `docs/phases/phase-12.md` keeps the record.

## Phase 13: Result files

**You can** find every finished race as one JSON file with all its details, in a documented and
versioned public format, ready to be shared on a results website later.
Needs: 8. Size: S. Cites PLAN.md 7.1.

Scope
- A result format separate from the session file: `format: "model-duel-result"`, `formatVersion: 1`,
  settings, machines (hardware, software, model state, the exact request, the setup table), every round
  and run with a `metrics` map keyed by `metricDefinitions`, the full workload details, telemetry, the
  token timeline and raw events, the statistics, the scoreboard and blind votes.
- Written to `data/results/` when a race ends, rewritten after a blind vote, removed with the race, and
  written at startup for earlier races. Downloadable from the report.
- Privacy: no keys or tokens, no machine addresses or notes, and local paths and network addresses
  replaced in messages and settings. Prompts and answers stay.
- A SHA-256 over canonical JSON, a JSON Schema generated from the zod definition, `docs/result-format.md`,
  and `npm run verify-result`.

Not in this phase: uploading to a website, signing, anonymising machine names.

Automated tests
- Unit: the result follows its schema; metrics per run; redaction of paths and addresses; canonical JSON;
  the committed JSON Schema matches the definition.
- Integration: a race writes a result that equals the download and passes its checksum; a vote rewrites
  it; deleting the race removes it; earlier races get theirs at startup.
- End-to-end: the report's **Result file** downloads a valid file with no machine address in it.

Exit checklist
- [ ] Phase gate passes.

## Phase 14: Cloud reference models

**You can** add OpenAI, Anthropic and Google Gemini as cloud participants with an API key, pick a model
from the provider's own list, and race it on the Text tab next to local machines as a reference.
Needs: 6. Size: M. Cites PLAN.md 2.7.

Scope
- Cloud participants on the Machines screen: provider, API key (kept like the Unsloth keys), and a model
  chosen from the provider's model list, which the app fetches and filters to text models.
- Text races with cloud participants: each provider's streaming API mapped onto the same events, so
  first token, first answer word, thinking time, decode speed and token counts are measured the same
  way. Thinking and effort mapped to each provider's own controls; sampling fields each provider
  accepts are sent, the rest left out and noted.
- Pre-flight notes that a cloud model's times include the internet and the provider's queue, and that
  the requests are billed. Telemetry, energy, the Models tab and the other workloads skip cloud
  participants.
- Result files and the report name the provider and model.

Not in this phase: cloud transcription and image generation.

Mock additions: fake OpenAI, Anthropic and Gemini endpoints for the model lists and streaming.

Automated tests
- Unit: each provider's stream parsed into the same events; model list filtering; request bodies per
  provider and model family.
- Integration and end-to-end: a race between a mock machine and the three mock providers.

Real-machine script: with Mani's keys, list the models of each provider and race one of each against
the RTX machine on the Short preset.

Exit checklist
- [ ] Phase gate passes.

## Phase 15: Results tab

**You can** see every machine's run from every finished race in one table, filter it by machine,
GPU, model, quant, context, KV cache, slots, prompt and more, sort it by any column, and download it.
Needs: 8. Size: S. Cites PLAN.md 7.2.

Scope
- One row per machine per finished race: hardware (GPU, GPU memory, platform, RAM, system,
  versions), the model and how it was loaded (quant, engine, context, KV cache type, GPU layers,
  slots, speculative decoding, GPU memory mode), the race's settings, and the medians of every
  metric, equal to the race's report.
- A Results tab: workload choice, search, filter lists with counts, sorting, a star on the best value
  of each metric among the rows shown, columns picked per workload, CSV of the rows shown, and a link
  to each race.

Not in this phase: charts across races, comparing a machine with itself over time, sharing the
table.

Automated tests
- Unit: rows from a session, including partial and failed machines, cloud models and several GPUs;
  column text; the quant in a GGUF file name; CSV.
- Integration: rows after a race equal the report's medians, carry no key or address, and follow
  new and deleted races.
- End-to-end: after a race, find its rows, filter, sort, pick columns, open the race, download CSV,
  and fit a phone screen.

Real-machine script: open the Results tab on Mani's saved races and check the rows against each
race's report.

Exit checklist
- [ ] Phase gate passes.

## Phase 16: Long races and averages

**You can** run up to 100 rounds, and sum them up by median or average, before the race or after.
Needs: 5. Size: S. Cites PLAN.md 5.14.

Scope
- Rounds from 1 to 100.
- The plan's statistic, median by default or average, used by the winner gate, the comparison
  table, the scoreboard, the results log, the exports and the result file.
- A switch in the report's Comparison table that changes a finished race, and one in the Results
  tab that shows every row either way.

Automated tests
- Unit: the average changes a verdict an outlier round decides; the report, scoreboard, Markdown
  and log follow the statistic; result rows keep both.
- Integration: a twelve-round race summed up by average; switching a finished race rewrites its
  result file with a valid checksum; 101 rounds are refused.
- End-to-end: switching in the report and in the Results tab.

Real-machine script: none needed; the numbers come from the rounds already measured.

Exit checklist
- [ ] Phase gate passes.

## Phase 17: Sending runs

**You can** send one run from the Results tab to a public results service, after seeing exactly
what goes, with nothing private in it.
Needs: 15. Size: M. Cites PLAN.md 7.3.

Scope
- A record format for one machine's run, with a JSON Schema, a checksum and an Ed25519 signature
  per installation; the contract and a security checklist for the service in `docs/share-api.md`.
- The service's address and optional token, kept like API keys; a Send button per finished row; a
  dialog with the record, a display name and a prompt opt-in; a note of what was sent.
- The server builds, checks, signs and sends; https only; no redirects; a bounded, checked answer.
- Requests that change anything are refused when a browser says another site made them.

Not in this phase: the service itself, deleting a sent record, sending several rows at once.

Mock additions: a fake results service that checks size, schema, checksum, signature and token.

Automated tests
- Unit: the record follows its strict schema and leaves out names, addresses, notes, paths and the
  prompt; stable submission ids; partial runs; display names cleaned; addresses checked.
- Integration: sending to the fake service, which verifies the signature; resending replaces; a
  changed record, a refusal, a redirect, a foreign link and a token; cross-site requests refused.
- End-to-end: set the address, preview, opt the prompt in and out, send, see it sent.

Real-machine script: send a real run from Mani's data to the fake service and read what it got.

Exit checklist
- [ ] Phase gate passes.

## Phase 18: LM Studio machines

**You can** add a machine that runs LM Studio, load its models from the Models tab, and race it on
the Text tab next to Unsloth machines, with LM Studio's own timings in the report.
Needs: 4. Size: M. Cites PLAN.md 2.8.

Scope
- A machine's server: Unsloth Studio or LM Studio, port 1234 by default, optional token.
- LM Studio's probe, its model list read into the same status as Unsloth's, and hardware borrowed
  from an Unsloth machine on the same computer.
- Text races in latency and throughput mode over LM Studio's native chat API, with its stats as the
  server column; pre-flight for one loaded model and for what LM Studio cannot report.
- An LM Studio pane on the Models tab: load with context length, parallel requests and flash
  attention, and unload.

Not in this phase: transcription, images and telemetry on LM Studio machines.

Mock additions: a fake LM Studio 0.4 with greeting, model list, load, unload and the chat stream,
including just-in-time loading and an optional token.

Automated tests
- Unit: the real 0.4.25 model list; status mapping; reasoning mapping; request body; stream reader
  including a just-in-time load and errors; probe classification.
- Integration: probe, token, status, a mixed race with Unsloth, thinking and effort, throughput, a
  refusal, cancel, pre-flight rules, and loading and unloading.
- End-to-end: add an LM Studio machine, load a model on the Models tab, race it next to Unsloth.

Real-machine script: probe the Lenovo's LM Studio; with Mani's go-ahead, load a model and race it
against the same model under Unsloth on the RTX machine.

Exit checklist
- [ ] Phase gate passes.

## Phase 19: Remove video encodes

**You can** no longer race video encodes: Mani did not want the benchmark, so the Command tab, the
agent and everything only they used are gone from the app and its documentation.
Needs: 12. Size: S.

Scope
- Remove the Command tab, the command workload, its pre-flight, metrics, report sections and result
  rows, the `agent/` workspace and its routes, and machines' agent address and token.
- Keep what others depend on: result files keep their `agent` and `command` fields, always null, so
  files written before still match the published JSON Schema. A saved video encode race is skipped
  on start, with a log line. Machines saved with an agent address and token lose them on the next
  save.

Automated tests
- The removed feature's tests go with it; an older machines file with an agent opens without it, and
  every result file Mani saved still validates.

Exit checklist
- [ ] Phase gate passes.

## Phase 20: Docker

**You can** clone the repository and run Model Duel with `docker compose up -d --build` on Linux,
macOS or Windows, with nothing installed but Docker, and every setting in `docker-compose.yml`.
Needs: 19. Size: S.

Scope
- A multi-stage `Dockerfile` on the same Node version as a native install, a `.dockerignore` that
  keeps `data/` and `.env` files out of the image, and a `docker-compose.yml` with every environment
  variable, explained, a data volume, and port 3000 published to this computer only.
- Every server option can come from the environment; an option on the command line wins. The
  telemetry baseline variable is renamed `DUEL_TELEMETRY_BASELINE_MS`.
- In a container, `host.docker.internal` counts as this computer, and a refused loopback address
  says to use it.

Automated tests
- Unit tests for the loopback hint and for `host.docker.internal` as this computer; the image builds,
  starts healthy and serves the page and API.

Real-machine check
- The same races through `npm start` and through the container, on the same machines, give the same
  numbers within noise.

Exit checklist
- [ ] Phase gate passes.
- [ ] Native and Docker numbers compared and recorded.

## Phase 21: Production and security

**You can** run Model Duel on your network with a password, with no demo, fake data or stand-in
servers anywhere in the app, and check any install with the smoke tests. The repository is MIT
licensed, and the Docker names are `llm-h2h`.
Needs: 20. Size: M.

Scope
- Docker: the compose project, service, container, image and volume are `llm-h2h`.
- An optional password (`DUEL_PASSWORD` or `DUEL_PASSWORD_FILE`): a sign-in page, an HttpOnly,
  SameSite=Strict session cookie for 30 days, ten wrong passwords per address per 15 minutes.
- Security from two reviews: a saved key goes only to the address it was saved with; a strict
  Content-Security-Policy and framing, sniffing and referrer headers; size limits on every answer and
  stream; a linear stream parser; one audio upload at a time and a request timeout; one race start at
  a time; CSV and Markdown exports that cannot carry formulas or HTML; host names and Windows paths
  out of result files; keys out of run errors; more log redaction.
- The demo and the stand-in servers' command line are gone; the stand-ins move to `test-servers/`,
  which only the tests start. The production build compiles only the page and the controller.
- Smoke tests for a running install (HTTP and browser) and for the Docker setup; CI runs them, with a
  read-only token, pinned actions, `npm audit`, CodeQL and Dependabot.
- The Docker image moves to Node 22.23.3, drops npm and the other package managers, and gets a process
  limit and rotated logs. The MIT license, SECURITY.md and version 2.1.0.

Automated tests
- Sign-in, cookies, forgery, expiry, lockout and odd request paths; security headers; keys that never
  follow a new address; the size limits and the stream parser; one race start; clean upload names;
  export escaping; result redaction. A browser test signs in to a second copy of the app that has a
  password.

Exit checklist
- [ ] Phase gate passes.
- [ ] `npm run smoke:docker -- --browser` passes.

## Phase 22: More servers, suites and history

**You can** race machines that run Ollama, or any OpenAI-compatible server such as llama.cpp's
llama-server, vLLM or SGLang, next to Unsloth Studio and LM Studio; queue a suite of races (prompts ×
thinking settings × Max tokens) that runs unattended and sums itself up; compare any 2 to 6 runs side
by side; and follow one machine's numbers over time, with the updates that moved them marked.
Needs: 21. Size: L.

Scope
- Ollama and OpenAI-compatible machines (PLAN.md 2.9): probe, status, Models panes (Ollama loads and
  unloads), races in latency and throughput mode with the servers' own timings where they give them,
  pre-flight, report, Results, result files and share records.
- Benchmark suites (PLAN.md 7.4): the Suites tab, one suite at a time through the same race slot as
  the tabs, skipped and failed races recorded, cancel, interrupted after a restart, CSV.
- Compare runs and a machine's history in the Results tab (PLAN.md 7.2), with links to both.
- A review of the whole app (four reviewers: security, measurement, performance, the page) and its
  fixes: no large copies or writes while tokens arrive, a bounded race size, a shutdown that saves
  the race with a browser watching, telemetry saved per round, energy filled over missed readings,
  model changes refused mid-race, revocable sessions, a trusted proxy, an echoed key masked, links
  out of Markdown exports, compressed answers and cached bundles, and the page's bugs.

Automated tests
- Stand-in Ollama, llama-server and vLLM servers; unit tests for their parsers and request bodies;
  integration tests that probe and race them; browser tests that add, load and race them.
- Suites: expansion, the one-at-a-time rules, skip, fail, cancel, restart; comparison and history
  logic; shutdown with a stream open; votes at the same moment; revocation; echoed keys; energy over
  a missed poll.

Exit checklist
- [ ] Phase gate passes, except the real-machine script, which this phase skipped: its new servers
      were checked against stand-ins built from their documentation only.

## Phase 23: Load settings that stay

**You can** load an Unsloth model with the settings Unsloth Studio offers beyond context and slots:
the KV cache type (or an MLX model's cache width), speculative decoding with drafted tokens per step
and the draft model's cache type, the vision projector on or off, GPU placement with pinned layers and
MoE layers on the CPU, batch sizes, load mode, context checkpoints and prompt cache RAM; see them on the
model's pane and in a race's setup; and find the Load dialog and the Text tab as you left them, run
after run. Asked by Mani on 2026-11-09. Needs: 22. Size: S.

Scope
- Load fields verified against the installed Unsloth Studio 2026.11.3 backend (PLAN.md 2.3), sent only
  for the formats that use them, read back from status, and kept by reloads.
- Pre-flight and the setup table compare drafted tokens per step and prompt batch sizes; the setup
  table shows the vision projector.
- The Load dialog remembers each model's last settings and quant; the Text tab remembers its whole form;
  both in browser storage, with Reset to defaults (PLAN.md 7).
- Two coding presets at two lengths, Island · medium and Island · large (one floating-island task),
  to compare medium and long prompt processing (asked 2026-11-12).
- Not in scope: races that send images to a vision model; multi-GPU placement; the managed vLLM and
  SGLang engines inside Unsloth.

Automated tests
- Unit: the load body, format filtering, old saved settings, ranges, status fields present and absent,
  vision from the quant listing, pre-flight wording.
- Integration: a load with every new setting read back from the stand-in, kept by "Reload with N slots";
  an MLX load keeps only its own settings; a load saved by 2.2 reloads with its settings.
- Browser: the dialog loads with the new settings, shows them on the pane, and opens with them again
  after a reload; the Text tab keeps its settings across a race, a tab change and a reload; Reset.

Exit checklist
- [ ] Phase gate passes; the real-machine load with the new settings waits for Mani's go-ahead, since a
      load changes GPU memory.

## Phase 24: Code check and the coding test

**You can** race models on one coding test, a floating island in a single HTML file with a day mode and
a night mode described in detail, then read what a static check finds in each answer's code, lane beside
lane, and run the pages side by side with one switch that puts every page in day or night mode. Asked by
Mani on 2026-11-25. Needs: 23. Size: M.

Scope
- A third island preset, Island · day and night: the medium brief plus the two modes and how each must
  look, with Day and Night buttons under fixed ids. The two earlier island texts stay as they are.
- Code check under a finished text round whose answers hold code: a score out of 100 from delivery, craft
  and, for the island presets, the parts of the brief the code mentions. A static read; it runs nothing.
- The pages side by side, on request: each in a sandboxed frame served with a policy of its own, reporting
  errors, warnings and frames per second, with Day, Night, Restart and Stop for all of them at once.
- The stand-in machines answer a request for one HTML file with a sample page, one tidy and one rough.
- Not in scope: the score in result files, exports or runs sent to LLM Bench; running code that is not an
  HTML page (the Code preset's Python and its tests); a judge model; screenshots kept with the race.

Automated tests
- Unit: finding the code, reading JavaScript, every check, the brief, the preview's script and messages.
- Integration: the preview route and its headers, the 404s, a scripted answer word for word.
- Browser: a race on the coding test, both checks, both pages running, the sandbox, the mode switch.

Exit checklist
- [ ] Phase gate passes; a race of two real models on the coding test waits for two reachable machines.

## Phase 25: Standard tests, standard suites and a production sweep

**You can** tell at a glance whether a race ran under the standard conditions for its prompt, start a
named standard suite with one click, where every prompt gets the Max tokens that suits it, and read
one index per machine that sums a whole suite up. Asked by Mani on 2026-11-29, with a sweep for bugs.
Needs: 24. Size: M.

What the research said (sources in `docs/phases/phase-25.md`)
- Tools disagree on definitions, so numbers compare only when the definitions and the workload match
  (NVIDIA's benchmarking guide; GenAI-Perf and LLMPerf differ on inter-token latency and on the
  window of tokens per second). A test is therefore a prompt together with its conditions.
- Fixed, published workload shapes: llama-bench's 512 prompt tokens and 128 generated, five
  repetitions, mean and standard deviation; Artificial Analysis's 1k, 10k and 100k input tokens;
  MLPerf's fixed dataset with bounds on time to first token and time per output token.
- A suite of unlike tests is summed up with the geometric mean of normalised ratios, as SPEC does:
  it is the one mean that ranks machines the same whichever machine is the reference.
- Results vary between runs even at a fixed seed, so a result needs repetitions and its spread
  (two to five repetitions cover most of the gain).

Scope
- **Standard conditions**, version 1 (`shared/src/standard.ts`): for each standard prompt, its Max
  tokens for thinking off and on, default sampling, cold prefill, a warm-up, at least 3 rounds.
  Thinking, reasoning effort, the mode and the order are settings of a test, not deviations.
- A finished text race says **Standard test** or lists how it differs; the Results tab can show and
  filter it. Worked out from the saved race, so old races are judged too and no file format changes.
- **Suites**: Max tokens can be "each prompt's standard value", which is the default, so a suite no
  longer gives a one-sentence question and a page of code the same limit. Four standard suites fill
  the form: Quick, Speed, Coding and Full.
- **Suite index**: per machine and headline metric, the geometric mean over the suite's races of the
  machine's number against the best machine's in that race, as a percentage; only races every
  machine finished count. On the suite's page, with a CSV of its own.
- **Spread**: the statistics table shows the coefficient of variation and marks a metric whose rounds
  vary by more than 5 percent as noisy.
- A glossary in the README that maps Model Duel's metric names to the ones other tools use.
- **Sweep**: a review of the server, the page and the shared logic for defects, each finding checked
  against the code before it is fixed, with a test where one fits.
- Not in scope: changing what a metric measures; a judge model; new workloads.

Automated tests
- Unit: the deviations of every kind of race, the suite expansion with standard Max tokens, the
  index (direction, missing values, one machine, ties), the coefficient of variation.
- Integration: a suite with standard Max tokens queues each race with its own value.
- Browser: a standard suite started from its button; the race's standard note; the index.

Exit checklist
- [x] Phase gate passes; a standard suite on two real machines waits for reachable ones.

## Phase 26: Same conditions every time

**You can** follow a machine and a model over months on numbers that differ only in the model and
the machine: a standard run also says how the model was loaded, a history keeps to standard runs,
and a suite has a score of its own that no other machine moves. Asked by Mani on 2026-12-20 ("I
need a standard tool that I can compare different results through time ... eliminate all those
variables that are not related to the model itself"). Needs: 25. Size: M.

What the review found
- Standard v1 judged only the request. Speculative decoding, the KV cache type, layers left on the
  CPU and batch sizes were compared only between the machines of one race, so a standard run with
  MTP on in one month and one with it off the next counted as like for like.
- The suite index sets each machine against the best machine of the same suite, so it moves when a
  machine joins or leaves, and a machine alone has none: it cannot follow anything over time.
- Nothing saved said whether a run was standard: not the result files, not the suites, and History
  mixed standard and other runs.
- Nothing noticed another program using a GPU before a request.
- No test kept a standard prompt's text from changing under its id.

Scope
- **Standard conditions, version 2**: version 1 plus the load: no speculative decoding (from the
  status, and from drafted tokens in the stream), every layer on the GPU and none kept on the CPU,
  the default batch sizes, no extra server arguments. Only what a server reports counts. Judged per
  machine, from the status read just before the race, so old races are judged too. The KV cache
  type is a setting of the test, as thinking is (Mani's choice): standard runs compare only at the
  same KV cache, in the race note, the Results column, History ("Same KV cache") and the score.
- The race note names each machine whose load differs; the Results tab's Standard test column is
  per machine; result files gain `machines[].standard` (version, met, deviations), optional, so the
  format version stays 1.
- **History**: "Standard tests only", on by default when the first run is one.
- **Suite score**: per machine and headline metric, the geometric mean of the machine's own numbers
  over the suite's races, in the metric's unit; one machine is enough. It "compares over time" when
  the suite is a standard suite run as such, every race finished and every race was standard;
  otherwise it says why. Suites keep each machine's standard verdict per race from now on. Past
  suites mark a standard suite by name. CSV of its own.
- **Busy GPU**: with telemetry on, a round is flagged when a machine's GPU read more than 25 percent
  busy (median) in the pause before its request.
- **Frozen prompts**: a test holds a hash of every standard prompt's text.
- Not in scope: graded answers (phases 27 and 28), a harness (phase 29), the standard verdict in runs
  sent to LLM Bench (its schema lives in the other repo).

Automated tests
- Unit: every load deviation and what does not count (f16 named, layers counted with the output
  layer, a speculative setting that fell back, unknown statuses); the race note; per-machine Results
  rows; the result file's verdict and its redaction; the history filter both ways; the standard
  suite match (order, Max tokens, mode, prefill, rounds, warm-up, statistic); the score (geometric
  mean, unmoved by another machine, every reason it does not compare, mixed sources, CSV); the busy
  flag (median, too few readings); the frozen prompt hashes.

Real machines
- A standard Speed suite on the RTX 3060 with speculative decoding off, run twice on different days:
  both scores say Yes and agree within their noise.

## Phase 27: Code correctness and code quality you can follow

**You can** race models on HumanEval, the coding benchmark other tools quote, and see how many
problems each answer actually solves, with the code run against the benchmark's own hidden tests in
a sandbox; and follow the island coding test's code check score over time. Asked by Mani on
2026-12-20 ("make it comparable to other tools, especially for the code quality and correctness of
the code"). Needs: 26. Size: L.

Why HumanEval: it is the coding benchmark the other tools and model cards report (pass@1), so a
number from here sits next to theirs. EvalPlus, BenchLoop, Maximo101's Local-LLM-Benchmark and
lm-evaluation-harness all run it or its stricter HumanEval+; MIT licence, 164 problems, standard
library only.

Scope
- **HumanEval packs**: `HumanEval` (all 164 problems) and `HumanEval · quick` (a fixed 41: every
  fourth problem, for a first look). A pack is a prompt preset whose race has one round per problem,
  every machine answering the same problem in the same round, so speed is measured as before.
- **Prompt**: EvalPlus's instruction for chat models (a self-contained Python script in a code block),
  with the problem's signature and docstring.
- **Grading**: the answer's code (the last fenced block that defines the function, the problem's own
  imports added, its signature added when only a body came) runs with the problem's own tests and
  `check(entry_point)`. Outcomes: passed, failed (a test failed), error (the code did not run),
  timed out (10 s), no code. Thinking is never graded.
- **Sandbox**: Python compiled to WebAssembly (Pyodide), in a child process under Node's permission
  model (no file writes, reads only of Pyodide's own files, no child processes or workers), with
  code generation from strings turned off, an empty environment, the JS bridge unregistered, and a
  time limit that kills and restarts it. Grading runs between rounds, never during a measurement.
- **Pass rate** (pass@1): per machine, the share of problems passed, with its 95% interval (Wilson);
  between two machines a winner only by an exact McNemar test on the problems one solved and the
  other did not (p < 0.05). In the comparison, the round table (each problem), the Results tab,
  History, the suite score, result files and CSV.
- **Code check score** of the island prompts, worked out on the server when a round ends and kept
  with the run, so it is in the Results tab and History too.
- **Standard**: each pack has standard Max tokens; a standard suite "Code" runs HumanEval · quick
  with thinking off and on.
- Not in scope: HumanEval+'s extra tests, other languages, sending pack runs to LLM Bench (its schema
  lives in the other repo).

## Phase 28: More graded tests and a llama-bench-style speed test

**You can** grade reasoning and instruction following against answer keys, check a model as a
security reviewer, and compare speed with llama.cpp's own numbers. Needs: 27. Size: L.

Scope
- **Reasoning**: a fixed subset of GSM8K (MIT), answers graded by the final number.
- **Instruction following**: IFEval-style rules a program can check (Apache-2.0 source).
- **Security review**: short code files and configs with planted vulnerabilities and clean decoys;
  findings in a fixed format (file, line, kind) scored by precision and recall against the key.
- **llama-bench-style speed**: prompt processing at 512 tokens and generation of 128, at fixed
  context depths (0, 4K, 16K), so numbers line up with what llama.cpp users post.

## Phase 29: Agentic coding with a pinned harness (only if wanted)

**You can** compare models as coding agents: OpenCode, at one pinned version and configuration,
works on a small fixture repository with a task and hidden tests, and the app grades the result.
It measures the model together with the harness, so it stays apart from the standard tests, and the
harness version is part of every result. Needs: 28. Size: L.

## Testing across phases

- **Test servers.** The stand-in Unsloth (the "mock" of earlier phases, in `test-servers/` since phase 21)
  grows phase by phase, as each phase lists. Its profiles copy the verified behaviour in PLAN.md
  section 2, including the differences between the Mac and Linux profiles. Only the tests start it.
- **Recordings.** Every phase that touches a new real route records at least one real response or stream
  from each machine and adds a test that replays it. The mock can replay recordings with their original
  timing.
- **Golden sessions.** From phase 4 on, a fixed-seed session whose metrics must stay within
  tolerance in every later phase. This catches measurement regressions.
- **Unsloth updates.** After updating Unsloth on either machine, rerun the probe and record a fresh stream
  before benchmarking. A changed route should fail the probe rather than produce wrong numbers.

## Real-machine prerequisites

| Phase | On both machines |
|---|---|
| 1 | Unsloth running, LAN access on, an API key |
| 2 | the chosen text model and quant downloaded |
| 3 to 8 | nothing new |
| 9 | the chosen STT model downloaded, whisper-server built |
| 10 | the chosen image model and quant downloaded |
| 11 | nothing new |
| 12 | removed |
| 13 | nothing new |
| 14 | nothing on the machines; an API key from each provider to race |
| 15 | nothing new |
| 16 | nothing new |
| 17 | nothing new; the results service itself comes later |
| 18 | LM Studio 0.4 or newer on the LM Studio machine, serving on the network |
| 19 | nothing |
| 20 | Docker on the controller computer |
| 21 | nothing new; the smoke tests run against any install |
| 22 | Ollama or an OpenAI-compatible server on a machine, serving on the network |

## Open questions and when they block

| Question from PLAN.md section 13 | Needed by |
|---|---|
| 1. Models, quants, and GGUF or MLX on the Mac | phase 2 real-machine script |
| 2. whisper-server on each machine | phase 9 |
| 3. Image model and quant, speed mode baseline | phase 10 |
| 4. Bundled audio or your own files | phase 9, with bundled LibriSpeech as the default |
| 5. Unsloth version per machine | phase 1, which the probe answers |

## Risks

| Risk | Phases | Mitigation |
|---|---|---|
| An Unsloth update changes a route or field | all | probe and a fresh recording after every update; recordings pin expectations |
| Wi-Fi jitter distorts client numbers | 3 to 6 | server columns, RTT per round, rounds and medians |
| The Mac runs MLX while Linux runs GGUF | 2 to 6 | pre-flight warning, provenance, decision recorded in phase 2 |
| Speculative decoding engages differently per machine | 2 to 6 | sent explicitly, off by default, read back and compared |
| Prefix cache makes later rounds look fast | 5 and 6 | cold mode by default, cache flags on every run |
| Telemetry polling slows the machine under test | 7 | off switch, cost measured once |
| Loading an image model evicts the chat model | 10 | explicit hand-off, optional reload afterwards |
| Image settings resolve differently per platform | 10 | settings read back, printed, warned about |
| A cloud key leaks or reaches the wrong provider | 14 | kept like Unsloth keys, never in results or the browser, saved keys used only for their own provider |
| A provider changes its API or model list | 14 | contracts in one module, fake providers copy them, errors shown in the provider's words |
| A shared record leaks something private | 17 | a strict schema of allowed fields, redaction, the prompt opt-in, a full preview before sending |
| A web page makes the app act for it | 17 | cross-site requests that change anything are refused |
| Docker's network adds time to the numbers | 20 | the same races compared through `npm start` and the container |
| Someone on the network uses the app, its keys or its machines | 21 | optional password, keys bound to their addresses, cross-site and host checks, strict headers |
| A machine or service answers with endless or huge data | 21 | size limits on every answer and stream, bounded parsing, word error rate skipped past a size |

## Phase record template

Save as `docs/phases/phase-NN.md`.

```markdown
# Phase NN record

- Date:
- Commit and tag:
- Unsloth version per machine:
- Machines (name, hardware, OS):
- Controller location (third machine, or which machine):

## Gate
- [ ] Clean start, dev and production builds
- [ ] Demo on mocks
- [ ] Typecheck, lint, unit, integration and end-to-end tests pass
- [ ] Real-machine script done (results below)
- [ ] No dead UI
- [ ] Earlier data still opens
- [ ] README and PLAN.md updated

## Real-machine results
Numbers, screenshots, exported files.

## Findings
Bugs, surprises, PLAN.md corrections, and follow-ups for later phases.
```
