# Phase 25 record

- Date: 2026-11-29
- Commit and tag: branch `phase-25`, from `main` at 68d7c4b; version 2.5.0.
- Asked by Mani: "go research in internet and normalize and standardize the tests and test suits.
  after research plan and update documents and then implement and commit the changes. also do bug
  sweeping and fix bugs and make it a production ready app".
- Read as: the benchmark tests the app runs (its prompts and their conditions) and its suites,
  not the app's own automated tests.

## Gate

- [x] Typecheck, lint, unit, integration and end-to-end tests pass: 565 unit and integration tests
      (536 before), 79 browser tests (78 before).
- [x] `npm run build`, and the smoke test against the built app on a spare port.
- [x] No-GPU tests: everything new runs against the stand-in machines.
- [ ] Real machines: not run. No real model has raced a standard suite yet, so the standard Max
      tokens values are still estimates from the size of each task.
- [x] No dead UI: the suite index appears only for a finished suite of two or more machines; the
      standard note only under a finished text race.
- [x] Earlier data still opens: started on a copy of the real data folder. Nothing stored changed
      shape: a suite file gains `standardMaxTokens`, false when missing, and the standard verdict
      is worked out from what a race was asked for, so the 10 earlier runs there are judged too.
- [x] README (Standard tests, Run a benchmark suite, Rounds), PLAN.md (5.14, 5.16, 7.4, 8),
      ROADMAP.md (phase 25) and SECURITY.md updated.

## What the research said

- **Definitions differ between tools**, so numbers compare only when both the definition and the
  workload match. GenAI-Perf leaves the first token out of inter-token latency and LLMPerf counts
  it in; GenAI-Perf's system tokens per second runs from the first request to the last response,
  LLMPerf's over the whole benchmark. NVIDIA's guide says to compare only where definitions agree.
  <https://docs.nvidia.com/nim/benchmarking/llm/latest/metrics.html>
- **Fixed workload shapes.** llama.cpp's llama-bench defaults to 512 prompt tokens and 128
  generated, five repetitions, reported as a mean with its standard deviation.
  <https://github.com/ggml-org/llama.cpp/tree/master/tools/llama-bench>
  Artificial Analysis measures at fixed input lengths (1k, 10k, 100k tokens) and defines output
  speed over the whole request, thinking tokens included.
  <https://artificialanalysis.ai/methodology/performance-benchmarking>
  MLPerf Inference fixes the dataset and bounds time to first token and time per output token,
  with an Offline scenario for raw throughput and a Server scenario for interactive load.
  <https://github.com/mlcommons/inference_policies/blob/master/inference_rules.adoc>
- **Load profiles.** GuideLLM names synchronous, concurrent, throughput and sweep profiles and
  leaves a warm-up share out of the measurement. <https://github.com/vllm-project/guidellm>
- **Repetitions.** Results vary between runs even at temperature 0 with a fixed seed; two to
  five repetitions give most of the gain, and a result should come with its spread.
  <https://arxiv.org/abs/2410.03492>, <https://arxiv.org/html/2509.24086v1>
- **Summing a suite up.** A suite of unlike tests is summed up with the geometric mean of
  normalised ratios, as SPEC does: it is the one mean whose ranking does not depend on which
  machine is the reference (Fleming and Wallace, "How not to lie with statistics", 1986).

Model Duel already had most of this: explicit sampling, a warm-up, rounds with medians and
spread, cold prefill, a fixed-length prompt, stated definitions. What was missing was a name for
"the same test", limits that fit each prompt, and a way to sum a suite up.

## What changed

**Standard conditions, version 1** (`shared/src/standard.ts`). A standard test is a standard prompt
with its own Max tokens for its thinking setting, the default sampling, cold prefill, a warm-up and
at least 3 rounds. `standardDeviations` lists how a race differs. The race's report says "Standard
test (v1)" or "Not a standard test: …", and the Results tab has a Standard test column and filter.

**Suites.** Max tokens is **Standard** by default: each race takes its prompt's value, so a suite
is prompts by thinking settings. **Your own** keeps the list of values as an axis. Four standard
suites fill the form: Quick, Speed, Coding and Full.

**Suite index.** Per machine and headline number, the geometric mean over the suite's races of the
machine's number against the best machine's in that race, as a percentage, with a CSV of its own.

**Spread.** Each cell of the comparison adds the coefficient of variation as ±%, and "noisy" above
5 percent.

**A glossary** in the README maps Model Duel's metric names to TTFT, ITL, TPOT, output speed and
llama-bench's `pp`.

## The sweep

Three reviews, of the server, the page and the shared logic, each read-only; every finding was
checked against the code before it was changed. 42 findings: 37 fixed, two of them in part, and 5 left, each with its reason below.

Server, fixed: a failed write left its temporary file; a load could start beside another load or
a race when both were asked for while the model list was read; LM Studio and Ollama loads did not
hold a race back; a race deleted while a vote was being saved came back; a machine could be
deleted under a running race, which cost the race its telemetry; stopping the app during a chat
model's reload hung until it was killed; a race stopped by an error left its requests running;
one unreadable race ended result files for every later one; a stream whose reader stalled was
buffered without end; streams stayed open after signing out; a repeated `machines` key answered
500; two saves of `auth.json` could land out of order.

Page, fixed: the LM Studio and Ollama panes lost a load in progress after a tab switch; the
reasoning effort was sent but hidden for models that always think; choosing the same file again
after a failed upload did nothing; the Load dialog's model changed as machines were unticked;
the telemetry chips froze for good after one answer that was not a stream; sections opened by
hand closed themselves; two identical GPUs shared a key; the vote count was stale after leaving
a blind vote; an error about one race stayed while another was shown; a blind vote carried over
to another race; pre-flight said "Checking" for the whole of a race.

Shared logic, fixed: word error rate dropped every letter outside a to z, so a Russian
transcript scored 0%; a pattern in the code check took 9 seconds on a page of blank lines and
would freeze the tab; the code check failed valid code (rest parameters as placeholders, a
division after `++` and JSX as unmatched brackets, a link and a comment as network loads) and
missed a fence with a title, so the page was not found; the allowed-address rule matched any
host with the version in its path; public result files kept raw error events unredacted, and
redaction missed home folders with spaces, other providers' keys and bearer tokens; the blind
tally gave every vote to one side when both machines ran the same model; a cut-off WAV header
threw; "1,000" was read as "one zero"; an infinite ratio went into a result; `8888` was accepted
as the address 0.0.34.184; a time of 9.96 ms read "10.0 ms"; runs with different sampling were
compared as like for like.

**The winner rule changed.** Ranges that do not overlap now name a winner only when both machines
have 5 rounds or more (2 before). A simulation of two identical machines with 1 percent of noise
gave a "win" by ranges in 33 percent of 2-round races and 10 percent of 3-round ones, the default,
against under 1 percent with 5. A gap of more than 10 percent still wins at any number of rounds.
Earlier races read with the new rule may show a tie where they showed a win.

Left as they are:
- Decode speed assumes one token per chunk. A change that estimated the first chunk's tokens moved
  a recorded stream's speed by 5 percent, and the measurement was validated against two real
  machines, so it stays; a server that batches tokens reads fast unless it reports its own speed,
  which the headline then uses.
- The live Total on the Transcribe and Image panes uses the server's clock, so a browser on
  another computer whose clock differs shows it off until the run ends.
- The Results index and the export of a running race read large files on the event loop.
- A probe or a load record written just after its machine's address changed can outlive it.
- Two sends that finish together can save `share.json` out of order (fixed for `auth.json`).
- Word error rate near zero: one wrong word in 190 against none is still a "win" by ratio.
- The panes show "No model loaded" for the moment between Start and the first round.

## Findings

- Dependabot bumps of `codeql-action/init` and `/analyze` fail CI alone and pass together.
- `@types/node` 26 drops `IntervalHistogram` from `perf_hooks`; the types stay on 22, the Node the
  app runs on.
- LLM Bench needs `island-day-night` (text `null`) in its `src/prompts.ts`, and may want the
  standard verdict of a run: a run sent today does not carry it.

Not done: a race of two real models on a standard suite; the standard verdict in result files and
sent runs; standards for transcription and image races.
