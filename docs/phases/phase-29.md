# Phase 29 record

- Date: 2026-12-22
- Branch `phase-28`, version 3.0.0, on top of phase 28.
- Asked by Mani: "brain storm and add more tests like testing how smart is it, how capable to
  understand physics, how capable of doing math, and etc. propose and let me cchoose which one to
  implement". Of 12 proposed he chose all 12, and a separate deep suite for the scoring.

## Gate

- [x] Typecheck, lint, build; unit and integration tests: 647.
- [x] Browser tests: 77, among them a whole Deep suite on two stand-ins.
- [x] `npm run smoke` and `npm run smoke:docker`.
- [x] The hashes of the five earlier packs and of every earlier prompt are unchanged.

- [ ] Real machines: not run. How hard the tests are for real models is unknown until then.

## What changed

- **Twelve packs** of 20 problems (`server/src/presets/packs`): maths, physics, intuition, science,
  patterns, tricks, spatial, planning, honesty, tools, bugfix, languages.
- **Checks**: a number within 2 percent in its unit, a plan carried out (`shared/src/plans.ts`), a
  tool call compared as JSON (`shared/src/toolcalls.ts`), and an answer with accepted wordings.
- **Suites**: Deep and Deep · thinking. The Scorecard keeps its five skills, and its scores.
- **Report**: more than six skills get a table of their own; Honesty counts made up and held back.
- Languages: Mani named none, so Finnish, German, Spanish and Farsi were picked.

## How the keys were checked

- Maths, physics, spatial, planning and patterns: a second solver in Python, which read only the
  prompts of the last three, agreed on all 100. It tried more pattern rules than the generator has.
- Bug fixing: each solution passes its hidden tests in the sandbox, and each broken version fails.
- Science, intuition, tricks, honesty, tools and languages: written by hand and read through once
  more by their author, not by anyone else. The language tasks have not been read by a native speaker.

## Follow-ups

- Run Deep on both real machines. A test near 0 or 100 percent for every model needs a new id with
  other problems, not an edit.
