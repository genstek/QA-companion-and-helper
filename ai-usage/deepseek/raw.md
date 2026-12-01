#### Ambiguities and assumptions

| **\#** | **Ambiguity**                                                                                                                              | **Assumption used**                                                                                                           |
|--------|--------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------|
| A1     | "First images" — document order or extraction order?                                                                                       | Document order, as they appear in the source.                                                                                 |
| A2     | 50 MB — decimal or binary?                                                                                                                 | Decimal: 50,000,000 bytes. Re-test with 52,428,800 if PM confirms MiB.                                                        |
| A3     | Does processing stop at the first image that would exceed the remaining budget, or continue with subsequent smaller images that still fit? | Open question Q1. For test cases below: expected result for images after the first overrun is marked pending Q1.              |
| A4     | Is an Upload field left with text only after a drop valid, or does it violate "a field must contain both text and at least one image"?     | Open question Q2. Expected result: item created; no field contains only an image; text-only Upload field validity pending Q2. |
| A5     | Is the drop logged server-side?                                                                                                            | Open question Q3. If no log exists, raise as observability defect.                                                            |
| A6     | What happens when zero images remain (single image \> 50 MB)?                                                                              | Open question Q4. Item creation with text only, or failure? Pending PM.                                                       |

#### Test cases

##### TC-01 — All images kept when total is just below 50 MB

**Priority: P1**

Preconditions: CM cm_qa_01 with ITEM_CREATE and ITEM_UPDATE. Customized template T_QA_PROC with HTML Editor field "Steps" (text only) and Upload field "Diagram" (description: "Network topology diagram").

Test data: DOCX with 10 images labelled IMG-01…IMG-10, each exactly 4.99 MB, in this order. Total = 49.9 MB. Text paragraph after each image with keyword P01…P10.

**Steps:**

1.  Upload the document against T_QA_PROC.

2.  Open the created item; view Steps in HTML source.

3.  Check Diagram field and count its \<img\> elements.

**Expected result:**

- Item created.

- Steps HTML source contains exactly 10 \<img\> elements, in order IMG-01…IMG-10.

- Text keywords P01…P10 all present.

- Diagram contains one image (whichever the AI matched by description) and its surrounding text.

- No error or warning in the UI.

##### TC-02 — All images kept when total is exactly 50 MB

**Priority: P1**

Preconditions: Same as TC-01.

Test data: DOCX with 10 images IMG-01…IMG-10, each exactly 5.00 MB, in this order. Total = 50.0 MB. Text P01…P10.

**Steps:**

1.  Upload.

2.  Open item.

3.  Count \<img\> elements in Steps.

**Expected result:**

- Item created.

- Exactly 10 \<img\> elements, in order IMG-01…IMG-10.

- No image dropped, no error/warning shown.

##### TC-03 — First image that crosses 50 MB is dropped silently

**Priority: P1**

Preconditions: Same as TC-01.

Test data: DOCX with 11 images: IMG-01…IMG-10 at 5.00 MB each (50.0 MB), then IMG-11 at 0.1 MB. Total = 50.1 MB. Text P01…P11.

**Steps:**

1.  Upload; observe UI during and after upload.

2.  Open item; count \<img\> elements in Steps.

3.  Verify text keyword P11 is still present.

4.  Ask for the document-processing log line for this request ID.

**Expected result:**

- No error or warning is shown to the user.

- Steps contains exactly 10 \<img\> elements, IMG-01…IMG-10.

- IMG-11 is absent.

- Text keyword P11 is present (text after the dropped image is still processed).

- No partially stored image.

- Server log records the drop (request ID, image count) — if not, raise as observability defect (Q3).

##### TC-04 — Crossing image followed by a smaller image that would fit

**Priority: P1**

Preconditions: Same as TC-01.

Test data: DOCX with 12 images: IMG-01…IMG-09 at 5.00 MB each (45.0 MB); IMG-10 at 4.00 MB (total 49.0 MB); IMG-11 at 2.00 MB (would make 51.0 MB → dropped); IMG-12 at 0.50 MB (would fit in the 1.0 MB remaining budget if processing continued).

**Steps:**

1.  Upload.

2.  Open item.

3.  Count \<img\> elements in Steps and note which labels are present.

**Expected result:**

- No error or warning shown.

- IMG-01…IMG-10 present (49.0 MB).

- IMG-11 absent (would exceed 50 MB).

- IMG-12 status: pending Q1 — include only if the PM confirms processing continues past the first overrun. Do not pass or fail this assertion until Q1 is answered.

- No partially stored image.

##### TC-05 — Single image larger than 50 MB

**Priority: P1**

Preconditions: Same as TC-01.

Test data: DOCX with one image IMG-01 at 60.00 MB and short text Alpha.

**Steps:**

1.  Upload; observe UI.

2.  Open item; check Steps and Diagram.

**Expected result:**

- No error or warning shown.

- Steps contains zero \<img\> elements and text Alpha is present.

- Item creation outcome (success with text only vs failure) is pending Q4 — do not pass or fail until answered.

##### TC-06 — Drop leaves an Upload field with text only

**Priority: P1**

Preconditions: Same as TC-01. Template T_QA_PROC has an additional Upload field "Screenshot" (description: "Login screen screenshot").

Test data: DOCX with: 10 images IMG-01…IMG-10 at 4.90 MB each (49.0 MB); IMG-11 at 2.00 MB — an image whose surrounding text is a login screen description that would match the Screenshot field; text keyword LOGIN next to IMG-11.

**Steps:**

1.  Upload.

2.  Open item.

3.  Check every field for \<img\> elements.

**Expected result:**

- Item created.

- No field contains only an image (verified for every field).

- Screenshot field contains text only, no image.

- Whether a text-only Screenshot field is valid, or should trigger a warning/validation error, is pending Q2.

##### TC-07 — Database verification for silent drop

**Priority: P1**

Preconditions: Same as TC-01. Read-only SQL access to PostgreSQL and MySQL in QA. Request ID captured from logs or network tab.

Test data: Re-use the upload from TC-03.

**Steps:**

1.  Look up the PostgreSQL result record for the request ID: SELECT request_id, status, image_count, total_size_bytes FROM document_processing_results WHERE request_id = '\<id\>'; (table/column names assumed; confirm with dev).

2.  Look up the MySQL item record for the same request ID: SELECT id, source_request_id, status, created_at FROM items WHERE source_request_id = '\<id\>';

3.  Compare the image count in the PostgreSQL record to the count of \<img\> elements stored in the MySQL item's content.

4.  Check for orphan records: PostgreSQL rows with no matching MySQL item, and duplicate MySQL items for the same request ID.

**Expected result:**

- PostgreSQL: exactly one result record, status = ok, image_count = 10 (or 11 if dropped images are tracked separately — pending Q3), total_size_bytes matches extracted bytes.

- MySQL: exactly one item, linked by the same source_request_id, status indicates successful creation.

- Image count in the MySQL item content matches the expected 10.

- Zero orphan records (PostgreSQL result without a MySQL item would be a defect — same failure class as the Part 3 bug).

- Zero duplicate items for the same request ID.

#### Open questions for the Product Manager

1.  Q1 — When the first over-limit image is dropped, does processing continue and include later images that would still fit within 50 MB, or does it stop at the first overrun?

2.  Q2 — If a drop leaves an Upload field with text only, is that a valid final item, or should it fail / warn / clear the field? (Story says "image-only field is not allowed", but says nothing about text-only fields after a drop.)

3.  Q3 — Is the drop logged server-side, and where? If not, we cannot support users or detect silent loss after the fact.

4.  Q4 — If zero images remain (single image \> 50 MB), is item creation expected to succeed with text only, or to fail?

5.  Q5 — Is 50 MB decimal (50,000,000 bytes) or binary (52,428,800 bytes)?
