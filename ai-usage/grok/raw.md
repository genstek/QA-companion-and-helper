**Ambiguities and assumptions**

\- “First images” is undefined. Assumption: document visual order (top-to-bottom, left-to-right as a reader sees them).

\- 50 MB unit is undefined. Assumption: decimal 50 000 000 bytes of original encoded image data.

\- What happens when a smaller image follows the one that crosses the limit. Assumption: stop at the first image that would exceed the limit; do not skip and continue.

\- Interaction with “a field must contain both text and at least one image” when images are dropped. Marked as open question.

\- Whether a single image larger than 50 MB is skipped or the whole document fails. Marked as open question.

**Test cases**

**TC-50-01 — Images just under 50 MB are all kept**

Priority: High

Preconditions: Content Manager with ITEM_CREATE permission, template T_QA_Limit (HTML Editor field “Steps” + Upload field “Diagram”).

Test data: 5 images in order: 10 MB, 10 MB, 10 MB, 10 MB, 9.9 MB (total 49.9 MB). Labels IMG-1 to IMG-5 visible in the pictures.

Steps:

1\. Log in as the CM and select T_QA_Limit.

2\. Upload the document.

3\. Wait for processing to finish.

4\. Open the created item.

Expected result: Item is created. All five images IMG-1 to IMG-5 are present in the item. No error or warning is shown in the UI.

**TC-50-02 — Images exactly at 50 MB are all kept**

Priority: High

Preconditions: Same as TC-50-01.

Test data: 5 images: 10 MB, 10 MB, 10 MB, 10 MB, 10 MB (total 50.0 MB). Labels IMG-1 to IMG-5.

Steps: Same as TC-50-01.

Expected result: Item is created. All five images are present. No error or warning is shown.

**TC-50-03 — Images just over 50 MB — last image dropped**

Priority: Critical

Preconditions: Same as TC-50-01.

Test data: 5 images: 10 MB, 10 MB, 10 MB, 10 MB, 10.1 MB (total 50.1 MB). Labels IMG-1 to IMG-5.

Steps: Same as TC-50-01.

Expected result: Item is created. Images IMG-1 to IMG-4 are present. IMG-5 is absent. No error or warning is shown in the UI.

**TC-50-04 — Crossing image followed by a smaller image**

Priority: Critical

Preconditions: Same as TC-50-01.

Test data: 6 images: 12 MB, 12 MB, 12 MB, 12 MB, 5 MB, 1 MB (total 54 MB). Labels IMG-1 to IMG-6.

Steps: Same as TC-50-01.

Expected result: Item is created. Images IMG-1 to IMG-4 are present (48 MB). IMG-5 and IMG-6 are absent. No error or warning is shown.

**TC-50-05 — Single image larger than 50 MB**

Priority: High

Preconditions: Same as TC-50-01.

Test data: 1 image of 55 MB. Label BIG-1.

Steps: Same as TC-50-01.

Expected result: Open question — story does not define whether the image is skipped and the item is still created with text only, or the whole upload fails. No assumption made.

**TC-50-06 — Dropping images leaves a field with text only**

Priority: High

Preconditions: Same as TC-50-01. Template has an HTML Editor field that contains both text and one image in the source.

Test data: 4 images: 15 MB, 15 MB, 15 MB, 10 MB (total 55 MB). The last image is the only image in the “Steps” HTML field.

Steps: Same as TC-50-01.

Expected result: Open question — whether the item is still created, the field is left with text only, or creation fails because of the “text + image” rule. No assumption made.

**TC-50-07 — Database verification of kept and dropped images**

Priority: Critical

Preconditions: Same as TC-50-01. Read-only access to QA PostgreSQL and MySQL.

Test data: Same as TC-50-03 (10 + 10 + 10 + 10 + 10.1 MB).

Steps:

1–3. Same as TC-50-01.

4\. Query PostgreSQL for the processing result by request ID.

5\. Query MySQL for the created item by the same correlation key or by user + time window.

Expected result: PostgreSQL contains a result row with status = ok for this request. MySQL contains exactly one item. The item contains IMG-1 to IMG-4 and does not contain IMG-5. No error is shown in the UI.

**Open questions for the Product Manager**

\- What is the exact definition of “first images” and the unit of 50 MB?

\- What happens when a single image exceeds 50 MB?

\- What happens when dropped images leave a field with only text?

\- Is the silent drop logged on the server side?
