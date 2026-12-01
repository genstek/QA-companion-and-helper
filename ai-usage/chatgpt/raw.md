**AI Response — 50 MB Image Size Limit and Silent Image Drop**

**1. Requirement ambiguities and assumptions**

| **ID** | **Ambiguity**                                                                                | **Working assumption**                                                                                           |
|--------|----------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------|
| A01    | Does 50 MB mean 50,000,000 bytes or 52,428,800 bytes?                                        | Use decimal MB: 50 MB = 50,000,000 bytes. Product confirmation is required.                                      |
| A02    | At which processing stage is image size measured?                                            | Use the extracted image binary size before resizing, re-encoding or Base64 encoding.                             |
| A03    | What does "first images" mean?                                                               | Images are processed in their original document order.                                                           |
| A04    | What happens when an image exceeds the remaining budget but a subsequent smaller image fits? | Assume processing stops at the first image that would exceed the limit. Also document the alternative outcome.   |
| A05    | Is the limit shared across HTML Editor and Upload fields?                                    | Assume one cumulative image budget per source document, regardless of destination field.                         |
| A06    | What happens when dropping an image leaves a field containing only text?                     | No assumption about field validation. The final item-creation outcome requires clarification.                    |
| A07    | Does silently ignored mean no error, no warning, or no indication of any kind?               | Verify that no error or warning is displayed specifically because the image limit was exceeded.                  |
| A08    | What happens when the first image alone exceeds 50 MB?                                       | The oversized image must not be included. Whether the remaining text can produce an item requires clarification. |
| A09    | Can discarded images remain in intermediate processing storage?                              | Verify final selected images and persisted item content. Temporary storage and cleanup behavior are not defined. |

All expected results that depend on these assumptions are provisional until the relevant processing contract is confirmed.

**2. Test cases**

**Common test setup**

The following setup applies to all eight test cases:

\- A Content Manager account with ITEM_CREATE permission.

\- A customized template with internal subtype T_ImageLimit.

\- HTML Editor and Upload fields configured with relevant descriptions.

\- Access to the document-to-item creation functionality.

\- Synthetic DOCX files containing uniquely identifiable images labelled I01, I02, etc.

\- Unique text markers before and after images.

\- Read-only database verification through authorized QA access or assistance from developers.

\- Image sizes verified at the agreed measurement stage rather than inferred from the DOCX file size.

All image fixtures must be valid, readable images. Record their exact byte sizes and reference content before execution.

**TC-IMG-001 — Total image size one byte below the limit**

Critical

**Preconditions:** Common test setup. All images have valid surrounding text and unambiguous field mappings.

**Test data:**

| **Image** | **Document order** | **Size in MB** | **Size in bytes** |
|-----------|--------------------|----------------|-------------------|
| I01       | 1                  | 20             | 20,000,000        |
| I02       | 2                  | 29.999999      | 29,999,999        |
| Total     |                    | 49.999999      | 49,999,999        |

**Steps:**

1\. Verify the source image sizes.

2\. Upload the DOCX file using the customized template.

3\. Wait for document processing and item creation to complete.

4\. Open the newly created item.

5\. Compare the displayed images and text against the source document.

6\. Reload the item and verify the persisted content.

**Expected result:**

\- Exactly two images, I01 and I02, are included in the resulting item.

\- Neither image is omitted or duplicated.

\- Images appear in their intended fields and positions.

\- Source text markers remain present.

\- No image-limit error is displayed.

\- Both images remain available after reloading the item.

**TC-IMG-002 — Total image size exactly 50 MB**

Critical

**Preconditions:** Common test setup.

**Test data:**

| **Image** | **Document order** | **Size in MB** |
|-----------|--------------------|----------------|
| I01       | 1                  | 20             |
| I02       | 2                  | 20             |
| I03       | 3                  | 10             |
| Total     |                    | 50             |

**Steps:**

1\. Verify that the cumulative image size is exactly 50,000,000 bytes.

2\. Upload the document.

3\. Wait for processing to complete.

4\. Open the created item.

5\. Verify the presence, identity and placement of all three images.

6\. Reload the item.

**Expected result:**

\- I01, I02 and I03 are included.

\- No image is discarded because the cumulative size equals, but does not exceed, the limit.

\- All three images remain present after reloading.

\- No image-limit error or warning is displayed.

**TC-IMG-003 — Total image size one byte above the limit**

Critical

**Preconditions:** Common test setup. All three images belong to the same HTML Editor field, which contains text.

**Test data:**

| **Image** | **Size in MB** | **Cumulative size in MB** |
|-----------|----------------|---------------------------|
| I01       | 20             | 20                        |
| I02       | 29             | 49                        |
| I03       | 1.000001       | 50.000001                 |

Total image size: 50,000,001 bytes.

**Steps:**

1\. Verify the exact binary sizes of all three images.

2\. Upload the document.

3\. Wait for processing and item creation.

4\. Open the resulting item.

5\. Verify the identities of the included and excluded images.

6\. Verify the text immediately before and after I03.

7\. Check whether an image-limit error or warning was displayed.

**Expected result:**

\- I01 and I02 are included.

\- I03 is excluded because including it would exceed the cumulative limit.

\- The combined size of the selected source images is 49 MB.

\- I03 is not partially inserted.

\- Text associated with the field remains present.

\- No image-limit error or warning is displayed.

\- The item is available and contains the two retained images.

**TC-IMG-004 — Additional images after the cumulative size reaches exactly 50 MB**

Critical

**Preconditions:** Common test setup.

**Test data:**

| **Image** | **Size in MB** | **Cumulative size in MB** |
|-----------|----------------|---------------------------|
| I01       | 15             | 15                        |
| I02       | 15             | 30                        |
| I03       | 20             | 50                        |
| I04       | 2              | 52                        |
| I05       | 3              | 55                        |

All five images belong to a single HTML Editor field containing text.

**Steps:**

1\. Upload the document containing five images in the specified order.

2\. Wait for item creation.

3\. Open the resulting item.

4\. Count the images and verify their identities.

5\. Verify text located after I04 and I05.

6\. Request database verification for the corresponding processing request.

7\. Reload the resulting item.

**Expected result:**

\- I01, I02 and I03 are included.

\- I04 and I05 are absent from the resulting item.

\- The selected source images total exactly 50 MB.

\- No image-limit error or warning is displayed.

\- Text content after the discarded images remains present.

\- The MySQL item record exists and its saved content references only I01, I02 and I03.

\- The final selected-image output in PostgreSQL, if stored separately, corresponds to the same retained images.

The actual database tables and correlation fields must be confirmed with Development.

**TC-IMG-005 — Smaller image following an image that exceeds the remaining budget**

Critical

**Preconditions:** Common test setup. Image-selection policy must be confirmed before assigning a final Pass/Fail result.

**Test data:**

| **Image** | **Document order** | **Size in MB** |
|-----------|--------------------|----------------|
| I01       | 1                  | 30             |
| I02       | 2                  | 25             |
| I03       | 3                  | 10             |
| Total     |                    | 65             |

**Steps:**

1\. Upload the document with the images in the specified order.

2\. Wait for processing to complete.

3\. Open the resulting item.

4\. Verify whether I01, I02 and I03 are included.

5\. Check for image-limit errors or warnings.

6\. Compare the selected images against the confirmed image-selection algorithm.

**Expected result:**

The definitive expected result depends on the meaning of "first images up to the limit."

Source document — 50 MB cumulative limit

I01 30 MB I02 25 MB I03 10 MB

**Interpretation A — Stop at first overflow**

I01 Unused: 20 MB

Included: I01. Excluded: I02, I03. Total: 30 MB.

**Interpretation B — Skip and continue**

I01 I03 10 MB free

Included: I01, I03. Excluded: I02. Total: 40 MB.

Under both interpretations, I02 must not be included, the cumulative limit must not be exceeded, and no image-limit error must be displayed.

**Open question:** Does processing stop at the first image that exceeds the remaining budget, or continue searching for subsequent images that fit?

**TC-IMG-006 — A single image exceeds the entire document limit**

High

**Preconditions:** Common test setup.

**Test data:**

| **Image** | **Document order** | **Size in MB** |
|-----------|--------------------|----------------|
| I01       | 1                  | 50.000001      |

The document also contains valid text before and after I01.

**Steps:**

1\. Verify that I01 is a valid image of exactly 50,000,001 bytes.

2\. Upload the document.

3\. Wait until processing reaches a terminal state.

4\. Check whether an item was created.

5\. If created, inspect the item for I01 and the source text.

6\. Request verification of the corresponding PostgreSQL processing result and MySQL item state.

**Expected result:**

\- I01 must not be included in the final selected images.

\- No error must be displayed specifically because the cumulative image limit was exceeded.

**Undefined behavior:**

The requirement does not establish whether the system should create a text-only item when no image fits within the limit.

The final item-creation assertion remains pending Product clarification.

**TC-IMG-007 — Image limit leaves a destination field containing only text**

Critical

**Preconditions:** The customized template contains two HTML Editor fields:

\- Installation Procedure.

\- Troubleshooting.

**Test data:**

| **Image** | **Size in MB** | **Destination field**  |
|-----------|----------------|------------------------|
| I01       | 30             | Installation Procedure |
| I02       | 20             | Installation Procedure |
| I03       | 5              | Troubleshooting        |
| Total     | 55             |                        |

The Troubleshooting section contains valid text, but I03 is its only image.

**Steps:**

1\. Prepare the document with clearly separated Installation and Troubleshooting sections.

2\. Ensure each section contains unique text markers.

3\. Upload the document.

4\. Wait until processing reaches a terminal state.

5\. Verify the selected image identities.

6\. Inspect the Troubleshooting field if an item is created.

7\. Verify the resulting processing and item states through the available backend evidence.

**Expected result:**

\- I01 and I02 are retained by the image-selection process.

\- I03 is excluded because the cumulative limit has already been reached.

\- No error is displayed specifically because I03 exceeds the image budget.

\- The image budget remains at 50 MB.

**Undefined behavior:**

The requirement also states that a field must contain both text and at least one image.

After I03 is discarded, the Troubleshooting field contains only text.

Product must clarify whether the system should:

\- Allow the text-only field.

\- Reject or omit the field.

\- Reject item creation.

\- Apply another explicitly defined validation rule.

Until this is clarified, QA cannot establish the correct final item state.

**TC-IMG-008 — Shared image budget across fields and independent budget for each document**

High

**Preconditions:** The customized template contains an HTML Editor field and an Upload field with unambiguous image-matching descriptions.

The compatibility of Upload fields with the text-and-image validation rule has been confirmed.

**Test data:**

Document A:

| **Image** | **Order** | **Size in MB** | **Destination** |
|-----------|-----------|----------------|-----------------|
| I01       | 1         | 20             | HTML Editor     |
| I02       | 2         | 20             | Upload          |
| I03       | 3         | 10             | HTML Editor     |
| I04       | 4         | 5              | HTML Editor     |
| Total     |           | 55             |                 |

Document B:

| **Image** | **Order** | **Size in MB** | **Destination** |
|-----------|-----------|----------------|-----------------|
| I05       | 1         | 25             | HTML Editor     |
| I06       | 2         | 25             | Upload          |
| Total     |           | 50             |                 |

**Steps:**

1\. Upload Document A.

2\. Wait for processing and open the resulting item.

3\. Verify image selection across both field types.

4\. Without changing the user session, upload Document B as a separate item-creation request.

5\. Open the second resulting item.

6\. Verify the identities and destination fields of its images.

7\. Request database verification for both upload requests.

**Expected result:**

Document A:

\- I01, I02 and I03 are included.

\- I04 is excluded.

\- The combined selected source image size across both field types is 50 MB.

\- No image-limit error or warning is displayed.

Document B:

\- I05 and I06 are both included.

\- The second document receives its own independent 50 MB budget.

\- Images from Document A are not included in Document B's item.

Database verification:

\- Two distinct item records exist in MySQL.

\- Each item contains only the image references selected for its own source document.

\- The corresponding final processing results in PostgreSQL, where available, are correctly associated with their respective upload requests.

**3. Test coverage summary**

| **Scenario**                               | **Test case**             |
|--------------------------------------------|---------------------------|
| Boundary: 50 MB − 1 byte                   | TC-IMG-001                |
| Boundary: exactly 50 MB                    | TC-IMG-002                |
| Boundary: 50 MB + 1 byte                   | TC-IMG-003                |
| Additional images after reaching the limit | TC-IMG-004                |
| Stop versus skip algorithm                 | TC-IMG-005                |
| Single oversized image                     | TC-IMG-006                |
| Text-only field after image omission       | TC-IMG-007                |
| Shared budget across fields                | TC-IMG-008                |
| Independent budget per document            | TC-IMG-008                |
| Silent image omission                      | All relevant cases        |
| PostgreSQL/MySQL verification              | TC-IMG-004, 006, 007, 008 |

**4. Open questions for the Product Manager**

| **ID** | **Question**                                                                                         | **Why it matters**                                                         |
|--------|------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------|
| Q01    | Does 50 MB mean 50,000,000 or 52,428,800 bytes?                                                      | Determines exact boundary values.                                          |
| Q02    | Is image size measured before or after extraction, compression, conversion or encoding?              | Determines how test fixtures must be prepared.                             |
| Q03    | How is image order determined, and does processing stop or continue after the first oversized image? | Determines exactly which images should be retained.                        |
| Q04    | What happens when image omission leaves a text-only field or document?                               | Resolves the conflict between the size limit and field-content validation. |
| Q05    | Are discarded images logged, and does the silent-drop rule prohibit warnings as well as errors?      | Determines observability and UI expectations.                              |

**Testing status:** These are proposed test cases. No tests have been executed. Scenarios dependent on undefined business rules cannot receive a definitive Pass/Fail result until those rules are confirmed.
