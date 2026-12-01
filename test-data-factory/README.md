# Test-data factory: 50 MB image limit

Builds reproducible test documents for the rule *"Total image size limit is 50 MB per
document … only the first images up to the limit are processed … additional images are
silently ignored"* (Part 2 of the assignment). It uses only the Python standard library.

| File | What it is |
|---|---|
| `factory.py` | CLI: exact-size PNG files, DOCX documents and a manifest per case |
| `limit_rule.py` | Reference model (test oracle) of the rule under all 8 interpretations |
| `cases.json` | The boundary cases with expected results; generated, also read by the companion page |
| `test_*.py` | pytest checks for the factory and the oracle |

## How the data is made

- Every image is a **valid PNG of an exact byte size**. Each one is a 32×32 solid-colour square:
  IMG-01 is red, IMG-02 green, IMG-03 blue and so on, so a tester can see which images survived.
  It is padded to the target size with a private ancillary chunk (`qaPd`) that decoders ignore.
- The padding is **seeded pseudo-random bytes**, so it does not compress and every run produces
  identical files (same SHA-256).
- Inside the DOCX the images are **stored uncompressed**. The size of an image inside the
  document is then the same whether the system measures the compressed or the extracted bytes.
- `manifest.json` lists each image's label, colour, size, running total and SHA-256, plus the
  expected processed/dropped result under every interpretation of the rule.

## Usage

```bash
python3 test-data-factory/factory.py list
python3 test-data-factory/factory.py build boundary-above        # -> test-data-factory/out/boundary-above/
python3 test-data-factory/factory.py build --all
python3 test-data-factory/factory.py png 1048576 one-mib.png --color teal
python3 test-data-factory/factory.py cases-json                  # regenerate cases.json after editing cases
python3 -m pytest -q test-data-factory
```

## Cases

| Case | Sizes (bytes, document order) | What it shows |
|---|---|---|
| `tc05-over` | 4 × 12,000,000 · 5,000,000 · 1,000,000 | TC-05 `tc05_over`: image 5 crosses the limit, image 6 follows it |
| `tc05-below` / `tc05-exact` / `tc05-above` | 20,000,000 + 29,999,999 / 30,000,000 / 30,000,001 | TC-05 byte boundaries (decimal MB, assumption A2) |
| `tc05-single` | 50,000,001 | TC-05: one image larger than the limit on its own |
| `tc05-doc` | 25,000,000 · 25,000,000 | TC-05 `tc05_docA` / `tc05_docB`: the limit is per document |
| `boundary-below` | 6 images, total 52,428,799 | All images processed |
| `boundary-exact` | 6 images, total 52,428,800 | Whether the limit is inclusive |
| `boundary-above` | 6 images, total 52,428,801 | Last image dropped silently |
| `unit-discriminator` | 6 images, total 51,000,000 | Decimal (50,000,000) or binary (52,428,800) MB |
| `order-big-first` | 31,457,280 · 26,214,400 · 1,048,576 | Stop at first overflow vs skip and continue |
| `order-small-first` | 1,048,576 · 26,214,400 · 31,457,280 | "First" means document order |
| `single-oversized` | 1,048,576 · 53,000,000 · 2,097,152 | One image larger than the whole limit |
| `decimal-below` / `-exact` / `-above` | 6 images, total 49,999,999 / 50,000,000 / 50,000,001 | Decimal boundaries; run them if `unit-discriminator` shows decimal MB |
| `html-positions` | 200,000 · 200,000 | Images keep their position between paragraphs (HTML Editor field) |
| `damaged-images` | 1,048,576 (valid) · 524,288 (truncated) · 0 (empty) · 1,048,576 (valid) | Damaged images do not break item creation |

The working assumption is decimal MB (50 MB = 50,000,000 bytes), stop at the first image that does
not fit, and the limit is inclusive (A2 in the submission document). Every case lists its expected result under all
eight interpretations, so a single run tells you which interpretation the system implements.
