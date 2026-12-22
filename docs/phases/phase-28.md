# Phase 28 record

- Date: 2026-12-22
- Branch `phase-28`, version 3.0.0.
- Asked by Mani: "I no longer neew transcribe and image tab. remove them from the ap / rethink the
  llm/text tests and improve them. improve evaluation and scoring system"

## Gate

- [x] Typecheck, lint, unit and integration tests: 614.
- [x] Browser tests: 76, among them a Security review race and a whole Scorecard suite on two
      stand-ins. `E2E_COPY` runs copies of them side by side; all six parts take about a minute.
- [x] `npm run build`; `npm run smoke` and `npm run smoke:docker`.
- [x] Earlier data still opens: on a copy of the live data with unreachable machine addresses, all 43
      text races open, the 10 image races are skipped with one log line, and no session, result,
      image, probe or suite file changed.
- [x] Both published JSON Schemas are unchanged.
- [ ] Real machines: not run. How hard the new packs are for real models is unknown until then.

## Why

His one HumanEval · quick race ended 39 and 40 of 41, so it cannot tell his models apart. Of the
other prompts none was graded. The suite score averaged each metric over unlike prompts.

## What changed

- **Removed**: transcription and image generation, from the tabs to the test servers.
- **Packs** (`server/src/presets/packs`): reasoning 40, instructions 30, code-hard 20, security 30,
  recall 20. Graders in `shared/src/{answers,rules,findings}.ts`.
- **Speed prompts** `speed-4k` and `speed-16k` beside `fixed-length`, now labelled Speed · short.
- **The Code prompt** is graded by hidden tests; its text is unchanged.
- **Standard version 3**: temperature 0 for graded tests without thinking.
- **Scorecard** (`shared/src/scorecard.ts`) in place of the suite score, and a board of all of them.
- **LLM Bench** is not sent the graded tests or the two new speed prompts, which it does not know.

## How the keys were checked

- Reasoning and recall: a second solver, written apart in Python, agreed on all 60 answers.
- Code · hard: every reference passes in CPython and in the sandbox; broken variants of the
  references were run against the tests, and tests added where one survived.
- Instructions and security: every reference reply passes its own key.

## Follow-ups

- Run the Scorecard on both real machines. If a pack comes out near 0 or 100 percent for every
  model, it needs a new id with harder or easier problems, not an edit.
- Images of the removed image races stay in `data/images`; the app no longer lists or deletes them.
