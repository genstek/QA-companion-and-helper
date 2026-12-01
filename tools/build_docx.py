#!/usr/bin/env python3
"""Build the official submission (.docx) from docs/ANSWERS.md.

ANSWERS.md is rendered as-is on the companion page. For the Word document
two markers are filled from ai-usage/models.json, so that adding a tool
needs no hand edits here either:

  <!-- AI:SCORECARD -->  scorecard table of every reviewed ("done") tool
  <!-- AI:APPENDIX -->   Appendix A: each reviewed tool's raw response with
                         headings demoted two levels (formatting only; the
                         raw file itself is never modified)

Then the same pandoc call as documented in README.md runs on the assembled
copy (docs/_build/ANSWERS.assembled.md), and directory entries are removed
from the .docx zip (equivalent to `zip -d file.docx '*/'`).

Usage:
  python3 tools/build_docx.py             # build the .docx
  python3 tools/build_docx.py --pdf       # also convert to PDF with LibreOffice (docs/_build/)
  python3 tools/build_docx.py --make-reference   # regenerate docs/reference.docx
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
BUILD = DOCS / "_build"
ANSWERS = DOCS / "ANSWERS.md"
MODELS = ROOT / "ai-usage" / "models.json"
OUTPUT = DOCS / "QA_Home_Assignment_Gennady_Glukhov.docx"
REFERENCE = DOCS / "reference.docx"

SCORECARD_MARKER = "<!-- AI:SCORECARD -->"
APPENDIX_MARKER = "<!-- AI:APPENDIX -->"
FENCE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")
ATX = re.compile(r"^(#{1,6})(?=\s|$)")


# ------------------------------------------------------------ markdown

def demote_headings(markdown: str, levels: int = 2) -> str:
    """Add `levels` to every ATX heading outside fenced code, capped at 6."""
    out = []
    fence: str | None = None
    for line in markdown.splitlines(keepends=True):
        m = FENCE.match(line)
        if m:
            marker = m.group(1)
            if fence is None:
                fence = marker[0] * 3
            elif marker.startswith(fence):
                fence = None
            out.append(line)
            continue
        if fence is None:
            h = ATX.match(line)
            if h:
                line = "#" * min(6, len(h.group(1)) + levels) + line[len(h.group(1)):]
        out.append(line)
    return "".join(out)


def done_models(data: dict) -> list[dict]:
    return [m for m in data["models"] if m.get("status") == "done"]


def render_scorecard(data: dict) -> str:
    models = done_models(data)
    if not models:
        return "*No tool has been reviewed yet, so there are no scores to show.*\n"
    max_score = len(data["rubric"]) * 2
    header = "| Criterion | " + " | ".join(m["name"] for m in models) + " |"
    sep = "|" + "-" * 40 + "|" + "|".join("-" * 10 for _ in models) + "|"
    rows = [
        f"| {c['name']} | " + " | ".join(str(m["scores"][c["id"]]) for m in models) + " |"
        for c in data["rubric"]
    ]
    totals = [sum(m["scores"][c["id"]] for c in data["rubric"]) for m in models]
    rows.append("| **Total** | " + " | ".join(f"**{t} / {max_score}**" for t in totals) + " |")
    summary = ", ".join(f"{m['name']} {t} / {max_score}" for m, t in zip(models, totals))
    return "\n".join([header, sep, *rows, "", f"Total: {summary}.", ""])


def render_appendix(data: dict, root: Path = ROOT) -> str:
    models = done_models(data)
    if not models:
        return "*No tool has been run yet. Raw responses will appear here once they exist.*\n"
    parts = []
    for n, m in enumerate(models, start=1):
        raw_path = root / m["raw"]
        raw = raw_path.read_text(encoding="utf-8")
        parts.append(f"## A.{n} · {m['name']}\n\nSource file: `{m['raw']}`.\n\n{demote_headings(raw).rstrip()}\n")
    return "\n".join(parts)


def assemble(answers: str, data: dict, root: Path = ROOT) -> str:
    for marker in (SCORECARD_MARKER, APPENDIX_MARKER):
        if answers.count(marker) != 1:
            raise ValueError(f"expected exactly one {marker} in ANSWERS.md")
    return answers.replace(SCORECARD_MARKER, render_scorecard(data)).replace(
        APPENDIX_MARKER, render_appendix(data, root)
    )


def find_todos(markdown: str) -> list[str]:
    return [line.strip() for line in markdown.splitlines() if "TODO (author)" in line]


# ---------------------------------------------------------------- docx

def strip_directory_entries(path: Path) -> int:
    """Rewrite a zip without directory entries; return how many were removed."""
    with zipfile.ZipFile(path) as src:
        infos = src.infolist()
        dirs = [i for i in infos if i.filename.endswith("/")]
        if not dirs:
            return 0
        tmp = path.with_suffix(".tmp")
        with zipfile.ZipFile(tmp, "w") as dst:
            for info in infos:
                if not info.filename.endswith("/"):
                    dst.writestr(info, src.read(info))
    tmp.replace(path)
    return len(dirs)


def run_pandoc(source: Path, output: Path) -> None:
    if not shutil.which("pandoc"):
        sys.exit("pandoc is not installed")
    subprocess.run(
        [
            "pandoc", str(source), "--columns=40", "--lua-filter=br.lua",
            "--reference-doc=reference.docx", "-o", str(output),
        ],
        cwd=DOCS,
        check=True,
    )


def convert_to_pdf(docx: Path) -> Path:
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if not soffice:
        sys.exit("LibreOffice (soffice) is not installed")
    subprocess.run(
        [soffice, "--headless", "--convert-to", "pdf", "--outdir", str(BUILD), str(docx)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300,
    )
    return BUILD / (docx.stem + ".pdf")


def make_reference(target: Path = REFERENCE) -> None:
    """Pandoc's default reference.docx with readable tables, Calibri, A4 and
    each Part starting on a new page."""
    with tempfile.TemporaryDirectory() as tmp:
        src_path = Path(tmp) / "default.docx"
        subprocess.run(
            ["pandoc", "-o", str(src_path), "--print-default-data-file", "reference.docx"], check=True
        )
        with zipfile.ZipFile(src_path) as src, zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as dst:
            for info in src.infolist():
                if info.filename.endswith("/"):
                    continue
                data = src.read(info)
                if info.filename == "word/styles.xml":
                    data = _patch_styles(data.decode("utf-8")).encode("utf-8")
                elif info.filename == "word/document.xml":
                    data = _patch_document(data.decode("utf-8")).encode("utf-8")
                dst.writestr(info, data)


def _sub(pattern: str, repl: str, text: str) -> str:
    new, n = re.subn(pattern, repl, text, count=1, flags=re.S)
    if n != 1:
        raise RuntimeError(f"reference.docx patch did not apply: {pattern[:60]}")
    return new


def _patch_styles(s: str) -> str:
    calibri = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri" />'
    s = re.sub(r"<w:rFonts w:asciiTheme=\"m(?:inor|ajor)HAnsi\"[^>]*/>", calibri, s)
    s = _sub(r'(<w:rPrDefault>.*?)<w:sz w:val="24" />\s*<w:szCs w:val="24" />',
             r'\1<w:sz w:val="21" /><w:szCs w:val="21" />', s)
    # Body text: tighter spacing.
    s = _sub(r'(w:styleId="BodyText">.*?)<w:spacing w:before="180" w:after="180" />',
             r'\1<w:spacing w:before="80" w:after="120" />', s)
    # Every Part (Heading 1) starts on a new page.
    s = _sub(r'(w:styleId="Heading1">.*?<w:pPr>)', r'\1<w:pageBreakBefore />', s)
    s = _sub(r'(w:styleId="Heading1">.*?)<w:spacing w:before="480" w:after="0" />',
             r'\1<w:spacing w:before="0" w:after="120" />', s)
    for level in ("2", "3"):
        s = _sub(rf'(w:styleId="Heading{level}">.*?)<w:spacing w:before="200" w:after="0" />',
                 r'\1<w:spacing w:before="240" w:after="80" />', s)
    # Block quotes (TODO notes, the escalation message): left bar.
    s = _sub(r'(w:styleId="BlockText">.*?<w:pPr>)',
             r'\1<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="4F81BD" /></w:pBdr>', s)
    # Tables: grid borders, cell padding, bold shaded header row.
    border = 'w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"'
    s = _sub(
        r'(w:styleId="Table">.*?<w:tblPr>\s*<w:tblInd w:w="0" w:type="dxa" />)',
        r"\1<w:tblBorders>"
        + "".join(f"<w:{side} {border} />" for side in ("top", "left", "bottom", "right", "insideH", "insideV"))
        + "</w:tblBorders>",
        s,
    )
    s = _sub(r'(w:styleId="Table">.*?<w:tblCellMar>\s*)<w:top w:w="0" w:type="dxa" />',
             r'\1<w:top w:w="40" w:type="dxa" />', s)
    s = _sub(r'(w:styleId="Table">.*?<w:tblCellMar>.*?)<w:bottom w:w="0" w:type="dxa" />',
             r'\1<w:bottom w:w="40" w:type="dxa" />', s)
    s = _sub(
        r'(w:styleId="Table">.*?<w:tblStylePr w:type="firstRow">.*?<w:tcPr>)\s*<w:vAlign w:val="bottom"/>\s*<w:tcBorders>\s*<w:bottom w:val="single"/>\s*</w:tcBorders>',
        r'\1<w:shd w:val="clear" w:color="auto" w:fill="EDF1F7" />',
        s,
    )
    s = _sub(r'(w:styleId="Table">.*?<w:tblStylePr w:type="firstRow">)',
             r'\1<w:rPr><w:b /><w:bCs /></w:rPr>', s)
    return s


def _patch_document(d: str) -> str:
    sect = (
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838" />'
        '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" '
        'w:header="567" w:footer="567" w:gutter="0" /></w:sectPr>'
    )
    return _sub(r"</w:body>", sect + "</w:body>", d)


# ----------------------------------------------------------------- CLI

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--pdf", action="store_true", help="also write docs/_build/<name>.pdf")
    parser.add_argument("--make-reference", action="store_true", help="regenerate docs/reference.docx")
    args = parser.parse_args(argv)

    if args.make_reference:
        make_reference()
        print(f"wrote {REFERENCE.relative_to(ROOT)}")
        return 0

    answers = ANSWERS.read_text(encoding="utf-8")
    data = json.loads(MODELS.read_text(encoding="utf-8"))
    assembled = assemble(answers, data)

    BUILD.mkdir(exist_ok=True)
    source = BUILD / "ANSWERS.assembled.md"
    source.write_text(assembled, encoding="utf-8")
    run_pandoc(source, OUTPUT)
    removed = strip_directory_entries(OUTPUT)
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({removed} directory entries removed)")

    todos = find_todos(assembled)
    if todos:
        print(f"\nWARNING: {len(todos)} 'TODO (author)' note(s) remain; resolve them before submitting:")
        for line in todos:
            print(f"  {line[:110]}")

    if args.pdf:
        print(f"wrote {convert_to_pdf(OUTPUT).relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
