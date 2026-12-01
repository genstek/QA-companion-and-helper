#!/usr/bin/env python3
"""Build a single self-contained HTML file of the companion page.

The site itself has no build step. This optional export inlines everything
into one file that opens offline (double-click, or attach it to an email):

- assets/style.css            -> <style>
- assets/**/*.js (ES modules) -> an import map of data: URLs; relative
                                 imports are rewritten to "@qa/<path>"
- data files (Markdown, JSON, CSV, log, demo/) -> window.__QA_EMBED__,
                                 which assets/app.js reads instead of fetch()

Usage:
  python3 tools/build_single_html.py                # -> dist/qa-companion.html
  python3 tools/build_single_html.py --out FILE
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "dist" / "qa-companion.html"

IMPORT_RE = re.compile(r"""(\bfrom\s*|\bimport\s*\(\s*)(['"])\./([\w./-]+\.js)\2""")
EMBED_DIRS = ["data", "demo", "ai-usage"]
EMBED_FILES = [
    "docs/ANSWERS.md",
    "test-data-factory/cases.json",
    "tools/samples/doc-processing.log",
    "tools/samples/pg_results.example.csv",
    "tools/samples/mysql_items.example.csv",
]
TEXT_SUFFIXES = {".md", ".json", ".csv", ".log", ".txt"}


def rewrite_imports(source: str, module_dir: str) -> str:
    """'./x.js' -> '@qa/<module_dir>/x.js' (paths relative to assets/)."""
    def repl(m: re.Match) -> str:
        target = f"{module_dir}/{m.group(3)}" if module_dir else m.group(3)
        return f"{m.group(1)}{m.group(2)}@qa/{target}{m.group(2)}"
    return IMPORT_RE.sub(repl, source)


def collect_modules(root: Path = ROOT) -> dict[str, str]:
    modules = {}
    assets = root / "assets"
    for path in sorted(assets.rglob("*.js")):
        rel = path.relative_to(assets).as_posix()
        module_dir = str(Path(rel).parent.as_posix()) if "/" in rel else ""
        modules[f"@qa/{rel}"] = rewrite_imports(path.read_text(encoding="utf-8"), module_dir)
    return modules


def collect_embeds(root: Path = ROOT) -> dict[str, str]:
    files = {}
    for rel in EMBED_FILES:
        files[rel] = (root / rel).read_text(encoding="utf-8")
    for d in EMBED_DIRS:
        for path in sorted((root / d).rglob("*")):
            if path.is_file() and path.suffix in TEXT_SUFFIXES:
                files[path.relative_to(root).as_posix()] = path.read_text(encoding="utf-8")
    return files


def script_json(value) -> str:
    """JSON that is safe inside a <script> element."""
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/")


def build(root: Path = ROOT) -> str:
    html = (root / "index.html").read_text(encoding="utf-8")
    css = (root / "assets" / "style.css").read_text(encoding="utf-8")
    modules = collect_modules(root)
    import_map = {
        "imports": {
            name: "data:text/javascript;base64," + base64.b64encode(src.encode("utf-8")).decode("ascii")
            for name, src in modules.items()
        }
    }
    embeds = collect_embeds(root)

    link = '<link rel="stylesheet" href="assets/style.css">'
    entry = '<script type="module" src="assets/app.js"></script>'
    if link not in html or entry not in html:
        raise RuntimeError("index.html no longer has the expected stylesheet link or entry script")
    html = html.replace(link, f"<style>\n{css}\n</style>")
    html = html.replace(
        entry,
        f"<script>window.__QA_EMBED__ = {script_json(embeds)};</script>\n"
        f'  <script type="importmap">{script_json(import_map)}</script>\n'
        "  <script type=\"module\">import '@qa/app.js';</script>",
    )
    return html


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args(argv)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    html = build()
    args.out.write_text(html, encoding="utf-8")
    print(f"wrote {args.out} ({len(html.encode('utf-8')):,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
