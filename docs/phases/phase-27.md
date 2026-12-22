# Phase 27 record

- Date: 2026-12-20
- Branch `phase-26`, on top of phase 26's uncommitted work; version 2.7.0. Not committed yet.
- Asked by Mani: "update the plan and then start implementing whatever necessary to make it
  comparable to other tools. Especially for the code quality, and correctness of the code."
- Before it, a survey of other local benchmarks (llama-bench, llama-benchy, BenchLoop, homebench,
  Maximo101's Local-LLM-Benchmark, llm-bench.io, LocalScore, lm-evaluation-harness, GuideLLM,
  AIPerf) found that none races machines head to head as Model Duel does, and that graded answers
  were the largest gap. HumanEval is the coding benchmark they and model cards report as pass@1.

## Gate

- [x] Typecheck, lint, unit and integration tests: 610 (591 at the end of phase 26).
- [x] Browser tests: 80 passed (79 before), among them a HumanEval · quick race of two stand-ins.
- [x] `npm run build`, `npm run smoke` against the built app on port 3160, on a copy of `data/`.
- [x] Docker: an image built as `llm-h2h:phase27-check` (then removed) ran the sandbox as the
      `node` user with no network: a correct answer passed, the Function-constructor escape and a
      read of `/app/data/machines.json` failed. The image grows by 15 MB (Pyodide).
- [x] Earlier data still opens: new fields are optional; races without grades show no new rows.
- [ ] Real machines: not run. A HumanEval · quick race needs Mani's go-ahead and loaded models.

## What changed

- **HumanEval packs** (`shared/src/packs.ts`, `server/src/packs.ts`): presets `humaneval` (164)
  and `humaneval-quick` (41, every fourth), a round per problem, EvalPlus's chat instruction, latency
  mode only, standard Max tokens 2,048 off and 8,192 on. Data from openai/human-eval (MIT), in
  `server/src/presets/humaneval.json` with its licence beside it; `THIRD_PARTY_NOTICES.md`.
- **Grader** (`server/src/grader.ts`, `server/grader/sandbox.mjs`, `server/src/grading.ts`): Pyodide
  314.0.8 in a child process under Node's permission model, code generation from strings off, an
  empty environment, the JS bridge unregistered, builtins and modules restored after each answer,
  10 s limit. Every one of HumanEval's 164 reference solutions passes in it (about 6 s for all).
- **Pass rate**: metric `pass` (100 or 0 a round, always averaged: pass@1), judged by an exact
  McNemar test (`pairedGate`, p < 0.05) instead of the noise gate; `packSummary` with Wilson
  intervals; the race's "HumanEval: hidden tests" panel, ✓ and ✗ in the round table, the problem
  and its error in each run's measurements; in Results, History, suites (standard suite "Code
  correctness") and result files (`rounds[].runs[].grade`, verdict `reason: 'test'` with `p`).
- **Code check score** kept with each run (`codeCheck`) when its round ends, as metric `codeScore`:
  in Results and History.
- Stand-ins answer HumanEval prompts: the tidy one with the reference solution, the rough one with
  a stub.
- Races of the packs are not sent to LLM Bench; records leave the new metrics out.

## Findings

- Pyodide's NODEFS calls `process.binding('constants')`, which Node's permission model denies; the
  sandbox shims that one call.
- Removing `js` from `sys.modules` alone is not enough (Python can pop the entry and import it
  again), and with the JS bridge unregistered the Function constructor still reached JavaScript
  through any proxy's `constructor`; `--disallow-code-generation-from-strings` closes that.
- Node 22's permission model has no network rule, so the residual risk is network access from
  code that finds a new way into JavaScript; SECURITY.md says so.
- Published HumanEval numbers often use greedy decoding; Model Duel's standard sampling is
  temperature 0.6, so expect a few points' difference.
