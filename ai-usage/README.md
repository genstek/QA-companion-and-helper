# Part 4 · AI tool usage

The assignment asks for the prompt, the AI's raw response, what was changed and why, and a short
reflection. Here the same prompt goes to several tools and every answer is scored against one
shared rubric, so the tools can be compared on equal terms.

**Nothing in this folder is generated, paraphrased or simulated.** A tool without a real
`raw.md` has status `pending`, and the companion page shows it as *not run yet*.

## What each file is

| File | What it is |
|---|---|
| `prompt.md` | The single prompt used for every tool. Paste it unchanged. |
| `models.json` | The rubric (10 criteria, 0–2 each), the list of tools, their status, scores and one-line notes, and the optional LLM-judge configuration and scores. The companion page and the tests read it. |
| `RUN-PROTOCOL.md` | How to run each tool and record the run (model version, date, evidence) so the answers are traceable. |
| `judge-prompt.md` | Prompt for the LLM-as-a-judge run (blind scoring with the same rubric; returns JSON for `models.json`). |
| `judge-output.json` | The judge's reply, saved unchanged. `models.json` → `judge.mapping` says which tool each blind label (Answer A, B…) is; each tool's `judge` block is copied from here, and a test checks that it matches. |
| `<tool>/raw.md` | The tool's answer, copied in full and never edited afterwards, not even whitespace. |
| `<tool>/review.md` | Your review: verdict, a table of what you changed, improved or removed and why, and a section headed **Reflection**. The first `# ` heading is not shown on the page. |

Tools: `chatgpt/`, `claude/`, `deepseek/` and `grok/`. Gemini is the judge, not a tool under test.

Optional fields per tool: `model` (exact model and version), `run_date`, `attempt`, `evidence` (share link), and
`judge` (`{"scores": {…}, "notes": {…}}` from the LLM-judge run). The page shows them when present.

To preview the layout before real answers exist, open the page with `?demo=1`: it loads the placeholder twin in
`demo/ai-usage/` and shows a DEMO banner.

## Add a tool (4 steps, no code or test changes)

1. **Run** `prompt.md` unchanged in the tool, in a new conversation (details in `RUN-PROTOCOL.md`).
2. **Save** the full answer as `ai-usage/<tool>/raw.md`. Copy it as Markdown if the tool offers
   that. Do not edit it afterwards.
3. **Write** `ai-usage/<tool>/review.md` with a verdict, the changes table and a `## Reflection`
   section.
4. **Score** it in `models.json`: set `"status": "done"`, add `"scores"` (one value from 0 to 2
   per rubric id) and `"notes"` (one line per rubric id). A tool that is not in the list yet
   needs a new entry with `id`, `name`, `raw` and `review`.

Example of a finished entry (the structure only; the values are yours):

```json
{
  "id": "chatgpt", "name": "OpenAI ChatGPT", "status": "done",
  "raw": "ai-usage/chatgpt/raw.md", "review": "ai-usage/chatgpt/review.md",
  "scores": { "arith": 0, "ambig": 0, "layer": 0, "observe": 0, "formats": 0,
              "neg": 0, "prio": 0, "data": 0, "honest": 0, "concise": 0 },
  "notes":  { "arith": "…", "ambig": "…", "layer": "…", "observe": "…", "formats": "…",
              "neg": "…", "prio": "…", "data": "…", "honest": "…", "concise": "…" }
}
```

Then check and rebuild:

```bash
npx playwright test tests/ai-review.spec.ts   # tests are generated from models.json
python3 tools/check_submission.py             # Part 4 placeholders left in the Word document?
```

The maximum score is `rubric.length × 2`; it is computed, never hard-coded.
