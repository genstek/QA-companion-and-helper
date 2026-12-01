from pathlib import Path

import reconcile

SAMPLES = Path(__file__).parent / "samples"


def test_example_exports_show_three_lost_uploads_out_of_ten():
    result = reconcile.reconcile(
        reconcile.read_csv(SAMPLES / "pg_results.example.csv"),
        reconcile.read_csv(SAMPLES / "mysql_items.example.csv"),
    )
    assert result["processed_ok"] == 10
    assert result["orphans"] == ["r-0003", "r-0008", "r-0010"]
    assert result["orphan_rate"] == 0.3
    assert result["failed_in_processing"] == ["r-0005"]
    assert result["duplicate_items"] == []


def test_duplicates_and_unknown_items_are_reported():
    pg = [{"request_id": "a", "status": "ok"}, {"request_id": "b", "status": "OK"}]
    my = [
        {"source_request_id": "a"},
        {"source_request_id": "a"},
        {"source_request_id": "b"},
        {"source_request_id": "zzz"},
        {"source_request_id": ""},
    ]
    result = reconcile.reconcile(pg, my)
    assert result["orphans"] == []
    assert result["duplicate_items"] == ["a"]
    assert result["items_without_processing_result"] == ["zzz"]


def test_empty_input_does_not_divide_by_zero():
    assert reconcile.reconcile([], [])["orphan_rate"] == 0.0
