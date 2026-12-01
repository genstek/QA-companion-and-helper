from pathlib import Path

import log_triage

SAMPLE = Path(__file__).parent / "samples" / "doc-processing.log"


def test_sample_log_from_the_assignment_is_flagged_as_missing_ack():
    requests, unparsed = log_triage.parse(SAMPLE.read_text(encoding="utf-8").splitlines())
    assert unparsed == []
    assert len(requests) == 1
    req = requests[0]
    assert req.request_id == "a1b2c3"
    assert req.images == 14 and req.images_mb == 38.2
    assert req.saved_status == "ok"
    assert req.last_stage == "event_sent"
    assert req.outcome == "NO_ACK"
    assert req.ack_wait_s == 30
    assert req.inferred_lines == 4
    assert log_triage.seconds_between(req.received_at, req.event_sent_at) == 6


def test_size_below_limit_is_not_reported_as_a_limit_problem():
    requests, _ = log_triage.parse(SAMPLE.read_text(encoding="utf-8").splitlines())
    assert not any("above the 50 MB limit" in n for n in requests[0].notes)


def test_acknowledged_request_and_unparsed_lines():
    lines = [
        "2026-06-10 10:00:00 INFO [doc-processing] Received upload request id=ok1",
        "2026-06-10 10:00:01 INFO [doc-processing] Extracted 3 images, total size 61.0 MB",
        "2026-06-10 10:00:05 INFO [doc-processing] Writing result to PostgreSQL — status: ok",
        "2026-06-10 10:00:05 INFO [doc-processing] Sending completion event to Item Service",
        "2026-06-10 10:00:06 INFO [doc-processing] Acknowledgement received from Item Service id=ok1",
        "garbage line",
    ]
    requests, unparsed = log_triage.parse(lines)
    assert unparsed == ["garbage line"]
    req = requests[0]
    assert req.outcome == "ACK" and req.last_stage == "acknowledged"
    assert any("above the 50 MB limit" in n for n in req.notes)


def test_cli_exit_code_signals_missing_ack(capsys):
    assert log_triage.main([str(SAMPLE)]) == 1
    assert "a1b2c3" in capsys.readouterr().out
