---
title: "QA Engineer — Technical Home Assignment"
subtitle: "Feature: AI-Powered Document-to-Item Creation with Image Support"
author: "Gennady Glukhov"
---

**How to read this document.** The structure follows the four parts of the assignment. Test data,
helper scripts and an interactive version of Part 4 are in the companion repository and page:
<https://genstek.github.io/QA-companion-and-helper/>. Where the story leaves a gap, I state an
assumption, test against it, and list the question that would remove it.

**Working assumptions** (used throughout; each one is tied to a clarifying question in 1.2):

| ID | Assumption | Question |
|-------|---------------------------------------------------------------------------|-------------|
| A1 | "50 MB" means 52,428,800 bytes (50 × 1024²). The decimal reading (50,000,000 bytes) is covered by a dataset that tells the two apart. | Q1 |
| A2 | "First images" means order of appearance in the document (pages, slides, sheets; top to bottom). | Q1 |
| A3 | The first image that does not fit and every image after it are dropped. A total of exactly 50 MB is still processed. | Q1 |
| A4 | Image size is the byte size of each image file as embedded in the document, before any conversion. | Q1 |
| A5 | The "T_" check is case-sensitive and applies to the internal subtype identifier, not the display name. | — |
| A6 | The 250-character limit counts Unicode code points and is enforced in both the UI and the API. | Q5 |

# Part 1 — Story Analysis

## 1.1 Risk Identification

| # | Risk | Likelihood | Impact |
|-------|--------------------------------------------------------------|----------------|-------------|
| R1 | Silent image drop at the 50 MB limit                                 | High       | High   |
| R2 | Large documents break the asynchronous end-to-end flow               | Medium     | High   |
| R3 | Standard (non-T_) templates change behaviour                         | Low        | High   |
| R4 | The AI matches images to the wrong fields                            | High       | Medium |
| R5 | The "text + at least one image" rule is undefined for edge cases     | High       | Medium |
| R6 | Format-specific extraction gaps                                      | Medium     | Medium |
| R7 | Multi-language input and the 250-character description limit        | Medium     | Medium |
| R8 | Permissions and access to template configuration                     | Low        | High   |
| R9 | Security and privacy of documents sent to the AI                     | Medium     | High   |

**R1. Silent image drop at the 50 MB limit**

- *What could go wrong:* the rule is ambiguous in four ways: the unit (decimal or binary MB),
  what "first" means, whether processing stops at the first image that does not fit or skips it
  and continues, and at which stage size is measured (embedded, extracted or converted bytes).
  Because no error is shown, a wrong implementation is invisible to users and to support.
- *Impact:* Content Managers publish incomplete items without knowing it. A procedure that
  silently loses its wiring diagram is worse than one that fails loudly. Support cannot explain
  "my image disappeared" unless the drop is logged.
- *How I would verify:* byte-exact datasets at limit − 1, limit and limit + 1, a dataset whose
  total lies between 50,000,000 and 52,428,800 bytes, and order-swapped datasets (TC-01, TC-02).
  I would also ask for a log line or metric per dropped image (TC-03) and propose a non-blocking
  notice to the user.

**R2. Large documents break the asynchronous end-to-end flow**

- *What could go wrong:* up to 50 MB of images now travels from Document Processing through
  OpenAI to the Item Service and MySQL. Larger payloads mean longer AI calls, memory spikes,
  rate limits (HTTP 429) and timeouts between services. A failure after the upload screen has
  closed may leave no item and no error. That is exactly the production bug in Part 3.
- *Impact:* lost work, re-uploads, duplicate items if retries are not idempotent, and higher
  OpenAI cost.
- *How I would verify:* fault injection in QA (AI error, Item Service unavailable or killed
  mid-request) with a rule that a silent "success" without an item is a failure (TC-13). I would
  also run a maximum-size document under modest concurrency and check that PostgreSQL results
  and MySQL items always match (the reconcile check in Part 3).

**R3. Standard (non-T_) templates change behaviour**

- *What could go wrong:* the new image pipeline or the description field leaks into standard
  templates, for example because the prefix check is done on the display name or is not
  case-sensitive.
- *Impact:* every customer is affected, not only those who opted into customized templates.
  Items that used to be text-only suddenly contain images, or processing slows down.
- *How I would verify:* compare items created from the same document on a standard template
  against a pre-release baseline (TC-07), and test prefix boundaries such as `T_`, `t_`, `XT_`
  and `T-` (TC-08).

**R4. The AI matches images to the wrong fields**

- *What could go wrong:* Upload fields rely on the AI matching each image to a field by name and
  description. The AI can choose the wrong field, put one image in two fields, miss an image, or
  give different results for the same document on different runs.
- *Impact:* wrong content in a published knowledge item, such as a product photo in the
  "Wiring diagram" field. Users lose trust in the feature.
- *How I would verify:* an evaluation set of documents where the right mapping is unambiguous,
  run several times, with and without field descriptions (TC-05). The result is reported as a
  match rate, not as a single pass/fail.

**R5. The "text + at least one image" rule is undefined for edge cases**

- *What could go wrong:* the story says an image-only field is not allowed, but not what happens
  when the source has an image without text: drop the image, generate text, or fail the item.
  A standalone GIF upload has no text at all. It is also unclear what "text" means for an Upload
  field, and whether an image may go both into an HTML Editor field and an Upload field.
- *Impact:* items fail to save after AI processing, or images are dropped without notice
  (a second silent loss).
- *How I would verify:* documents with an image-only section and a standalone GIF (TC-06, TC-11),
  with explicit pass/fail criteria until the PM answers Q3.

**R6. Format-specific extraction gaps**

- *What could go wrong:* seven formats, each with its own rules: Excel inline images are not
  extracted, XLS floating images move below the text, GIFs keep only the first frame. The list
  says PPT but not PPTX, and DOCX/XLSX with embedded GIFs are not mentioned. Documents may also
  contain EMF/WMF, SVG or TIFF images, or damaged files.
- *Impact:* missing or misplaced images, parser crashes on unusual files, or an item that fails
  completely because of one bad image.
- *How I would verify:* a format matrix built with pairwise selection (TC-10, TC-11), plus
  damaged and converted images (TC-14).

**R7. Multi-language input and the 250-character description limit**

- *What could go wrong:* the story mixes "word-count limits" with a 250-*character* limit and
  defers CJK handling to another team. The UI and the API may count differently: JavaScript
  counts UTF-16 code units, so one emoji is 2. MySQL `utf8` (as opposed to `utf8mb4`) rejects or
  truncates 4-byte characters. Right-to-left languages are not mentioned at all.
- *Impact:* descriptions are truncated or corrupted, saves fail for some languages, and the AI
  gets wrong context.
- *How I would verify:* 250/251-character boundaries in Latin, CJK, emoji and Hebrew, checked in
  the UI, the API and after a reload from the database (TC-12).

**R8. Permissions and access to template configuration**

- *What could go wrong:* the feature is for users with ITEM_CREATE *or* ITEM_UPDATE, but the
  story does not say who may edit template field descriptions. Hiding a button in the UI
  without checking permissions in the API is a common defect.
- *Impact:* users without permission trigger AI processing (cost, data exposure) or change
  templates that other teams rely on.
- *How I would verify:* a permission matrix tested through the UI and directly through the API
  (TC-09).

**R9. Security and privacy of documents sent to the AI**

- *What could go wrong:* documents and images (possibly containing personal data) are sent to
  OpenAI. Text inside a document, or inside an image, can carry prompt-injection instructions.
  The 50 MB limit is on bytes, so a small image with enormous pixel dimensions (a decompression
  bomb) can still exhaust memory.
- *Impact:* data leakage, manipulated item content, or a service outage.
- *How I would verify:* a few targeted security tests (an injection sentence in the document,
  a decompression-bomb PNG) together with the security team, and a check that the data
  processing terms for OpenAI cover images. Full security testing is outside this suite.

## 1.2 Clarifying Questions

1. **Q1. How exactly is the 50 MB limit applied?** Is MB 1,000,000 or 1,048,576 bytes? Is size
   measured on the embedded file, the extracted file or the converted file? Does "first" mean
   document order? When an image does not fit, does processing stop, or does it skip that image
   and continue with smaller ones? *Why it matters:* every boundary test needs these answers to
   have a single correct expected result.
2. **Q2. Can the silent drop be made observable?** I would like at least a backend log line or
   metric per request: images extracted, processed and dropped, with the dropped images'
   positions. Ideally there would also be a non-blocking notice to the user. *Why it matters:*
   a loss that nobody can see can be neither tested in production nor diagnosed by support.
3. **Q3. What happens when the AI would create an image-only field?** Is the image dropped,
   is text generated, or does item creation fail? Does the rule apply to Upload fields, and can
   one image go both into an HTML Editor field and an Upload field? *Why it matters:* this decides
   the expected result for common documents (diagram pages, standalone GIFs) and whether an
   upload can fail after processing.
4. **Q4. Which formats are in scope?** The list includes PPT but not PPTX. Are other image types
   inside documents (EMF/WMF, SVG, TIFF, HEIC) converted or ignored? *Why it matters:* PPTX is the
   most common presentation format, so its absence is either a gap in the story or a big hole in
   the feature, and it changes the test matrix.
5. **Q5. How is the 250-character limit counted, and is CJK in scope for this release?** Code
   points, UTF-16 units or user-perceived characters? Is it enforced in the API as well as the
   UI? When is the alignment with the other team due? *Why it matters:* a UI/API mismatch causes
   silent truncation or failed saves, and I need to know whether CJK is a release blocker.

## 1.3 What Would You Automate?

| Scenario | Decision | Level | Rationale |
|----------------------------|---------------|------------------|---------------------------------------|
| 50 MB boundaries, ordering, stop vs skip (TC-01, TC-02) | Automate | API / service, AI mocked | A deterministic rule with many data permutations and high regression risk. The factory generates the data, and its manifest holds the expected results. |
| Dropped-image log or metric (TC-03) | Automate | Log / metrics API | Cheap once the log line exists. It protects support's ability to diagnose. |
| T_ gating and backward compatibility (TC-07, TC-08) | Automate | API | It protects every customer, is stable and fast, and fits every regression run. |
| Format extraction rules: Excel, XLS floating, GIF (TC-10, TC-11) | Automate | Extraction stage, AI mocked | Compare the extracted image list (count, order, hash, first frame) with an expected manifest. No AI involvement, so no flakiness. |
| Description limit and Unicode round-trip (TC-12) | Automate | UI component + API | Classic boundary tests that must stay fixed once agreed. |
| Permission matrix (TC-09) | Automate | API | Security-relevant and must never regress. API tests are fast and stable. |
| Failure handling: AI error, Item Service down (TC-13) | Automate | Integration in QA with fault injection | Would have caught the Part 3 bug. Runs nightly because it needs environment control. |
| End-to-end happy path: upload, AI, item, notification | Automate (2–3 tests) | UI E2E, staging | A smoke check that the chain is connected. Kept small because E2E tests through a real AI are slow and flaky. |
| AI matching quality and image placement (TC-04, TC-05) | Manual + evaluation set | Scored review | The output is non-deterministic, so exact assertions would be brittle. Track a match rate on a fixed document set per release instead. |
| Visual layout of images in the editor | Manual (exploratory) | UI | Needs human judgement. Visual snapshots only once the layout is stable. |
| GIF animation "if technically feasible" | Manual | UI | Not a defined requirement. Explore once and record. |
| Multi-language AI output quality | Manual | Native-speaker review of samples | Quality judgement, not a pass/fail rule. |
| Performance with maximum-size documents | Automate (scheduled) | Load test job | Needs a dedicated environment and trend tracking, not a run on every commit. |

# Part 2 — Test Case Design

## 2.1 Coverage Decision

**1. The most critical areas, ranked by risk**

1. **Image size limit and silent drop (R1).** The only behaviour in the story that loses
   user data by design, without feedback, and with four open interpretations.
2. **End-to-end reliability and failure handling (R2).** If the upload-to-item chain fails
   silently, nothing else matters. Part 3 shows this is a real failure mode.
3. **Backward compatibility and gating (R3).** The blast radius is every customer, not only
   those using customized templates.
4. **Field composition: positions, Upload-field matching, the text + image rule (R4, R5).**
   This is the user-visible value of the feature.
5. **Permissions (R8).** Low likelihood, but a defect is a security issue.
6. **Format-specific rules (R6).** Explicitly specified, so they must work as written.
7. **Field description limit and Unicode (R7).** A data integrity risk, partly blocked by the
   pending CJK decision.

**2. What I am consciously not covering fully, and why**

- **AI answer quality as pass/fail.** Placement and matching are non-deterministic. I cover
  them with a small evaluation set and a match rate (TC-05), not with exhaustive cases.
- **CJK-specific limit handling.** It is explicitly pending alignment with another team. I only
  check that nothing is corrupted or lost (TC-12). The full rules will be tested once they are
  defined.
- **GIF animation transfer.** "If technically feasible" is not a requirement. I verify the
  first-frame behaviour that *is* specified.
- **The full format × language × field-type matrix.** Too large for one sprint. I use
  pairwise selection and put the most common formats (DOCX, PDF) first.
- **Load and performance at scale.** One maximum-size run and a small concurrency check are in
  scope. A proper load test is a separate activity with DevOps.
- **The mobile surface.** The story does not mention mobile. Template configuration and upload
  are assumed to be web-only. I would add one check that created items display correctly on
  mobile.

## 2.2 Test Cases

**Common setup** (applies to every test case unless the case says otherwise)

- Environment: QA, build under test, feature enabled. For every upload, note the request id
  (browser DevTools → Network → upload response) to find backend logs.
- Users: `cm.create@qa` (ITEM_CREATE only), `cm.update@qa` (ITEM_UPDATE only), `viewer@qa`
  (neither permission).
- Template `T_QA_Limit`: fields *Title* (text) and *Body* (HTML Editor). With only one image
  field, every processed image must end up in *Body*, which makes images easy to count.
- Template `T_QA_Article`: *Title* (text); *Body* (HTML Editor, description "Step-by-step
  instructions, e.g. 'Step 1: Unplug the device.'"); *Hero image* (Upload, description "Photo of
  the product's front, e.g. a front view of the router"); *Diagram* (Upload, description
  "Technical drawing or wiring schematic, e.g. a labelled circuit diagram").
- Template `QA_Standard_Article`: the same fields, standard (subtype without the T_ prefix).
- Test documents are built with the repository's test-data factory:
  `python3 test-data-factory/factory.py build <case>`. Images are colour-coded in document order:
  IMG-01 red, IMG-02 green, IMG-03 blue, IMG-04 orange, IMG-05 purple, IMG-06 teal. Each case's
  `manifest.json` lists every image's exact size, running total and SHA-256.
- An image counts as "present" when it is rendered in the item. Where the platform lets you
  download it, its SHA-256 should match the manifest. If the platform re-encodes images, record
  that, because it answers part of Q1 (measurement stage).

### TC-01 · 50 MB boundary: just below, exactly at, and just above the limit

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R1; assumptions A1, A3, A4 |
| Preconditions | Common setup; logged in as `cm.create@qa` |
| Test data | Cases `boundary-below`, `boundary-exact`, `boundary-above`, `unit-discriminator`: 6 images each, one after each text paragraph |

| Data | Image sizes (bytes) | Total (bytes) | Expected |
|---------|-------------------------------|---------------------------|---------------------------------|
| D1 | 5 × 8,738,133 + 8,738,134 | 52,428,799 (limit − 1) | All 6 images present |
| D2 | 5 × 8,738,133 + 8,738,135 | 52,428,800 (limit) | All 6 images present |
| D3 | 5 × 8,738,133 + 8,738,136 | 52,428,801 (limit + 1) | IMG-01 to IMG-05 present, IMG-06 absent |
| D4 | 6 × 8,500,000 | 51,000,000 | All 6 present (binary MB); IMG-06 absent means decimal MB |

Arithmetic: 52,428,800 = 50 × 1,048,576. For D3, the first five images total
5 × 8,738,133 = 43,690,665 bytes; adding IMG-06 (8,738,136) gives 52,428,801 > 52,428,800, so
IMG-06 is the first image that does not fit. For D4, five images total 42,500,000, and the sixth
brings the total to 51,000,000, which is above 50,000,000 but below 52,428,800.

**Steps**

1. Open *Items → Create from document* and select template `T_QA_Limit`.
2. Upload `boundary-below.docx` (D1) and note the request id.
3. Wait until processing finishes (the item opens or a completion notification appears;
   maximum 5 minutes).
4. Open the created item and count the images in *Body*. Note their colours in order.
5. Repeat steps 1–4 with D2, D3 and D4.

**Expected results**

- D1 and D2: one item is created. *Body* contains 6 images in the order red, green, blue,
  orange, purple, teal, each directly after its "Section N" paragraph. No error or warning is
  shown.
- D3: one item is created. *Body* contains exactly 5 images (red to purple). The teal image is
  absent, but the "Section 6" text is still present. No error message is shown, as the story
  specifies.
- D4: if 6 images are present, A1 (binary MB) is confirmed. If IMG-06 is absent, the
  implementation uses decimal MB: report it against Q1 and re-run D1–D3 with the cases
  `decimal-below`, `decimal-exact` and `decimal-above`.
- In every run, the images that are present are byte-identical to the source (SHA-256 as in
  `manifest.json`), or the re-encoding is recorded.

### TC-02 · Which images are dropped: document order and stop vs skip

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R1; assumptions A2, A3 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Limit` |
| Test data | Cases `order-big-first`, `order-small-first`, `single-oversized` |

| Data | Images in document order (bytes) | Expected under A3 (stop) | If behaviour is "skip" instead |
|---------|-----------------------------------------------|----------------------|----------------------|
| D1 | red 31,457,280 · green 26,214,400 · blue 1,048,576 | red only | red and blue |
| D2 | red 1,048,576 · green 26,214,400 · blue 31,457,280 | red and green | red and green |
| D3 | red 1,048,576 · green 53,000,000 · blue 2,097,152 | red only | red and blue |

Arithmetic: in D1, 31,457,280 + 26,214,400 = 57,671,680 > 52,428,800, so green does not fit.
D2 contains the same three images in reverse order: 1,048,576 + 26,214,400 = 27,262,976 fits,
and adding 31,457,280 gives 58,720,256, so blue does not fit. In D3, the green image alone
(53,000,000) is larger than the limit.

**Steps**

1. Create an item from `order-big-first.docx` (D1) with `T_QA_Limit` and wait for completion.
2. Open the item and note which colours are present in *Body*, in order.
3. Repeat with `order-small-first.docx` (D2) and `single-oversized.docx` (D3).

**Expected results**

- D1: only the red image is present. If blue is also present, the system skips the image that
  does not fit and continues; report it against Q1.
- D2: red and green are present; blue is absent. Together with D1, this proves that the result
  depends on document order: the same three images, but different ones survive.
- D3: one item is created and the text of all three sections is present. Only red is present
  under A3; red and blue are present under "skip". An image larger than the limit on its own
  must not fail the whole item.

### TC-03 · Dropped images are visible to support in backend logs

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 (depends on the answer to Q2) |
| Covers | R1 |
| Preconditions | TC-01 D3 and TC-02 D1 have been run; their request ids are known; DevOps access to the Document Processing logs |
| Test data | The two request ids |

**Steps**

1. Ask DevOps for the Document Processing Service logs for each request id. Alternatively,
   save the logs to a file and run `python3 tools/log_triage.py <file>`.
2. Find the extraction line for each request.

**Expected results**

- For TC-01 D3, the log for the request shows: 6 images extracted, total 52,428,801 bytes,
  5 processed, 1 dropped (IMG-06, position 6). For TC-02 D1: 3 extracted, 1 processed, 2 dropped.
- Each of these lines carries the request id and shows sizes in bytes. The current format,
  "total size 38.2 MB", is rounded to 0.1 MB and cannot show a difference of one byte.
- If no log entry shows dropped images, file it as a defect or improvement against Q2:
  support cannot explain missing images.

### TC-04 · HTML Editor field: images keep their original position

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R4, R6 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Limit` |
| Test data | Case `html-positions`: "Section 1" paragraph, red image, "Section 2" paragraph, green image, "End of document." paragraph. Make a PDF copy with `soffice --headless --convert-to pdf html-positions.docx`. |

**Steps**

1. Create an item from `html-positions.docx` and wait for completion.
2. Open *Body* in the item view and in the editor's HTML source view.
3. Repeat with `html-positions.pdf`.

**Expected results**

- *Body* contains, in this order: the "Section 1" text, the red image, the "Section 2" text,
  the green image, and the "End of document." text. Neither image is moved to the end or
  duplicated.
- In the HTML source, each `<img>` lies between the two paragraphs that surround it in the
  source document, and its `src` points to a stored asset, not a broken link.
- The PDF produces the same order as the DOCX.

### TC-05 · Upload fields: each image is matched to the right field

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R4, R5 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Article`, plus a copy `T_QA_Article_NoDesc` with the field descriptions left empty |
| Test data | `matching.docx` from the QA test-asset share: the paragraph "The front panel of the X200 router has four status LEDs." followed by a real photo of a router's front (`front-panel.jpg`); then "The schematic below shows the power wiring." followed by a black-and-white line drawing (`wiring.png`) |

**Steps**

1. Create an item from `matching.docx` with `T_QA_Article`. Repeat this twice more, giving
   three items in total.
2. In each item, note which image is in *Hero image*, which is in *Diagram*, and which images
   appear in *Body*.
3. Repeat step 1 once with `T_QA_Article_NoDesc`.

**Expected results**

- In all three items, *Hero image* contains the photo and *Diagram* contains the schematic.
  No image appears in both Upload fields, and no Upload field is empty.
- The three runs give the same mapping. Any difference counts as a failure of this case, and the
  mismatch rate is recorded.
- Record whether the images also appear in *Body*: the story does not say whether one image may
  go both into an HTML Editor field and an Upload field (Q3).
- With `T_QA_Article_NoDesc`, record the mapping. If it is worse, that shows the descriptions
  reach the AI. If it is identical, compare the prompt sent to OpenAI (from logs) to confirm the
  descriptions are included.

### TC-06 · No image-only field when the source has an image without text

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R5 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Article` |
| Test data | `image-only.docx`: build `html-positions`, open it in Word, delete the "Section 2" paragraph so that the green image has no text before it, and save it |

**Steps**

1. Create an item from `image-only.docx` and wait for completion.
2. Open every field of the item.

**Expected results**

- An item is created, or a clear error message is shown. Processing never ends without one or
  the other.
- No field contains an image without text. The green image either sits in a field that also
  contains text, or is omitted.
- If the green image is omitted, the backend log records why. This is the same observability
  need as in TC-03.
- **Fail** if a field contains only an image, or if item creation fails without a message.
  The exact expected behaviour is pending Q3.

### TC-07 · Standard templates are unaffected (backward compatibility)

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R3 |
| Preconditions | Common setup; template `QA_Standard_Article`. A baseline item created from the same documents on the current production version (or on staging before the deploy). |
| Test data | `html-positions.docx`, `boundary-below.docx` |

**Steps**

1. Open the template editor for `QA_Standard_Article` and click the *Body* field.
2. Create an item from `html-positions.docx` with `QA_Standard_Article`.
3. Compare the item's fields with the baseline item, and diff the *Body* HTML.
4. Repeat steps 2–3 with `boundary-below.docx` and compare the processing time with the baseline.

**Expected results**

- Step 1: no field description input is offered for the standard template.
- The items contain text only and no images, exactly as before the release. The *Body* HTML is
  identical to the baseline, apart from content the AI generates differently on every run.
- The Document Processing log for these requests shows no image extraction step.
- Processing time is within the normal variation of the baseline: images are not extracted and
  then thrown away.

### TC-08 · Feature activation depends on the exact "T_" prefix

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P2 |
| Covers | R3; assumption A5 |
| Preconditions | Common setup. A template admin has created templates with these subtype identifiers (via the UI, or API/seed data where the UI does not allow the name): `T_Gate`, `T_`, `t_gate`, `XT_Gate`, `T-Gate`, `TGate`. There is also one template with display name "T_Display" and subtype `Std_Display`. |
| Test data | `html-positions.docx` |

**Steps**

1. For each template, open the template editor and check whether fields offer a description
   input.
2. For each template, create an item from `html-positions.docx`.

**Expected results**

| Subtype identifier | Description input | Images in item |
|--------------------------------------------------|-------------------------|-------------------------|
| `T_Gate`, `T_` | Yes | Yes |
| `t_gate` (A5: case-sensitive) | No | No |
| `XT_Gate`, `T-Gate`, `TGate` | No | No |
| `Std_Display` with display name "T_Display" | No | No |

### TC-09 · Permissions are enforced in the UI and the API

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R8 |
| Preconditions | Common setup; an API client (Postman or curl) with a session token for each of the three users; one existing item created from `T_QA_Article` |
| Test data | `html-positions.docx` |

**Steps**

1. As each user, open *Create from document* and try to upload the file with `T_QA_Article`.
2. As each user, open the existing item and try to update it from the document.
3. As `viewer@qa`, call the upload endpoint directly through the API with the same file.
4. As each user, open the template editor for `T_QA_Article` and try to edit a field description.

**Expected results**

- `cm.create@qa` can create an item with images. `cm.update@qa` can update the existing item,
  and images are processed.
- `viewer@qa` sees no upload control. The direct API call returns HTTP 403, and no processing
  starts: no Document Processing log entry and no PostgreSQL row for that request.
- Step 4 is not defined by the story. Record who can edit descriptions and raise it with the PM.
  A user with neither permission must not be able to edit them.

### TC-10 · Excel: inline images are not extracted; XLS floating images go below the text

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P2 |
| Covers | R6 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Limit` |
| Test data | `excel-images.xlsx`: text in A1:A10, a red image placed *in* cell B5 (Insert → Pictures → Place in Cell) and a green image floating over D5 (Place over Cells). `excel-floating.xls` (Excel 97–2003 format): text in A1:A10 and a blue floating image over D5. |

**Steps**

1. Create an item from `excel-images.xlsx` and open *Body*.
2. Create an item from `excel-floating.xls` and open *Body*.

**Expected results**

- XLSX: both items are created without error. The red in-cell image does not appear anywhere in
  the item. The green floating image is present; the story does not define its position for
  XLSX, so record it.
- XLS: the blue image is present and placed after the last text row, not between rows 4 and 6.

### TC-11 · GIF: only the first frame is used

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P2 |
| Covers | R5, R6 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Article` |
| Test data | `anim-3frames.gif`, made with ImageMagick: `convert -delay 50 -size 64x64 xc:red xc:green xc:blue -loop 0 anim-3frames.gif`. `anim.ppt`: a PowerPoint 97–2003 file with one slide containing a title and that GIF. |

**Steps**

1. Create an item from `anim-3frames.gif` and open the image in the item.
2. Download the stored image and check its frame count (for example `identify file.gif`).
3. Create an item from `anim.ppt` and repeat steps 1–2.

**Expected results**

- In both cases, the item shows a static red image (frame 1). The stored file has one frame.
- For the standalone GIF there is no text in the source, yet the story requires text plus at
  least one image in a field. Record what the item contains (generated text, an empty field, or
  an error) and raise it against Q3. This is a real contradiction in the story.

### TC-12 · Field description: 250-character limit, Unicode and tooltip

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P2 |
| Covers | R7; assumption A6 |
| Preconditions | Common setup; template editor for `T_QA_Article` open on the *Body* field; API client available |
| Test data | Strings of exactly 250 and 251 characters: Latin (`a`), CJK (`测`), emoji (`😀`, 2 UTF-16 units each) and Hebrew (`א`); one 300-character Latin string |

**Steps**

1. Hover over the help icon next to the description input.
2. Type 250 Latin characters and save. Then try to type a 251st character.
3. Paste the 300-character string and try to save.
4. Repeat step 2 with the CJK, emoji and Hebrew strings. Reload the page after each save.
5. Through the API, save a description of 251 Latin characters.

**Expected results**

- Step 1: the tooltip shows an example made of a field purpose and a concrete example value.
- Step 2: 250 characters are saved. The 251st character cannot be entered, or a validation
  message appears and saving is blocked.
- Step 3: the stored value is never longer than 250 characters. If the input is truncated, the
  user sees that it was. Nothing changes silently after saving.
- Step 4: 250 CJK, emoji and Hebrew characters are accepted and come back identical after a
  reload (no "?" or broken characters). Hebrew is displayed right-to-left. If the UI stops emoji
  at 125, the UI counts UTF-16 units while A6 expects code points: report the mismatch. The exact
  CJK rules are pending the other team; in this release I only check that nothing is corrupted.
- Step 5: HTTP 400 with a validation message. The database value is unchanged.

### TC-13 · A failure never ends in a silent "success"

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P1 |
| Covers | R2 (and the production bug in Part 3) |
| Preconditions | Common setup; DevOps support in the QA namespace; Item Service running with 2 replicas, as in production; access to logs, PostgreSQL and MySQL |
| Test data | `html-positions.docx` (fast) and `boundary-below.docx` (maximum size) |

**Steps**

1. *AI failure:* DevOps configures the OpenAI stub in QA to return HTTP 500, or blocks outbound
   calls to it. Upload `html-positions.docx`.
2. *Item Service unavailable:* DevOps scales `item-service` to 0 replicas right after an upload
   of `boundary-below.docx` starts, and restores it after 2 minutes.
3. *Pod killed mid-request:* with 2 replicas running, DevOps deletes one `item-service` pod
   while an upload of `boundary-below.docx` is being processed.
4. After each step, check the UI, the item list, PostgreSQL (result row for the request id) and
   MySQL (item for the request id).

**Expected results**

- Step 1: within 2 minutes, the user sees an error message. No item is created, the PostgreSQL
  result is not marked "ok", and the log has an ERROR line with the request id.
- Steps 2 and 3: either exactly one item is created once the Item Service is available (retry,
  no duplicates), or the user is told the upload failed. The PostgreSQL row and the MySQL item
  match.
- **Fail** if the spinner disappears with no error and no item, or if a PostgreSQL result with
  status "ok" has no MySQL item 5 minutes later. This is exactly the production symptom.

### TC-14 · Damaged and converted images do not break the item

| Field | Value |
|--------------------|--------------------------------------------------------------------------------|
| Priority | P2 |
| Covers | R6 |
| Preconditions | Common setup; logged in as `cm.create@qa`; template `T_QA_Limit` |
| Test data | Case `damaged-images`: red valid 1,048,576 bytes · green truncated PNG of 524,288 bytes · blue zero-byte file · orange valid 1,048,576 bytes. `emf.docx`: a Word document with an Excel chart pasted as *Picture (Enhanced Metafile)* between two paragraphs. |

**Steps**

1. Create an item from `damaged-images.docx` and open *Body*.
2. Check the Document Processing log for the request.
3. Create an item from `emf.docx` and open *Body*.

**Expected results**

- Step 1: one item is created. The red and orange images are present, and all four "Section"
  paragraphs are present. The green and blue images are skipped: no broken-image icon and no
  error page.
- Step 2: a WARN line names the two damaged images and the request id.
- Step 3: the chart appears as a converted image (for example PNG) between the two paragraphs,
  or it is skipped and logged. It never appears as a broken image. Record which size counted
  toward the 50 MB total, the EMF size or the converted size (Q1, measurement stage).

# Part 3 — Technical Investigation

**Summary of my reading:** the Document Processing Service finishes its work. The handoff to
the Item Service fails, and that matches one of the two Item Service pods being in
CrashLoopBackOff. The front end reports completion before the item exists, so the failure is
silent. My working hypothesis: the new image payloads crash one Item Service pod (most likely
out of memory), and the events it receives are lost, with no retry and no user-facing error.

## Question 1 — First steps

1. **Confirm and scope the impact (first 30 minutes).** Through support and the bug ticket,
   I would get from the three reporters the exact times (with time zone), document types and
   sizes, templates, and whether the item never appears or appears later. On the monitoring
   dashboards I would compare uploads against items created per hour and check error rates.
   In the deployment history I would check what changed and when. All pods are three days old,
   so did the reports start three days ago? *Outcome:* a timeline, the affected scope (all
   templates or only T_\*, which formats) and a link to a release, if there is one.
2. **Follow one failed request through the system.** With a timestamp and user from step 1,
   I would ask DevOps for logs from each component in flow order (API Gateway → Document
   Processing → Item Service → Notification Service) for that window, by request id. I would
   also ask for the pod status and events in the production namespace, and check the data: is
   there a result in PostgreSQL, and is there an item in MySQL? *Outcome:* the component where
   the request stops.
3. **Reproduce in QA/Staging under matching conditions,** and keep the ticket and stakeholders
   updated. I would use the same document characteristics (size, number of images, format), the
   same template type and the same topology (number of replicas, resource limits).

**Why the order matters:** evidence disappears. When a pod restarts, only the previous
container's logs survive (`kubectl logs --previous`), and log retention is limited, so I gather
it first. Scope decides the severity and who must be involved. A hypothesis from production
evidence turns reproduction into a targeted experiment. Trying to reproduce first, without one,
usually ends in "cannot reproduce", which is exactly what happens in Question 3.

## Question 2 — Reading Kubernetes logs

**(a) Where does the failure most likely occur?** After Document Processing has finished, at the
handoff to the Item Service. The log shows a complete, healthy pipeline: 14 images and 38.2 MB
(below the 50 MB limit, so the limit is not involved), an OpenAI response four seconds later,
and the result written to PostgreSQL with status ok at 09:14:08. The completion event is sent at
09:14:08, and no acknowledgement arrives within 30 seconds. Either the event never reached the
Item Service, or the Item Service received it and failed or hung before acknowledging. Two more
observations: the failure is logged only as a WARN with no visible retry, and nothing tells the
user. That explains "spinner disappears, no error". Only two of the six lines carry the request
id, which makes correlation fragile when uploads run concurrently.

**(b) What should be investigated next, and why?** The **Item Service**, because it is the
receiver that did not acknowledge. In particular, whether it received request a1b2c3 at all,
and the health of its pods at 09:14. Second, the path between the two services (the Kubernetes
Service and any gateway in between), and the Notification Service, to see why the UI was told
the upload had completed.

**(c) What would I ask DevOps to pull next, and what would I look for?**

- Item Service logs from **all** its pods for 09:13:30–09:15:30. I would look for a line showing
  that a1b2c3 was received, and if it was, what followed: exceptions and stack traces
  (`OutOfMemoryError`, `SQLException`, deadlock or lock wait timeout, connection pool
  exhausted), slow requests close to 30 seconds, HTTP 5xx/502/503, connection refused or reset.
- `kubectl logs --previous` for any pod that restarted around 09:14. This is the stack trace
  from just before a crash.
- `kubectl describe pod` events: `OOMKilled`, liveness or readiness probe failures, exit codes,
  restart times.
- Document Processing lines for a1b2c3 after 09:14:38. Was there a retry, or did it give up?
- Notification Service logs for a1b2c3. What did it send to the UI, and when?
- Pattern across failures: do the failed request ids all map to the same pod, to similar times,
  or to large image payloads?

**(d) Database check in MySQL.** Table and column names are assumptions:

```sql
-- Was an item ever created for this request?
SELECT id, template_id, created_by, created_at, status
FROM items
WHERE source_request_id = 'a1b2c3';

-- If items do not store the request id: the reporting user's items around that time
SELECT id, template_id, created_at, status
FROM items
WHERE created_by = :reporter_user_id
  AND created_at BETWEEN '2026-06-10 09:14:00' AND '2026-06-10 09:20:00';
```

I would also look for partial records (an item row without its field rows, or a "pending"
status). I would check that the log and the database use the same time zone, and confirm that
PostgreSQL holds the "ok" result for a1b2c3. A result in PostgreSQL with no item in MySQL proves
the loss happened between the two services.

## Question 3 — Environment and data

**Why the bug may appear only in production:**

- **Topology.** Production runs two Item Service replicas, one of them crashing. QA probably runs
  one healthy replica, so the faulty path never runs.
- **Resources.** Memory and CPU limits, JVM heap settings, and real load together. An out-of-memory
  crash with large image payloads may only happen under production limits and traffic.
- **Concurrency and data volume.** Many simultaneous uploads, and large MySQL tables with
  contention and lock waits, can push a request past the 30-second acknowledgement timeout.
- **Real documents.** Production documents have more and larger images (38.2 MB in the sample)
  than typical QA files.
- **Configuration and versions.** ConfigMaps and Secrets (timeouts, feature flags, OpenAI model
  and rate limits), container image tags, readiness/liveness probe settings, ingress and network
  timeouts.

**Consistency check across both databases.** For the incident window, export every Document
Processing result with status "ok" from PostgreSQL (request id, finish time) and every item from
MySQL (item id, source request id, creation time). Then match them by request id. A PostgreSQL
result without a MySQL item is a lost upload. The share of lost uploads should be close to the
reported 30%. Group the lost ones by Item Service pod (if logged), time and image size to
confirm the pattern, and check the other direction too (items without a result, duplicates).
The repository includes a small script for this: `tools/reconcile.py`. The list of lost requests
is also the input for recovery: their results still exist in PostgreSQL, so the completion
events could be replayed idempotently instead of asking users to upload again.

**A test dataset without production data.** I would copy the *shape* of the production data,
not its content:

- Use metadata only (sizes, number of images, formats, languages), taken from logs and
  aggregated statistics. Example: generate documents with 14 images totalling 38.2 MB with the
  test-data factory.
- Use generated or public-domain content.
- Reproduce the conditions as well as the data: two Item Service replicas with production-like
  memory limits, a production-like rate of concurrent uploads, and fault injection (kill one
  pod during processing).
- Use masked production samples only with approval from privacy/legal.

## Question 4 — Kubernetes status check

**(a) What the table tells me.** One of the two Item Service pods,
`item-service-6c4d9a-pq3ws`, is `0/1` ready, in `CrashLoopBackOff`, with 14 restarts. All other
pods are healthy. Requests and events that reach this pod fail, which fits the missing
acknowledgement in the log. Both Item Service pods share the template hash `6c4d9a`, so they
run the same image and configuration. That points away from a bad rollout and toward something
that affects one pod at a time: memory growth, specific payloads, or a problem with its node.

**(b) What CrashLoopBackOff means, and why 14 restarts matter.** The container starts, crashes,
and Kubernetes restarts it, waiting longer each time (10 s, 20 s, 40 s and so on, up to 5 minutes).
This is not a one-off: the pod has failed 14 times in three days. If it crashed right at startup,
it would have restarted hundreds of times by now. Fourteen restarts suggest it runs and accepts
traffic for hours, then crashes. That fits a memory leak or a crash triggered by particular
requests, such as large image payloads, and it explains why the failures are intermittent.

**(c) How this connects to the 30% failure rate.** The Kubernetes Service spreads requests
roughly evenly across the two pods. When the faulty pod is not ready, it is removed from the
Service and traffic goes to the healthy pod, so not all of the bad pod's share fails. Failures
happen when an event reaches the faulty pod while it is "ready" but about to crash, or while it
is processing when it dies. That gives a failure rate below 50%, which fits 30%. Long-lived
connections that stay pinned to the faulty pod, or a readiness probe that reports ready before
the application can really work, would push the share up. Because Document Processing does not
retry and the UI is not informed, every request lost this way becomes a missing item.

**(d) What I would ask DevOps for next about the crashing pod:**

- `kubectl describe pod item-service-6c4d9a-pq3ws`: last state, exit code and reason
  (for example `OOMKilled`, exit code 137), events, probe failures, restart times.
- `kubectl logs item-service-6c4d9a-pq3ws --previous`: the stack trace before the crash.
- Memory and CPU usage over time against the container limits, for both pods. A rising memory
  curve suggests a leak.
- The node each pod runs on, and that node's conditions (memory or disk pressure).
- Readiness and liveness probe definitions, JVM heap settings compared with the container memory
  limit, and a heap dump if it is out of memory.
- Rollout history and recent ConfigMap or Secret changes.
- Restart times next to the failed request ids, to show that failures cluster around crashes.

## Question 5 — Escalation

**Who:** the release manager (decision owner), the engineering leads for the Item Service and
Document Processing, DevOps on-call, the product manager, and the support lead (for customer
communication). **Where:** the release channel, with the same text in the bug ticket.

> **Subject: Go/No-Go input — intermittent item creation failure (Production)**
>
> **Status:** confirmed in Production. About 30% of document uploads finish without an error, but
> no item is created. Users must upload again. Started: [date from step 1].
>
> **What we know:** Document Processing completes and saves its result. The Item Service does not
> acknowledge the completion event within 30 s. One of the two Item Service pods
> (item-service-6c4d9a-pq3ws) is in CrashLoopBackOff with 14 restarts in 3 days. The crash cause
> is not yet known; logs and the pod description have been requested. It does not reproduce in QA
> yet (QA runs a single replica).
>
> **Recommendation:** **No-Go** for presenting tomorrow's hotfix as the fix for this bug, unless by
> the cut-off time (a) the crash cause is identified, (b) the fix is verified in staging with two
> replicas, production-like memory limits and a pod kill during processing, and (c) the
> item-creation regression suite passes. If the hotfix contains only unrelated changes, it can
> go ahead as planned, provided it does not touch the Item Service or the upload flow.
>
> **Mitigation tonight (no deploy needed):** DevOps replaces the crashing pod or scales up healthy
> replicas, and we monitor the restart count and the share of uploads that create items.
>
> **Data recovery:** [N] uploads since [date] have results in PostgreSQL but no item in MySQL
> (reconcile query). Engineering is assessing whether the completion events can be replayed, so
> that users do not need to upload again. Support can tell affected users to check for the item
> and upload again if it is missing.
>
> **Next update:** tomorrow 09:00, or earlier if the crash cause is found.
> Owners: [Item Service lead] for the root cause, [DevOps] for mitigation, QA for verification.

After any fix or mitigation, QA verifies that the share of uploads that create an item returns to
about 100%, the pods do not restart for 24 hours, and the reconcile query finds no new lost
uploads.

# Part 4 — AI Tool Usage

The method: one scenario from Part 2 (the 50 MB limit, TC-01 to TC-03), **one prompt, unchanged,
for every tool, and one rubric to score every answer**. Trying a single tool once says little
about its reliability. Comparing several tools on the same input shows which mistakes are typical.

## 4.1 Prompt

The same prompt was given, unchanged, to every tool:

```text
You are a senior QA engineer. Help me write test cases for one requirement of a feature.

Feature context (from the user story):
- Product: a web-based knowledge management platform. A Content Manager uploads a source document (DOC, DOCX, PDF, XLS, XLSX, PPT or GIF), and an AI layer (OpenAI GPT) fills in the fields of a customized template (internal subtype starting with "T_") to create a knowledge item.
- New in this release: the AI also extracts the images from the document. In HTML Editor fields, images are embedded at their original position in the text. In Upload fields, the AI matches each image to a field by the field's name and description. A field must contain text and at least one image; an image-only field is not allowed.
- Inline images in Excel files are not extracted. Floating images in .XLS files appear below the text. For GIF, only the first frame is used.

Requirement under test (verbatim):
"Total image size limit is 50 MB per document. If the total exceeds this, the system processes only the first images up to the limit. Additional images are silently ignored — no error is shown to the user."

Please provide:
1. The ambiguities in this requirement that change the expected results, written as questions for the Product Manager. For each one, state the assumption you will use until it is answered.
2. Test cases. For each test case: ID, title, priority, preconditions, test data (exact image sizes in bytes and their order in the document), numbered steps, and specific, verifiable expected results.
3. How to create the test data so that anyone can reproduce it.

Rules:
- Show the arithmetic for every boundary value, in bytes.
- Do not invent behaviour that the requirement does not define; label it as an assumption.
- "The system works correctly" is not an acceptable expected result.
```

## 4.2 Raw AI response

The raw, unedited responses are in **Appendix A**. They can also be compared side by side,
with scores, in the interactive version:
<https://genstek.github.io/QA-companion-and-helper/#ai-review>.

> **TODO (author):** run `ai-usage/prompt.md` unchanged in Claude, ChatGPT, DeepSeek, Gemini and Grok,
> and save each answer as `ai-usage/<tool>/raw.md` (see `ai-usage/RUN-PROTOCOL.md`). No tool has been
> run yet, and no response has been written or simulated in its place.

## 4.3 What I changed and why

Every answer is scored against the same ten criteria (0 = missing, 1 = partial, 2 = done well):

| Criterion | What I check |
|---------------------------------------------|-------------------------------------------------------|
| Boundary arithmetic is correct | Every byte total and limit ± 1 value recomputed by hand |
| Surfaces the real ambiguities | MB unit, stop vs skip, what "first" means, measurement stage |
| Asserts the rule where it is enforced | Extraction stage or mocked AI, not only the AI-generated item |
| Makes the silent drop observable | A backend log or metric for dropped images |
| Covers the formats in the requirement | DOC/DOCX, PDF, XLS/XLSX, PPT, GIF |
| Includes negative cases | Corrupt, zero-byte or converted (EMF) images; a non-T_ template |
| Prioritises the cases | P1/P2 or an explicit risk order |
| Test data is reproducible | Exact sizes and a documented way to generate them |
| Does not invent behaviour | Gaps are stated as assumptions, not presented as requirements |
| Concise and actionable | A reviewer can act on it without trimming |

<!-- AI:SCORECARD -->

> **TODO (author):** for each tool that has been run, add the verdict and a table of what was
> changed, improved or removed, and why (from `ai-usage/<tool>/review.md`).

## 4.4 Reflection

> **TODO (author):** 3–5 sentences, written after reading the raw answers. Was the output useful?
> What did the AI miss or get wrong? Would you use it this way in a real sprint?

## 4.5 Other AI usage

I used Claude (Anthropic), through Claude Code, as an assistant for this submission. It drafted
Parts 1–3 from the assignment text, built the companion repository (the page, the test-data
factory, the helper scripts and the automated tests), and set up the build of this document.

> **TODO (author):** describe what you reviewed, changed or rejected in the Claude draft before
> submitting.

# Appendix A · Raw AI responses

*Formatting only: headings are demoted two levels so that they fit under this appendix. The text
is unchanged.*

<!-- AI:APPENDIX -->
