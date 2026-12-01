# QA Home Assignment · Companion

Submission material for the **QA Engineer technical home assignment**
("AI-Powered Document-to-Item Creation with Image Support"): the written answers, the Word
document to submit, an interactive companion page, reproducible test data and automated checks.

Companion page (GitHub Pages, once enabled): <https://genstek.github.io/QA-companion-and-helper/>

## What / Where

| What | Where |
|---|---|
| Written answers, Parts 1–4 (source of truth) | `docs/ANSWERS.md`, rendered in the **Full answers** tab |
| Official submission (Word) | `docs/QA_Home_Assignment_Gennady_Glukhov.docx`, built by `tools/build_docx.py` |
| Companion page | `index.html`, `assets/app.js` (tabs, hash routing, demo mode), `assets/style.css` |
| Part 2 test-case explorer: filters, risk × test traceability with gaps | **Part 2 · Test cases** tab: `assets/explorer.js`, data in `data/traceability.json` |
| 50 MB lab: which images survive under each reading of the rule; byte-exact DOCX/PNG downloads | **50 MB lab** tab: `assets/lab.js`, `assets/limit-rule.js`, `assets/fixtures.js` |
| Part 3 incident lab: failure simulator, log triage, DB reconcile, Go/No-Go builder | **Part 3 · Incident lab** tab: `assets/incident.js`, `assets/incident-sim.js`, data in `data/incident.json`, `data/go-no-go.json` |
| Which tool for which automated test | **Automation** tab: `assets/tools-guide.js`, data in `data/automation-tools.json` (to be filled) |
| Part 4 AI review: one tool, compare two, LLM judge vs human | **Part 4 · AI review** tab (`#ai-review`): `assets/ai-review.js`, data in `ai-usage/` |
| Prompt, rubric, tool list, judge prompt, run protocol, raw responses and reviews | `ai-usage/` (see [`ai-usage/README.md`](ai-usage/README.md), [`RUN-PROTOCOL.md`](ai-usage/RUN-PROTOCOL.md)) |
| How to fill each feature (data file schemas) | [`data/README.md`](data/README.md) |
| Placeholder data for layout preview (`?demo=1`, clearly labelled) | `demo/` |
| One offline HTML file with everything inlined | `python3 tools/build_single_html.py` → `dist/qa-companion.html` (also a CI artifact) |
| Test data for the 50 MB rule (exact-size images, DOCX, manifest) | `test-data-factory/` (see [its README](test-data-factory/README.md)) |
| Part 3 helpers: log triage, PostgreSQL/MySQL reconcile | `tools/log_triage.py`, `tools/reconcile.py`, samples in `tools/samples/` |
| End-to-end tests of the page (Playwright, `data-testid` selectors) | `tests/*.spec.ts`: **76 tests** (69 desktop + 7 mobile) |
| Python tests (factory, oracle, tools, docx and single-file builds) | `test-data-factory/test_*.py`, `tools/test_*.py`: **51 tests** |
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

## Build the Word document

```bash
python3 tools/build_docx.py          # add --pdf for a LibreOffice PDF in docs/_build/
```

The script assembles a copy of `docs/ANSWERS.md`, filling the Part 4 scorecard and Appendix A
from `ai-usage/models.json`, and then runs:

```bash
cd docs
pandoc _build/ANSWERS.assembled.md --columns=40 --lua-filter=br.lua --reference-doc=reference.docx \
  -o QA_Home_Assignment_Gennady_Glukhov.docx
zip -d QA_Home_Assignment_Gennady_Glukhov.docx '*/' || true
```

It also lists any remaining `TODO (author)` notes.

## Before submitting

Part 4 needs real input that only the author can provide:

1. Run `ai-usage/prompt.md` unchanged in Gemini, ChatGPT and Grok, and save each answer as
   `ai-usage/<tool>/raw.md`.
2. Write `ai-usage/<tool>/review.md` and add the scores to `ai-usage/models.json`.
3. Replace the `TODO (author)` notes in `docs/ANSWERS.md` sections 4.2–4.5.
4. Rebuild the .docx and check it (`python3 tools/build_docx.py --pdf`).

## Publish the page

In the GitHub repository settings, open **Pages** and set *Source: Deploy from a branch* to
`main` / `(root)`. `.nojekyll` is already in place.
