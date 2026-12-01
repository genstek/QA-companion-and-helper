# QA Home Assignment · Companion

Submission material for the **QA Engineer technical home assignment**
("AI-Powered Document-to-Item Creation with Image Support"): the written answers, the Word
document to submit, an interactive companion page, reproducible test data and automated checks.

Companion page online: <https://genstek.github.io/QA-companion-and-helper/> (the same page as `qa-companion.html`).

## For reviewers

- **The submission is the PDF.** Its Word source is `docs/QA_Home_Assignment_Gennady_Glukhov.docx`;
  everything else here is optional supporting material.
- **Interactive companion:** `qa-companion.html`, sent as a zip with the PDF (also built by CI as the
  `qa-companion-html` artifact), or online at the link above. The file is self-contained and works offline in
  Chrome or Edge.
- **Part 4 material:** [`ai-usage/`](ai-usage/): the prompt, the four raw answers (unedited), my reviews
  and scores, and the blind LLM-judge output.
- **How this repository was made:** I built it with Claude Code, as Part 4.2 of the document says; the
  commits signed "Claude" are that work. How I used AI for the answers themselves is also in Part 4.2.
- Nothing here was run against the real product. The test data and the simulation illustrate the test
  cases and the Part 3 failure.

## What / Where

| What | Where |
|---|---|
| **Official submission (Word), the source of truth** | `docs/QA_Home_Assignment_Gennady_Glukhov.docx`: edited in Word, sent as is |
| Answers as Markdown for the page and tests (generated) | `docs/ANSWERS.md`, from the .docx by `tools/sync_answers.py`; shown in the **Full answers** tab |
| Pre-submission check: placeholders, invisible characters, properties | `tools/check_submission.py` |
| Companion page | `index.html`, `assets/app.js` (tabs, hash routing, demo mode), `assets/style.css` |
| Part 2 test-case explorer: filters, risk × test traceability with gaps | **Part 2 · Test cases** tab: `assets/explorer.js`, data in `data/traceability.json` |
| 50 MB lab: which images survive under each reading of the rule; byte-exact DOCX/PNG downloads | **50 MB lab** tab: `assets/lab.js`, `assets/limit-rule.js`, `assets/fixtures.js` |
| Part 3 incident lab: failure simulator, log triage, DB reconcile, Go/No-Go builder | **Part 3 · Incident lab** tab: `assets/incident.js`, `assets/incident-sim.js`, data in `data/incident.json`, `data/go-no-go.json` |
| Which tool for which automated test | **Automation** tab: `assets/tools-guide.js`, data in `data/automation-tools.json` |
| Part 4 AI review: one tool, compare two, LLM judge vs human | **Part 4 · AI review** tab (`#ai-review`): `assets/ai-review.js`, data in `ai-usage/` |
| Prompt, rubric, tool list, judge prompt, run protocol, raw responses and reviews | `ai-usage/` (see [`ai-usage/README.md`](ai-usage/README.md), [`RUN-PROTOCOL.md`](ai-usage/RUN-PROTOCOL.md)) |
| How to fill each feature (data file schemas) | [`data/README.md`](data/README.md) |
| Placeholder data for layout preview (`?demo=1`, clearly labelled) | `demo/` |
| One offline HTML file with everything inlined | `python3 tools/build_single_html.py` → `dist/qa-companion.html` (also a CI artifact) |
| Test data for the 50 MB rule (exact-size images, DOCX, manifest) | `test-data-factory/` (see [its README](test-data-factory/README.md)) |
| Part 3 helpers: log triage, PostgreSQL/MySQL reconcile | `tools/log_triage.py`, `tools/reconcile.py`, samples in `tools/samples/` |
| End-to-end tests of the page (Playwright, `data-testid` selectors) | `tests/*.spec.ts`: **87 tests** (80 desktop + 7 mobile) |
| Python tests (factory, oracle, tools, sync, readiness check, single-file build) | `test-data-factory/test_*.py`, `tools/test_*.py`: **46 tests** |
| CI | `.github/workflows/ci.yml` |

The page uses plain HTML and ES modules: no framework, no build step, and its only dependency
is the vendored `assets/vendor/marked.esm.js` (marked 18.4.0, MIT).

## Real data and demo data

Every interactive feature reads a data file (see [`data/README.md`](data/README.md)), so filling the page means
adding files, not changing code. Features whose content does not exist yet show an empty state. To preview their
layout, open the page with **`?demo=1`**: it loads the lorem-ipsum placeholders from `demo/` and shows a
"DEMO DATA" banner. Demo data is never shown without that parameter, and none of it is an AI output.

## Run locally

```bash
npm ci
npm run serve        # http://127.0.0.1:4173
```

```bash
python3 -m pytest -q test-data-factory tools
```

```bash
npx playwright test
```

If Playwright cannot download Chromium, point it at an installed browser:
`CHROME_PATH=/path/to/chrome npx playwright test`.

## The Word document

`docs/QA_Home_Assignment_Gennady_Glukhov.docx` is the submission. Edit it in Word, then:

```bash
python3 tools/sync_answers.py        # regenerate docs/ANSWERS.md for the page (needs pandoc 3.1.3)
```

```bash
python3 tools/check_submission.py    # lists placeholders and invisible characters; exit 1 if not ready
```

CI fails if `ANSWERS.md` is out of date and prints the readiness report on every run.

## Before submitting

1. `python3 tools/check_submission.py` reports 0 blockers (placeholders, invisible direction marks
   around the Hebrew test strings, document properties).
2. `python3 tools/sync_answers.py`, so the page shows the current text of the document.
3. Open the .docx in Word, save it, and export it as PDF (`QA_Home_Assignment_Gennady_Glukhov.pdf`).
   The PDF is the file to send.

To add or re-run an AI tool for Part 4, follow [`ai-usage/README.md`](ai-usage/README.md) and
[`ai-usage/RUN-PROTOCOL.md`](ai-usage/RUN-PROTOCOL.md).

## Publish the page

GitHub Pages serves `main` / `(root)` at <https://genstek.github.io/QA-companion-and-helper/>, updated on
every merge (Settings → Pages). `.nojekyll` keeps GitHub from processing the files.
