You are an experienced QA engineer. Write test cases for ONE scenario of a feature in a web knowledge-management platform.
Feature context (copied from the user story):
- Content Managers upload a source document (DOC, DOCX, PDF, XLS, XLSX, PPT, or GIF). An AI layer (OpenAI GPT) reads it and fills the fields of a customized template (internal subtype starts with "T_").
- The AI extracts all images and places them: in HTML Editor fields at their original position in the text; in Upload fields by matching the field name and description.
- "A field must contain both text and at least one image - an image-only field is not allowed."
- "Total image size limit is 50 MB per document. If the total exceeds this, the system processes only the first images up to the limit. Additional images are silently ignored - no error is shown to the user."
- Architecture: Document Processing service (Python) writes results to PostgreSQL; Item Service (Java monolith) creates the item in MySQL.
Scenario to cover: the 50 MB total image size limit and the silent drop of images.
Requirements for your answer:
1. First list the ambiguities in the requirement that affect the expected results (for example, what "first images" means), and state the assumption you use for each.
2. Then write 6-8 test cases. Each must have: ID, title, priority, preconditions (user, permission, template), exact test data (number of images, size of each image in MB, their order in the document), numbered steps, and a specific, checkable expected result. Never write "works correctly" or "as expected".
3. Include boundary values just below, at and above 50 MB, the case where the image that crosses the limit is followed by a smaller image, and the case where dropping images leaves a field with text only.
4. Include at least one check at the database level (PostgreSQL and/or MySQL), and say what you would look for.
5. Do not invent behavior that the story does not state. If something is undefined, mark it as an open question instead of an expected result.
Format: a numbered list of test cases, then a short list of open questions for the Product Manager.
