# Phase 26 record

- Date: 2026-12-20
- Branch `phase-26`, from `phase-25` at ceeb702 with phase 25's uncommitted preview fixes still in
  the working tree; version 2.6.0. Not committed yet.
- Asked by Mani: "Read this repo and tell me what is wrong with my tests ... plan and start
  applying it. I need a standard tool that I can compare different results through time. So make
  it as standard as possible", and later "eliminate all those variables that are not related to
  the model itself, like using different harnesses".
- Read as: the benchmark tests (prompts, conditions, suites, summaries), as in phase 25.

## Gate

- [x] Typecheck, lint, unit and integration tests: 589 (569 at the start of the phase).
- [x] Browser tests: 79 passed (`E2E_APP_PORT=3150 E2E_AUTH_APP_PORT=3151`).
- [x] `npm run build` and `npm run smoke` against the built app on port 3160, on a copy of
      `data/`.
- [x] Earlier data still opens: the built app on a copy of the live Docker app's data folder
      (52 races, 2 suites) lists every run and suite, and judges every text run under version 2.
- [x] No dead UI: the score shows only for a finished suite; "Standard tests only" only when the
      history starts from a standard run.
- [ ] Real machines: not run. A standard Speed suite needs a model loaded with speculative
      decoding off; several of Mani's machines run MTP today.

## What the review found

1. No answer is graded. Short, Puzzle and Code are timed but never checked; the island code check
   reads the code and its score is not stored. Quality cannot be followed over time. (Phase 27.)
2. Standard v1 judged only the request. The load (speculative decoding, KV cache, layers off the
   GPU, batch sizes) was compared only between the machines of one race.
3. The suite index is relative to the best machine of the same suite: it moves when a machine
   joins and a machine alone has none.
4. Nothing saved the standard verdict: not result files, not suites; History mixed standard and
   other runs.
5. Nothing noticed another program using the GPU before a request; no driver version is recorded.
6. Nothing stopped a standard prompt's text from changing under its id but a comment.
7. The app has no harness and should not get one in the standard tests: every model gets the same
   raw request, which is what keeps the harness out of the comparison.

## What changed

- **KV cache as a setting of the test** (`kvCacheSetting`, `kvCacheKey`): not a deviation, but kept
  beside the verdict and matched by History (`sameKvCache`), the Results column and the score.
- **Standard conditions, version 2** (`shared/src/standard.ts`): `loadDeviations(status)` and
  `machineLoadDeviations(status, runs)`, which also count drafted tokens seen in a run's own
  timings as speculative decoding. `runStandardDeviations` joins request and load. The race note
  (`raceStandardNote`) names each machine whose load differs.
- **Results rows** judge each machine by its own load. **Result files** gain
  `machines[].standard` = `{version, met, deviations}`, optional, paths redacted; the JSON Schema
  is regenerated.
- **History**: `standardOnly`, on by default, effective when the first run is standard.
- **Suite score** (`suiteScore`, `suiteScoreCsv`, `standardSuiteOf`): the geometric mean of each
  machine's own numbers, with whether it compares over time and why not. Suites save each
  machine's `standardDiff` per race from now on. `SuiteSummary.standard` names a standard suite,
  shown as a tag in Past suites.
- **Busy GPU flag** (`busyFlags`, `BUSY_GPU_PCT` 25, at least 3 readings, pause at least 1.5 s):
  the median GPU use between half a second into the pause and the request.
- **Frozen prompts**: `server/test/presets-frozen.test.ts` holds a hash of every standard prompt.
- README (Standard tests, Rounds, Suites, History, Result files), PLAN.md (5.16, 7.4),
  ROADMAP.md (phases 26 to 28), docs/result-format.md.

## Findings

- Mani's real races, judged under version 2 (copy of the live data, 45 text runs): none is a
  standard test. 42 used Max tokens other than the standard (30,000 and 60,000 on the coding
  prompts), 39 a q4_0 or q8_0 KV cache, 21 speculative decoding (auto, mtp, mtp+ngram), 6 fewer
  than 3 rounds. Two runs drafted tokens while their status said otherwise, which the stream check
  caught.
- The q4_0 KV cache is how Mani fits 27B models with long contexts. Asked whether a quantized KV
  cache should break the standard or be a setting runs must match, he chose the recommendation
  (a setting): the KV cache is kept beside the verdict and every comparison keeps to one.
- Unsloth Studio's installed backend has `GET /api/system/live`, whose `software` holds
  `nvidia_driver`, `cuda` and `rocm`. Model Duel does not read it yet; reading it at probe time
  would let History mark driver updates.
- LLM Bench does not receive the standard verdict: its schema lives in the other repository.
