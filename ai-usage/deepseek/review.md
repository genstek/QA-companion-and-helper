# Review of the DeepSeek answer

> **Draft review, prepared with Claude from the raw answer.** The author confirms or rewrites it before it counts as their review.

## How the answer came back

DeepSeek did not reply with test cases alone. It returned Python code that builds a Word file with a whole Part 4: an example "AI response" that it made up, with planted mistakes, a critique of that example, and then its own test cases as the corrected version. Only DeepSeek's own test cases and open questions are kept here, word for word. The made-up example is left out, because it is not an answer to the prompt.

## What is strong

- It checks the log in a test. TC-03 asks for the processing log line for the request id and treats a missing log entry as an observability defect. No other AI answer in this comparison checks this in a test; the others only ask about it.
- The test data is labelled: images IMG-01 to IMG-12 and text keywords P01 to P11. A tester can prove which images were kept, and TC-03 also checks that the text after a dropped image is still there.
- It does not guess undefined outcomes. The later small image (TC-04), the text-only Screenshot field (TC-06) and the single 60 MB image (TC-05) are marked "pending Q1/Q2/Q4, do not pass or fail".
- TC-07 compares PostgreSQL with MySQL for the same request id and also looks for orphan results and duplicate items, the same failure class as the Part 3 incident.
- The arithmetic is right: 45.0 + 4.0 = 49.0 MB, IMG-11 would make 51.0 MB, and IMG-12 (0.5 MB) fits in the 1.0 MB that is left.

## What I would change and why

1. **Put the boundaries one byte apart.** Under its own decimal assumption, 49.9 / 50.0 / 50.1 MB are 100,000 bytes apart, so a wrong comparison (`<` instead of `<=`) passes every case. I would use 49,999,999 / 50,000,000 / 50,000,001 bytes, as in my TC-05.
2. **Add the missing ambiguities.** It does not ask at which stage the size is measured (the image inside the document or the extracted file), whether exactly 50 MB is still allowed (TC-02 assumes it is), or whether HTML Editor and Upload fields share one budget.
3. **Give byte counts and a way to build the files.** "Exactly 4.99 MB" cannot be reproduced reliably. I would give the size of each image in bytes and say how the files are made.
4. **Give TC-04 a default.** With "pending Q1" the most important case cannot be marked pass or fail. I would expect stop-at-first-overflow (my assumption A2) and keep the other reading as an open question.
5. **Use priority to rank.** All seven cases are P1, so the label does not say what to run first. I would keep the crossing cases (TC-03, TC-04) and the database check (TC-07) at P1 and move the rest to P2.
6. **Test one more format.** All cases use DOCX. I would repeat TC-03 with a PDF and a PPT, because extraction differs per format.

## Reflection

DeepSeek's own test cases are compact and careful: labelled data, honest "pending" outcomes, a cross-database check and the only real log check among the AI answers. The weak points are the 0.1 MB steps at the boundary, the missing questions about the measurement stage and the shared budget, and a priority that ranks nothing. The way the answer arrived is a lesson too: asked for test cases, DeepSeek wrapped them in a whole Part 4 built around an example it had invented. I had to separate its real work from the staged part before I could compare it fairly.
