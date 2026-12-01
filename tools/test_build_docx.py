import json
import zipfile

import pytest

import build_docx

RUBRIC = [{"id": "a", "name": "Crit A", "hint": ""}, {"id": "b", "name": "Crit B", "hint": ""}]


def data(*models):
    return {"rubric": RUBRIC, "models": list(models)}


def test_demote_headings_outside_code_only_and_capped():
    src = "# One\n## Two\n```\n# not a heading\n```\n##### Five\nText # not\n#NoSpace\n"
    assert build_docx.demote_headings(src) == (
        "### One\n#### Two\n```\n# not a heading\n```\n###### Five\nText # not\n#NoSpace\n"
    )


def test_demote_headings_handles_tilde_fences_and_keeps_text_identical():
    src = "~~~md\n# kept\n~~~\n# H\nbody\n"
    out = build_docx.demote_headings(src)
    assert out == "~~~md\n# kept\n~~~\n### H\nbody\n"
    assert out.replace("### H", "# H") == src


def test_scorecard_without_reviewed_tools():
    text = build_docx.render_scorecard(data({"id": "x", "name": "X", "status": "pending"}))
    assert "No tool has been reviewed yet" in text


def test_scorecard_with_reviewed_tools_computes_totals():
    m1 = {"id": "g", "name": "G", "status": "done", "scores": {"a": 2, "b": 1}}
    m2 = {"id": "c", "name": "C", "status": "done", "scores": {"a": 0, "b": 0}}
    text = build_docx.render_scorecard(data(m1, m2, {"id": "p", "name": "P", "status": "pending"}))
    assert "| Criterion | G | C |" in text
    assert "| Crit A | 2 | 0 |" in text
    assert "**3 / 4**" in text and "**0 / 4**" in text
    assert "| P" not in text


def test_appendix_uses_raw_file_with_demoted_headings(tmp_path):
    raw = tmp_path / "ai-usage" / "g" / "raw.md"
    raw.parent.mkdir(parents=True)
    raw.write_text("# Answer\n\n| a | b |\n|---|---|\n| x<br>y | z |\n", encoding="utf-8")
    before = raw.read_bytes()
    m = {"id": "g", "name": "Google G", "status": "done", "raw": "ai-usage/g/raw.md", "scores": {}}
    text = build_docx.render_appendix(data(m), tmp_path)
    assert "## A.1 · Google G" in text
    assert "### Answer" in text and "x<br>y" in text
    assert raw.read_bytes() == before  # the raw file is never modified


def test_appendix_without_reviewed_tools():
    assert "No tool has been run yet" in build_docx.render_appendix(data())


def test_assemble_replaces_both_markers_once():
    answers = f"intro\n{build_docx.SCORECARD_MARKER}\nmid\n{build_docx.APPENDIX_MARKER}\n"
    out = build_docx.assemble(answers, data())
    assert "<!--" not in out
    with pytest.raises(ValueError):
        build_docx.assemble("no markers", data())


def test_real_answers_file_has_the_markers():
    answers = build_docx.ANSWERS.read_text(encoding="utf-8")
    real = json.loads(build_docx.MODELS.read_text(encoding="utf-8"))
    out = build_docx.assemble(answers, real)
    assert build_docx.SCORECARD_MARKER not in out and build_docx.APPENDIX_MARKER not in out


def test_find_todos():
    assert build_docx.find_todos("a\n> **TODO (author):** x\nb") == ["> **TODO (author):** x"]


def test_strip_directory_entries(tmp_path):
    path = tmp_path / "x.docx"
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("word/", "")
        zf.writestr("word/document.xml", "<doc/>")
    assert build_docx.strip_directory_entries(path) == 1
    with zipfile.ZipFile(path) as zf:
        assert zf.namelist() == ["word/document.xml"]
        assert zf.read("word/document.xml") == b"<doc/>"
    assert build_docx.strip_directory_entries(path) == 0
