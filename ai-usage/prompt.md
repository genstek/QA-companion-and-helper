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
