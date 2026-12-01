import pytest

import check_submission as cs
import sync_answers


@pytest.mark.skipif(sync_answers.pandoc_version() != sync_answers.PANDOC_VERSION,
                    reason=f"needs pandoc {sync_answers.PANDOC_VERSION} (CI installs it)")
def test_answers_md_is_generated_from_the_current_docx():
    assert sync_answers.OUT.read_text(encoding="utf-8") == sync_answers.build(), (
        "docs/ANSWERS.md is out of date: run python3 tools/sync_answers.py"
    )


def test_core_metadata_of_the_submission():
    meta = sync_answers.core_meta(sync_answers.DOCX)
    assert meta["title"] and meta["author"]


def test_placeholders_are_blockers_and_bidi_marks_are_warnings():
    issues = cs.find_issues([
        "Tool and model: [FILL IN: e.g. ChatGPT]",
        "[PASTE THE RAW RESPONSE HERE]",
        "Keep this [CHECK after run] line",
        "A TODO left behind",
        "Hebrew ⁧שלב⁩ test data",
        "Clean paragraph with [brackets] that are fine",
    ])
    kinds = [(i.kind, i.blocking) for i in issues]
    assert kinds.count(("placeholder", True)) == 4
    assert ("bidi", False) in kinds
    assert all("brackets" not in i.text for i in issues)


def test_check_runs_on_the_real_submission():
    issues = cs.check(cs.DEFAULT_DOCX)
    assert all(i.kind in {"placeholder", "bidi", "metadata"} for i in issues)
    assert not [i for i in issues if i.kind == "metadata"]


def test_cli_exit_code_reflects_blockers(tmp_path, capsys):
    code = cs.main([str(cs.DEFAULT_DOCX)])
    out = capsys.readouterr().out
    blockers = [i for i in cs.check(cs.DEFAULT_DOCX) if i.blocking]
    assert code == (1 if blockers else 0)
    assert "blocker(s)" in out
