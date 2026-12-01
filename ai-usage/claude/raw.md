### Ambiguities and assumptions

| **\#** | **Ambiguity**                                                                                                            | **Assumption used in the test cases**                                                   |
|--------|--------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------|
| A1     | What "first images" means: order in the document, extraction order, or field order.                                      | Order of appearance in the source document, top to bottom.                              |
| A2     | How the size is measured, and what 1 MB is.                                                                              | Size of each extracted image file. 1 MB = 1,048,576 bytes, so 50 MB = 52,428,800 bytes. |
| A3     | Whether a total of exactly 50 MB is allowed. The story says "exceeds".                                                   | A total of exactly 50 MB is processed in full.                                          |
| A4     | What happens to the image that crosses the limit.                                                                        | It is not processed at all. No partial images.                                          |
| A5     | Whether images after the crossing image are processed if they still fit.                                                 | No assumption. Marked as an open question (OQ-4).                                       |
| A6     | What happens when a field is left with text only. The rule "text and at least one image" conflicts with the silent drop. | No assumption. Marked as an open question (OQ-5).                                       |
| A7     | Whether the limit is per document or per field.                                                                          | Per document, for all fields together (HTML Editor and Upload).                         |
| A8     | Whether a dropped image is stored anywhere (PostgreSQL, logs).                                                           | No assumption. Marked as an open question (OQ-7).                                       |

**Common preconditions for all test cases:** see the Preconditions row in each case. All test documents are DOCX files. Each image is placed between text paragraphs, and the image sizes are checked before the test.

### Test cases

### TC-01. Total image size just below the limit (49.9 MB)

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-01</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Total image size just below the limit (49.9 MB)</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX, 3 images in the "Overview" section, with a text paragraph before each image:</p>
<p>IMG-1 = 20.0 MB, IMG-2 = 20.0 MB, IMG-3 = 9.9 MB (in this order).</p>
<p>Total = 49.9 MB.</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Overview" field in the HTML Editor.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>The item is created.</p>
<p>"Overview" contains IMG-1, IMG-2 and IMG-3 in this order, each one after the same text paragraph as in the source document.</p>
<p>No error, warning or message about images is shown.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-02. Total image size exactly at the limit (50.0 MB)

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-02</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Total image size exactly at the limit (50.0 MB)</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX, 3 images in "Overview": IMG-1 = 20.0 MB, IMG-2 = 20.0 MB, IMG-3 = 10.0 MB.</p>
<p>Total = 50.0 MB (52,428,800 bytes).</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Overview" field in the HTML Editor.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>Based on assumption A3: "Overview" contains all 3 images in the original order and positions.</p>
<p>No error, warning or message about images is shown.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-03. Total image size just above the limit (50.1 MB)

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-03</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Total image size just above the limit (50.1 MB)</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX, 3 images in "Overview": IMG-1 = 20.0 MB, IMG-2 = 20.0 MB, IMG-3 = 10.1 MB.</p>
<p>Total = 50.1 MB. IMG-3 crosses the limit.</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Overview" field in the HTML Editor.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>"Overview" contains IMG-1 and IMG-2 in their original positions.</p>
<p>IMG-3 is not in the field. The text paragraph that was before IMG-3 is still in the field.</p>
<p>No error, warning or message about images is shown.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-04. Image that crosses the limit is followed by a smaller image

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-04</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Image that crosses the limit is followed by a smaller image</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX, 4 images in "Overview": IMG-1 = 30 MB, IMG-2 = 15 MB, IMG-3 = 10 MB, IMG-4 = 2 MB.</p>
<p>Running total: 30 / 45 / 55 / 57 MB. IMG-3 crosses the limit. IMG-4 would still fit after IMG-2 (45 + 2 = 47 MB).</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Overview" field in the HTML Editor.</p>
<p>8. Write down whether IMG-4 is in the field.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>"Overview" contains IMG-1 and IMG-2.</p>
<p>IMG-3 is not in the field.</p>
<p>No error, warning or message about images is shown.</p>
<p>IMG-4: not defined in the story. Record the actual result and see OQ-4.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-05. Dropping an image leaves a field with text only

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-05</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Dropping an image leaves a field with text only</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX with 2 sections:</p>
<p>"Overview": text + IMG-1 = 45 MB.</p>
<p>"Installation": text + IMG-2 = 10 MB.</p>
<p>Running total: 45 / 55 MB. IMG-2 crosses the limit.</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open "Overview" and "Installation" in the HTML Editor.</p>
<p>8. Compare the text in "Installation" with the source document.</p>
<p>9. Write down if the item is saved and if any field is marked.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>"Overview" contains its text and IMG-1.</p>
<p>"Installation" contains the same text as the source document and no image.</p>
<p>IMG-2 is not in any field.</p>
<p>No error message about images is shown.</p>
<p>Whether the item is saved, and whether "Installation" breaks the "text and image" rule: not defined. Record the actual result and see OQ-5.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-06. Image for the Upload field comes after the limit

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-06</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Image for the Upload field comes after the limit</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P2 – Medium</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>DOCX, 3 images:</p>
<p>IMG-1 = 25 MB in "Overview", IMG-2 = 25 MB in "Installation" (each after a text paragraph).</p>
<p>IMG-3 = 5 MB at the end, with the caption "Main product photo of the device" (matches the Upload field "Product Photo").</p>
<p>Running total: 25 / 50 / 55 MB.</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Product Photo" field.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>"Overview" contains IMG-1. "Installation" contains IMG-2 (based on A3).</p>
<p>"Product Photo" has no file.</p>
<p>No error, warning or message about images is shown.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-07. Database check after the limit is exceeded

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-07</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>Database check after the limit is exceeded</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P1 – High</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p>
<p>Read access to PostgreSQL (Document Processing) and MySQL (Item Service).</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th>The same DOCX as in TC-03: IMG-1 = 20.0 MB, IMG-2 = 20.0 MB, IMG-3 = 10.1 MB.</th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Run steps 1–5 from TC-03.</p>
<p>2. Get the document ID and the created item ID from the UI or the API response.</p>
<p>3. In PostgreSQL, select the processing result and the image records for this document ID (table names to be confirmed with the developers).</p>
<p>4. In MySQL, select the created item and the values of the "Overview" field by the item ID.</p>
<p>5. Compare the number of images in PostgreSQL and in MySQL.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>PostgreSQL: the processing status is successful and has no error text.</p>
<p>PostgreSQL: there are image records for IMG-1 and IMG-2. Their total size is 41,943,040 bytes (40 MB), which is not more than 52,428,800 bytes.</p>
<p>PostgreSQL: whether a record for IMG-3 exists (for example, with a "skipped" status) is not defined. See OQ-7.</p>
<p>MySQL: the "Overview" value has exactly 2 image references, for IMG-1 and IMG-2.</p>
<p>MySQL: there is no &lt;img&gt; tag with an empty or broken source where IMG-3 was.</p>
<p>The number of placed images is the same in PostgreSQL and MySQL (2).</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### TC-08. "First images" depends on the order in the document

<table>
<colgroup>
<col style="width: 20%" />
<col style="width: 79%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>ID</strong></th>
<th>TC-08</th>
</tr>
<tr class="odd">
<th><strong>Title</strong></th>
<th>"First images" depends on the order in the document</th>
</tr>
<tr class="header">
<th><strong>Priority</strong></th>
<th>P2 – Medium</th>
</tr>
<tr class="odd">
<th><strong>Preconditions</strong></th>
<th><p>User: test account with the Content Manager role.</p>
<p>Permission: upload source documents and create items.</p>
<p>Template: T_ProductGuide with fields "Overview" (HTML Editor), "Installation" (HTML Editor) and "Product Photo" (Upload, description "Main product photo of the device").</p></th>
</tr>
<tr class="header">
<th><strong>Test data</strong></th>
<th><p>The same 3 images as in TC-03, in reverse order:</p>
<p>IMG-A = 10.1 MB, IMG-B = 20.0 MB, IMG-C = 20.0 MB.</p>
<p>Running total: 10.1 / 30.1 / 50.1 MB. IMG-C crosses the limit.</p></th>
</tr>
<tr class="odd">
<th><strong>Steps</strong></th>
<th><p>1. Log in as the Content Manager user.</p>
<p>2. Open the "Create item from document" page.</p>
<p>3. Select the template T_ProductGuide.</p>
<p>4. Upload the test document.</p>
<p>5. Wait until the processing status is "Completed".</p>
<p>6. Open the created item and review every field.</p>
<p>7. Open the "Overview" field in the HTML Editor.</p></th>
</tr>
<tr class="header">
<th><strong>Expected result</strong></th>
<th><p>"Overview" contains IMG-A and IMG-B.</p>
<p>IMG-C is not in the field.</p>
<p>This confirms that the kept images depend on the order in the document (A1), not on the image size.</p></th>
</tr>
</thead>
<tbody>
</tbody>
</table>

### Open questions for the Product Manager

- OQ-1: Does "first images" mean the order in the document, the extraction order, or the field order?

- OQ-2: How is the image size measured (original size in the document or size after extraction), and is 1 MB = 1,000,000 or 1,048,576 bytes?

- OQ-3: Is a total of exactly 50 MB fully processed?

- OQ-4: After an image crosses the limit, are later smaller images that still fit processed, or does processing stop?

- OQ-5: If a field is left with text only after the drop, is the item still created? Does this field break the "text and at least one image" rule?

- OQ-6: Is the limit per document for all fields together, or per field?

- OQ-7: Is a dropped image stored or logged anywhere, even if the user sees no error?

- OQ-8: Are duplicate images counted once or every time? Does a GIF source document count toward the limit?
