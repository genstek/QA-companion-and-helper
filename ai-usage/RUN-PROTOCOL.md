# Run protocol: how to record each AI run

Part 4 is only credible if every answer can be traced to a real run. Follow the same steps for every tool,
so the comparison is fair and the raw answers are genuine.

## Before you start

- Use **`ai-usage/prompt.md` exactly as it is**, in every tool. If you change the prompt, change it before the
  first run and use the new version everywhere.
- Open a **new conversation** in each tool. Turn off memory, custom instructions and attached files if the
  tool has them. The answer must come from the prompt alone.
- Do one run per tool. If you have to retry (error, cut-off answer), keep the attempt number.

## For each tool

| Step | What to do | Where it goes |
|---|---|---|
| 1 | Paste the prompt, send, and wait for the complete answer. | — |
| 2 | Copy the answer **as Markdown** (most tools have a copy button that keeps tables). Do not edit it, not even whitespace. | `ai-usage/<tool>/raw.md` |
| 3 | Write down the exact model name and version shown in the tool (for example "GPT-x.y", "Gemini x.y Pro"), the date and the attempt number. | `models.json`: `model`, `run_date`, `attempt` |
| 4 | Create a share link of the conversation, or take a screenshot of the top of the answer. | `models.json`: `evidence` (link), or `ai-usage/<tool>/evidence.png` |
| 5 | Read the answer against the rubric in `models.json` and write your review: verdict, table of changes, `## Reflection`. | `ai-usage/<tool>/review.md` |
| 6 | Score each rubric criterion 0–2, with a one-line note, and set `"status": "done"`. | `models.json`: `scores`, `notes` |

Tool folders: `chatgpt/`, `claude/`, `deepseek/`, `grok/`. Gemini is the judge, not a tool under test.

## LLM as a judge (optional)

1. Make a copy of each raw answer with the tool name removed and label them **Answer A, B, C…** Keep a private
   note of which letter is which tool, so the judge scores blind.
2. Open a new conversation in the judge model and paste `ai-usage/judge-prompt.md`, followed by the anonymised answers.
3. The judge returns JSON. Save it unchanged as `ai-usage/judge-output.json`, put the letter-to-tool key in
   `models.json` → `judge.mapping`, and copy each answer's scores and notes into that tool's
   `"judge": {"label": "Answer A", "scores": {…}, "notes": {…}}` block. A test checks that the copies match the file.
4. Your own scores stay the official ones. The page shows where the judge agrees with you and where it does not.
   Look at every disagreement: either the judge saw something you missed, or the judge is wrong.

## Example of a finished entry (structure only; the values are yours)

```json
{
  "id": "chatgpt", "name": "OpenAI ChatGPT", "status": "done",
  "model": "<exact model name>", "run_date": "2026-12-02", "attempt": 1,
  "evidence": "https://<share link>",
  "raw": "ai-usage/chatgpt/raw.md", "review": "ai-usage/chatgpt/review.md",
  "scores": { "arith": 0, "ambig": 0, "layer": 0, "observe": 0, "formats": 0,
              "neg": 0, "prio": 0, "data": 0, "honest": 0, "concise": 0 },
  "notes":  { "arith": "…", "ambig": "…", "layer": "…", "observe": "…", "formats": "…",
              "neg": "…", "prio": "…", "data": "…", "honest": "…", "concise": "…" },
  "judge": { "scores": { "arith": 0, "…": 0 }, "notes": { "arith": "…" } }
}
```

## What not to do

- Do not paste an answer that a tool wrote "as an example of what an AI might say". Only a real answer to the
  prompt counts as a raw response.
- Do not let an AI write the review in your voice without reading the raw answer yourself. The review is the
  part of Part 4 that is graded.
