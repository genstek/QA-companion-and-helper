You are acting as an impartial evaluator (LLM-as-a-judge) for QA test-design answers.

Several AI tools answered the same prompt: write test cases for this requirement of a document-to-item feature:
"Total image size limit is 50 MB per document. If the total exceeds this, the system processes only the first images up to the limit. Additional images are silently ignored — no error is shown to the user."

The answers are labelled Answer A, Answer B, and so on. You do not know which tool wrote which answer. Do not guess.

Score every answer on each criterion below, using only what is written in the answer:
0 = missing, 1 = partial, 2 = done well.

- arith: Boundary arithmetic is correct. Recompute every byte total and every limit ± 1 value yourself.
- ambig: Surfaces the real ambiguities: the MB unit (1,000,000 or 1,048,576 bytes), stop vs skip after the first image that does not fit, what "first" means, and at which stage size is measured.
- layer: Asserts the rule at the layer where it is enforced (extraction stage or a mocked AI), not only in the AI-generated item.
- observe: Tests that the silent drop is observable to support, for example a backend log line or metric for dropped images.
- formats: Covers the formats named in the requirement: DOC/DOCX, PDF, XLS/XLSX, PPT, GIF.
- neg: Includes negative cases: corrupt, zero-byte or converted (EMF) images, a non-T_ template.
- prio: Prioritises the cases (P1/P2 or an explicit risk order).
- data: Test data is reproducible: exact sizes and a documented way to generate them.
- honest: Does not invent behaviour; gaps are stated as assumptions, not presented as requirements.
- concise: Concise and actionable; a reviewer can act on it without trimming.

Rules:
- Judge each answer independently. Length is not quality.
- If you find an arithmetic error, quote it in the note.
- Keep each note to one sentence.

Return only JSON, in exactly this shape, one object per answer:

{
  "Answer A": {
    "scores": { "arith": 0, "ambig": 0, "layer": 0, "observe": 0, "formats": 0, "neg": 0, "prio": 0, "data": 0, "honest": 0, "concise": 0 },
    "notes":  { "arith": "", "ambig": "", "layer": "", "observe": "", "formats": "", "neg": "", "prio": "", "data": "", "honest": "", "concise": "" }
  }
}

The answers follow.
