# Review of the ChatGPT answer

> **Draft review, prepared with Claude from the raw answer.** The author confirms or rewrites it before it counts as their review.

## What is strong

- Boundaries to the byte: 20,000,000 + 29,999,999 = 49,999,999, then 50,000,000 and 50,000,001. The arithmetic is correct in every case.
- Nine ambiguities, including the ones that are easy to miss: the stage at which size is measured, one budget shared across HTML Editor and Upload fields, and a separate budget per document.
- The crossing-image case (30 + 25 + 10 MB) is worked out under both readings, "stop at the first overflow" and "skip and continue", and both agree that the 25 MB image must not be included.
- Expected results check the item again after a reload, not only right after the spinner stops.

## What I would change and why

1. **Shorten it.** About 2,400 words, and almost every case repeats the same expected-result lines ("no image-limit error is displayed", "images remain after reload"). I would keep these once as common expectations and leave only the case-specific lines in each case.
2. **Make the database check runnable.** It says the PostgreSQL output should match "if stored separately" and that tables must be confirmed. I would write the queries: the PostgreSQL result for the request id, and the image references in the MySQL item for the same id.
3. **Pick a default for the crossing case.** Two possible outcomes make TC-IMG-005 hard to mark pass or fail. I would use stop-at-first-overflow as the default (my assumption A2) and keep the other reading as an open question.
4. **Add a server-side check.** The user sees nothing by design, so the only evidence of a dropped image is a log line or metric. No case checks for one.
5. **Test one more format.** All cases use DOCX. I would repeat the just-above-the-limit case with a PDF and a PPT, because extraction differs per format.
6. **Use priority to separate cases.** Six of eight cases are Critical, so the label does not help decide what to run first.

## Reflection

ChatGPT produced the most complete and precise answer of the three: correct byte-level boundaries and the widest list of ambiguities. It did not invent an error message. Its weak points are length, a database check that cannot be run as written, and no check that the drop is visible to support. I would use it as a strong first draft, and cut and sharpen it before putting the cases into a test suite.
