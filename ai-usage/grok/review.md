# Review of the Grok answer

## What I changed and why

The AI listed assumptions, but they were not always clear in the expected results. I added the assumption about document order and stop-at-first-overflow directly into the expected results of the boundary cases so another tester can check them without asking me.

In the cases with a single big image and with a field that becomes text-only, the AI left only “open question”. I added a note that the tester should write down the real result and check that the system does not crash or invent text. This way the test can still be run.

The database check was too general. I wrote exactly what to look for: one result with status ok in PostgreSQL, one item in MySQL, and the correct image labels present or absent.

Some expected results only said “no error is shown”. I added that the item must exist after reload by its ID and that the correct images must be there. This is important because the spinner can disappear even if the item was not saved.

The AI did not connect the 50 MB drop with the rule that a field must have both text and an image. I pointed this out in the case where dropping the last image can leave a field with only text.

## Reflection

The AI gave a good starting point. It covered the main boundaries (under, at, and over 50 MB) and the case with a smaller image after the limit. It did not invent an error message, which is correct. It was weaker on checking that the item is really saved and on the conflict with the text-plus-image rule. I would use it to get the first version of test cases quickly, but I always check and rewrite the expected results myself before using them.
