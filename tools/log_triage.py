#!/usr/bin/env python3
"""Triage Document Processing Service logs (Part 3, Question 2).

Reads log lines in the format shared by DevOps:

    2026-06-10 09:14:08 INFO [doc-processing] Sending completion event to Item Service

and reports, per upload request, the last pipeline stage reached and whether
the Item Service acknowledged the completion event.

Only two of the six sample lines carry a request id. Lines without one are
attributed to the most recent request id seen for the same service; with
concurrent uploads that guess can be wrong. The report counts these lines,
because adding the request id to every line is one of the recommendations
in Part 3.

Usage:
  python3 tools/log_triage.py tools/samples/doc-processing.log
  python3 tools/log_triage.py tools/samples/doc-processing.log --json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path

LINE = re.compile(
    r"^(?P<ts>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+(?P<level>[A-Z]+)\s+\[(?P<service>[\w.-]+)\]\s+(?P<msg>.*)$"
)
REQUEST_ID = re.compile(r"\bid=(?P<id>[\w-]+)")
EXTRACTED = re.compile(r"Extracted (?P<count>\d+) images, total size (?P<mb>[\d.]+) MB")
SAVED = re.compile(r"Writing result to PostgreSQL\W+status: (?P<status>\w+)")
NO_ACK = re.compile(r"No acknowledgement received from (?P<target>[\w ]+?) after (?P<secs>\d+)s")
ACK = re.compile(r"(?<!No )acknowledg(?:ement|ed)\b", re.IGNORECASE)

STAGES = ["received", "extracted", "ai_response", "saved", "event_sent", "acknowledged"]
LIMIT_MB = 50


@dataclass
class Request:
    request_id: str
    service: str
    received_at: str | None = None
    images: int | None = None
    images_mb: float | None = None
    saved_status: str | None = None
    event_sent_at: str | None = None
    last_stage: str | None = None
    outcome: str = "IN_PROGRESS"
    ack_wait_s: int | None = None
    inferred_lines: int = 0
    notes: list[str] = field(default_factory=list)

    def reach(self, stage: str) -> None:
        if self.last_stage is None or STAGES.index(stage) > STAGES.index(self.last_stage):
            self.last_stage = stage


def parse(lines: list[str]) -> tuple[list[Request], list[str]]:
    requests: dict[str, Request] = {}
    last_id_by_service: dict[str, str] = {}
    unparsed: list[str] = []

    for raw in lines:
        line = raw.rstrip("\n")
        if not line.strip():
            continue
        m = LINE.match(line)
        if not m:
            unparsed.append(line)
            continue
        ts, service, msg = m["ts"], m["service"], m["msg"]

        id_match = REQUEST_ID.search(msg)
        if id_match:
            req_id = id_match["id"]
            last_id_by_service[service] = req_id
            inferred = False
        elif service in last_id_by_service:
            req_id = last_id_by_service[service]
            inferred = True
        else:
            unparsed.append(line)
            continue

        req = requests.setdefault(req_id, Request(req_id, service))
        if inferred:
            req.inferred_lines += 1

        if msg.startswith("Received upload request"):
            req.received_at = ts
            req.reach("received")
        elif mm := EXTRACTED.search(msg):
            req.images, req.images_mb = int(mm["count"]), float(mm["mb"])
            req.reach("extracted")
        elif "OpenAI response received" in msg:
            req.reach("ai_response")
        elif mm := SAVED.search(msg):
            req.saved_status = mm["status"]
            req.reach("saved")
        elif msg.startswith("Sending completion event"):
            req.event_sent_at = ts
            req.reach("event_sent")
        elif mm := NO_ACK.search(msg):
            req.outcome = "NO_ACK"
            req.ack_wait_s = int(mm["secs"])
        elif ACK.search(msg):
            req.outcome = "ACK"
            req.reach("acknowledged")

    for req in requests.values():
        if req.images_mb is not None and req.images_mb > LIMIT_MB:
            req.notes.append(f"images total {req.images_mb} MB is above the {LIMIT_MB} MB limit")
        if req.outcome == "NO_ACK" and req.saved_status == "ok":
            req.notes.append(
                "result saved in PostgreSQL but not acknowledged by the Item Service: "
                "check the Item Service and MySQL for this request"
            )
        if req.inferred_lines:
            req.notes.append(f"{req.inferred_lines} line(s) had no request id and were attributed by order")
    return list(requests.values()), unparsed


def seconds_between(a: str | None, b: str | None) -> int | None:
    if not a or not b:
        return None
    fmt = "%Y-%m-%d %H:%M:%S"
    return int((datetime.strptime(b, fmt) - datetime.strptime(a, fmt)).total_seconds())


def render(requests: list[Request], unparsed: list[str]) -> str:
    out = [f"{'request':<12}{'last stage':<14}{'outcome':<12}{'images':>7}{'MB':>8}  notes"]
    for r in requests:
        out.append(
            f"{r.request_id:<12}{r.last_stage or '-':<14}{r.outcome:<12}"
            f"{r.images if r.images is not None else '-':>7}"
            f"{r.images_mb if r.images_mb is not None else '-':>8}  "
            + ("; ".join(r.notes) or "-")
        )
    failed = [r for r in requests if r.outcome == "NO_ACK"]
    out.append("")
    out.append(f"{len(requests)} request(s), {len(failed)} without acknowledgement")
    if unparsed:
        out.append(f"{len(unparsed)} line(s) not parsed")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("logfile", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    requests, unparsed = parse(args.logfile.read_text(encoding="utf-8").splitlines())
    if args.json:
        print(json.dumps({"requests": [asdict(r) for r in requests], "unparsed": unparsed}, indent=2))
    else:
        print(render(requests, unparsed))
    return 1 if any(r.outcome == "NO_ACK" for r in requests) else 0


if __name__ == "__main__":
    sys.exit(main())
