import base64
import json
import re

import build_single_html as b


def test_rewrite_imports_static_and_dynamic():
    src = "import { a } from './app.js';\nconst m = await import('./lab.js');\nimport x from \"./vendor/marked.esm.js\";"
    out = b.rewrite_imports(src, "")
    assert "from '@qa/app.js'" in out
    assert "import('@qa/lab.js')" in out
    assert 'from "@qa/vendor/marked.esm.js"' in out
    assert "./" not in out


def test_rewrite_imports_inside_a_subfolder():
    assert b.rewrite_imports("import y from './x.js';", "vendor") == "import y from '@qa/vendor/x.js';"


def test_every_module_is_rewritten_and_the_entry_exists():
    modules = b.collect_modules()
    assert "@qa/app.js" in modules and "@qa/vendor/marked.esm.js" in modules
    for name, src in modules.items():
        assert not re.search(r"""(from\s*|import\s*\(\s*)['"]\./""", src), name


def test_embeds_cover_the_files_the_page_fetches():
    embeds = b.collect_embeds()
    for path in ["docs/ANSWERS.md", "ai-usage/models.json", "ai-usage/prompt.md", "test-data-factory/cases.json",
                 "data/traceability.json", "data/incident.json", "data/go-no-go.json", "data/automation-tools.json",
                 "tools/samples/doc-processing.log", "demo/ai-usage/models.json"]:
        assert path in embeds, path
    models = json.loads(embeds["ai-usage/models.json"])
    for m in models["models"]:
        if m["status"] == "done":
            assert m["raw"] in embeds and m["review"] in embeds


def test_script_json_cannot_close_the_script_element():
    assert "</script>" not in b.script_json({"x": "</script><b>"})


def test_build_produces_one_self_contained_page():
    html = b.build()
    assert '<link rel="stylesheet"' not in html
    assert 'src="assets/app.js"' not in html
    assert '<script type="importmap">' in html
    assert "window.__QA_EMBED__" in html
    imap = json.loads(re.search(r'<script type="importmap">(.*?)</script>', html, re.S).group(1))
    app = base64.b64decode(imap["imports"]["@qa/app.js"].split(",", 1)[1]).decode()
    assert "@qa/vendor/marked.esm.js" in app
