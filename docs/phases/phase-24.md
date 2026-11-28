# Phase 24 record

- Date: 2026-11-25
- Commit and tag: branch `phase-23`, on top of phase 23; neither is committed or merged.
- Asked by Mani: "bring a way to check the code quality of the code that are written by models. add
  single html floating island coding test to the app. design the floating island in a way that be
  very descriptive of details and have night mode and day mode. and after implementation show it in
  the app to compare head to head."

## Gate

- [x] Typecheck, lint, unit, integration and end-to-end tests pass: see the counts under Results.
- [x] `npm run build`, and a race on the built app on a spare port with an empty data folder.
- [x] No-GPU tests: the stand-in machines answer a request for one HTML file with a sample page,
      a tidy one on the MLX profile and a rough one on the others, and can be given any answer to
      write word for word (`stream.answerText`).
- [ ] Real machines: not run. From this computer the RTX machine refused the stored key and the
      Lenovo did not answer, so no real model has written the coding test yet.
- [x] No dead UI: the check appears only when an answer holds code, the preview only for HTML
      pages, and a page with no Day or Night button is named when the switch is pressed.
- [x] Earlier data still opens: nothing stored changed. The check is worked out from the stored
      answer, so races recorded before show it too.
- [x] README (Check the code, Security), SECURITY.md, PLAN.md (4.1, 6, 7), ROADMAP.md (phase 24)
      and docs/share-api.md updated.

## What changed

**The coding test.** A third island preset, **Island · day and night** (`island-day-night`, 1,245
words, roughly 1,800 tokens): the medium brief with a section before its HUD that names two modes
and says how each must look. Day: a saturated sky, white clouds, crisp shadows, a sun glint on the
lake, chimney smoke, butterflies, no lamp lit. Night: dark but never black, stars, a moon with a
halo, moonlight with faint shadows, the moon's reflection, warm windows, lantern pools, the
lighthouse beam, fireflies. The page opens in day mode, paused; a Day button (`id="mode-day"`) and a
Night button (`id="mode-night"`) ease the clock to 12:00 or 00:00 over two seconds, and one night
factor fades everything. The two texts of 12 November are unchanged, since results under an id
compare only with the same text.

**Code check** (`shared/src/codeQuality.ts`, `client/src/components/CodeCheck.tsx`). Under a
finished text round whose answers hold code, one column per machine: a score out of 100, the size,
and every check with its finding in words. Delivery: one HTML file, complete, brackets match, script
parses, no placeholders, self-contained. Craft: commented, function length, nesting, line length, copied
code, `var`, debugging leftovers. Brief, for the island presets: 19 parts of the task, 21 for the
coding test, each Found or Missing in the code with its comments left out. Weights and thresholds
are in PLAN.md section 7. It works on any answer with code, the Code preset's Python included,
with the checks that need JavaScript left out.

**The pages, side by side.** **Run the pages** loads each HTML answer in a sandboxed frame from
`GET /api/sessions/:id/preview/:runId`, served with its own Content-Security-Policy. Under each
page: errors, warnings, frames per second, whether it draws on a canvas, and the first five error
messages. **Day** and **Night** press every page's own button at once; **Restart** reloads them;
**Stop** removes them. **Open alone** and **Save .html** per page.

## Results

- Max tokens per prompt: each preset fills in its own value, for thinking off and on (the island
  prompts 16,000 and 24,000, Short 256 and 2,048); a typed value stays with its prompt and
  thinking setting, and **Use it** takes the default back. The values are estimates from the size
  of each task, not yet measured on real models. The Suites tab still starts at `512, 2048`.
- First real page (a model on the MSI RTX 3090, 1,483 lines): only its HUD showed. Its module
  declares `lhGeo` and `lhMat` twice, which stops the whole script; with those renamed it still
  throws in `mergeGeometries` while building the village. The static check had passed it, so
  Delivery gained **Script parses** (acorn, a new dependency of `shared`), which names line 1025
  and sets Delivery to zero: that page now scores 53. A page opened alone shows its errors in a
  box, since no panel is around it there.
- Tests: 536 unit and integration tests (513 before), 78 browser tests (76 before).
- On the built app with two stand-in machines, one answering with a 343-line Three.js island
  written for this check and the other with the rough sample page: scores 87 and 40; the Three.js
  page loaded from jsDelivr inside the sandbox and drew with no errors; the rough page reported its
  undefined function and its blocked Google Fonts stylesheet; Night moved the first page to 00:00
  and named the second as having no Night button.
- With a password set, the frames load for a signed-in browser, and the framed page can neither
  read a cookie nor reach the API.

## Findings

- The app's own policy (`script-src 'self'`) is inherited by `srcdoc` and `blob:` frames, so a
  model's page cannot run from either. It is served by its own route with its own policy, and the
  hook that adds the security headers now leaves a header a route set itself.
- A run keeps only the first 300 characters of its prompt, so the check takes the task from the
  race's config.
- A comment that names a part (`// TODO: the river`) counted as the part until comments were left
  out of the brief's search.
- A Python block that prints `<html>` was taken for a page; only an HTML or untagged block is.
- LLM Bench refuses a preset id it does not know: it needs `island-day-night` (text `null`) in its
  `src/prompts.ts`, as it does `island-medium` and `island-large`.

Not done: the score in result files, exports and sent runs; running the Code preset's Python and
tests; a judge model that reads the code; screenshots of the pages kept with the race; the check in
the Suites report and the Results tab.
