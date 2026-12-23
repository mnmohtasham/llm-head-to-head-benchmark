# Phase 30 record

- Date: 2026-12-22
- Branch `phase-30`, version 3.1.0.
- Asked by Mani, who wanted to know what checks the quality of the pages models write, and said yes
  to automatic page checks and a blind vote.

## Gate

- [x] Typecheck, lint, build; unit and integration tests: 671.
- [x] Browser tests: 78, among them the page check and a blind vote on running pages.
- [x] `npm run smoke` and `npm run smoke:docker`.

## What changed

- **Page check** for the three island prompts: `shared/src/pageCheck.ts`, `PageCheck.tsx`, a route and
  the metric `pageScore`. It judges whether a page works, never whether it is beautiful.
- **Blind vote**: it was there since phase 8, but showed a page as its code. Now both pages run, a
  vote needs them to have been run, and page votes have their own line in the tally.

## Clean-up, speed and a security audit (23 December)

Asked for by Mani, on the whole repository, before the push.

Security, fixed:

- **Errors showed file paths.** With the page built, as in every real install, an error inside the
  server was answered by Fastify's own handler, with the error's text and paths on the computer. The
  app's handler was set too late to apply. It is now set first, and tested.
- **Answers that froze the server.** Reading an answer that repeats itself (line breaks, spaces,
  dots) took the square of its length: about 0.9 s at 40,000 characters. All of these now take time
  in proportion (`shared/src/text.ts`, `shared/test/hostile.test.ts`). Old and new code agree on all
  210 real answers of the live app and on 160,000 random ones, so no score changes.
- **Packages.** `npm audit` found one critical, two moderate and one low advisory; now none.

Speed:

- The JavaScript parser, a third of the shared code, loads only for an answer with code in it.
- A saved race stays in memory once opened, so opening it again and running its pages is faster.
- Against the version before, taking turns, on a processor slowed four times: Machines loads in 191 ms
  (was 286), Text in 411 (was 451), Results is unchanged. Opening a 3.8 MB race again takes 16 ms (was
  32). Fetching the other tabs' code ahead was tried, gained nothing and was left out.
- The round table is drawn again only when a run ends, not with every piece of text.

Clean-up: unused functions and exports removed, one copy of the route helpers and the id pattern,
and the code check in a file of its own (`shared/src/codeCheck.ts`).

Looked at and sound: sign-in and sessions, saved keys and where they are sent, the page and grader
sandboxes, the Docker image, the GitHub workflows, CSV and Markdown exports, file names from ids.
Most CodeQL alerts still open are in the stand-in test servers, which are not part of the app.

## Tried on real pages

The 11 island pages of the 8 island races in the live app (a copy), in Chrome with software
rendering, twice, with the same scores:

- 2 pages draw, move and change to night, and score 75: each has one broken shader.
- 6 pages stop at an error in their code and score 0.
- 3 pages come from answers that never finished. They stay blank with no error, which at first
  earned 25; a page that shows nothing now scores 0, and unfinished answers are not checked.

No real page has scored 100 yet, so only the stand-in's page shows that a perfect page can.

## Follow-ups

- Colour and brightness come from one picture of 96 by 60 cells. A page can pass with a poor island.
