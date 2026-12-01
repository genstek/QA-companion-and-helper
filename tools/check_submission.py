#!/usr/bin/env python3
"""Pre-submission check of the Word document.

Finds what must not reach the reviewer:
- placeholders: [FILL IN …], [PASTE …], [DRAFT …], [CHECK …], TODO, template text
- invisible bidirectional control characters (U+202A–U+202E, U+2066–U+2069):
  in test data they silently change a character count
- missing document properties (title, author)

Usage:
  python3 tools/check_submission.py                 # checks docs/QA_Home_Assignment_Gennady_Glukhov.docx
  python3 tools/check_submission.py path/to/file.docx

Exit code 1 if anything blocks sending (placeholders or missing properties).
"""

from __future__ import annotations

import argparse
import re
import sys
import zipfile
from dataclasses import dataclass
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DOCX = ROOT / "docs" / "QA_Home_Assignment_Gennady_Glukhov.docx"

PLACEHOLDERS = [
    re.compile(r"\[(?:FILL IN|PASTE|DRAFT|CHECK|TO BE COMPLETED|TODO)[^\]]*\]", re.IGNORECASE),
    re.compile(r"\bTODO\b"),
    re.compile(r"<username>|DD Month \d{4}|lorem ipsum", re.IGNORECASE),
]
BIDI = re.compile(r"[‪-‮⁦-⁩]")
BIDI_NAMES = {"⁦": "LRI", "⁧": "RLI", "⁨": "FSI", "⁩": "PDI",
              "‪": "LRE", "‫": "RLE", "‬": "PDF", "‭": "LRO", "‮": "RLO"}


@dataclass
class Issue:
    kind: str        # "placeholder" | "bidi" | "metadata"
    blocking: bool
    where: str
    text: str


def paragraphs(docx: Path) -> list[str]:
    xml = zipfile.ZipFile(docx).read("word/document.xml").decode("utf-8")
    out = []
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, re.S):
        text = "".join(re.findall(r"<w:t(?: [^>]*)?>([^<]*)</w:t>", p))
        if text.strip():
            out.append(unescape(text))
    return out


def find_issues(paras: list[str]) -> list[Issue]:
    issues = []
    for n, text in enumerate(paras, start=1):
        for pattern in PLACEHOLDERS:
            for m in pattern.finditer(text):
                issues.append(Issue("placeholder", True, f"paragraph {n}", m.group(0)[:100]))
        marks = BIDI.findall(text)
        if marks:
            names = ", ".join(sorted({BIDI_NAMES.get(c, hex(ord(c))) for c in marks}))
            excerpt = BIDI.sub("·", text)[:80]
            issues.append(Issue("bidi", False, f"paragraph {n}", f"{len(marks)} invisible mark(s) ({names}): {excerpt}"))
    return issues


def metadata_issues(docx: Path) -> list[Issue]:
    xml = zipfile.ZipFile(docx).read("docProps/core.xml").decode("utf-8")
    issues = []
    for tag, label in (("dc:title", "title"), ("dc:creator", "author")):
        m = re.search(rf"<{tag}[^>]*>([^<]*)</{tag}>", xml)
        if not m or not m.group(1).strip():
            issues.append(Issue("metadata", True, "document properties", f"{label} is empty"))
    return issues


def check(docx: Path) -> list[Issue]:
    return metadata_issues(docx) + find_issues(paragraphs(docx))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("docx", nargs="?", type=Path, default=DEFAULT_DOCX)
    args = parser.parse_args(argv)
    issues = check(args.docx)
    blocking = [i for i in issues if i.blocking]
    for i in issues:
        flag = "BLOCKER" if i.blocking else "warning"
        print(f"{flag:8} {i.kind:12} {i.where:14} {i.text}")
    print(f"\n{len(blocking)} blocker(s), {len(issues) - len(blocking)} warning(s) in {args.docx.name}")
    if not issues:
        print("Ready to send.")
    return 1 if blocking else 0


if __name__ == "__main__":
    sys.exit(main())
