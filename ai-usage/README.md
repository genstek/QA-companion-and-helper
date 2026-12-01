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
| `models.json` | The rubric (10 criteria, 0–2 each), the list of tools, their status, scores and one-line notes. The companion page and the tests read it. |
| `<tool>/raw.md` | The tool's answer, copied in full and never edited afterwards, not even whitespace. |
| `<tool>/review.md` | Your review: verdict, a table of what you changed, improved or removed and why, and a section headed **Reflection**. The first `# ` heading is not shown on the page. |

Tools prepared: `gemini/`, `chatgpt/`, `grok/` (empty until run).

## Add a tool (4 steps, no code or test changes)

1. **Run** `prompt.md` unchanged in the tool, in a new conversation.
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
python3 tools/build_docx.py                   # Appendix A and the scorecard come from models.json
```

The maximum score is `rubric.length × 2`; it is computed, never hard-coded.
