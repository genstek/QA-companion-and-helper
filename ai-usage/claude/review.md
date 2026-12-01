# Review of the Claude answer

## What I would change and why

In general, the answer is good. The AI listed the ambiguities first, used clear test data, and did not invent behavior for the unclear cases (TC-04 and TC-05). It marked them as open questions, as I asked. But I would change these points before using the test cases:

**1. Add how to prepare the test files**

The AI gives exact sizes like 20 MB and 9.9 MB, but it does not say how to make these files. Word compresses images by default when it saves a DOCX file. If this happens, the real sizes will be smaller, and the boundary tests will not check the boundary any more.

I would add a precondition: turn off image compression in Word, save the file, then unzip the DOCX and check the size of each image in the word/media folder. I would also use images with random noise, because they cannot be compressed much.

**2. Make the boundary values closer to the limit**

49.9 MB and 50.1 MB are good for a quick check, but they can miss errors with rounding or with the MB unit. For example, if the system counts 1 MB as 1,000,000 bytes, the limit is 50,000,000 bytes. Then even TC-01 (49.9 MB = 52,323,942 bytes) is above the limit, and the expected results of TC-01 to TC-03 are wrong.

First, I would ask the PM how 1 MB is counted (OQ-2). Then I would add cases with the total exactly 1 byte below, at and 1 byte above the limit, for example 52,428,799, 52,428,800 and 52,428,801 bytes.

**3. Mark results that depend on an assumption**

TC-02 and TC-06 say "based on A3", but they still give a normal pass/fail result. "Exactly 50 MB is allowed" is only an assumption, not a requirement.

I would write these results as "Blocked until OQ-3 is answered" or keep them as a draft. Then nobody will open a bug based on a guess.

**4. Use real table names in the database check**

In TC-07, the AI correctly says that the table names must be confirmed. So the test cannot be run as it is now.

I would ask the developers for the real schema and write the exact SQL queries. I would also check that the record in PostgreSQL and the item in MySQL are linked by the same document ID, so I compare the data of the same document.

**5. Test at least one more file format**

All test cases use DOCX only. The story lists seven formats, and image extraction is different for each of them. For example, a PDF can store one picture as several parts, and the extracted size can be different from the original.

I would repeat TC-03 (just above the limit) with a PDF file and with a PPT file.

**6. Check that the text is not changed after the drop**

TC-03 only checks that the text paragraph before the dropped image is still there, and TC-08 does not check the text at all. So these cases do not show if the AI changed or shortened the text near the dropped image.

I would add the same step as in TC-05 to all cases with a dropped image: compare the field text with the source text, for example with a text diff tool.
