#!/usr/bin/env python3
"""Cross-database consistency check (Part 3, Question 3).

The Document Processing Service writes its result to PostgreSQL; the Item
Service (monolith) creates the item in MySQL. If a result with status "ok"
exists in PostgreSQL but there is no item in MySQL for the same request, the
upload was lost between the two services. That is the failure users report.

Input: two CSV exports for the same time window (column names are
assumptions; adjust the --pg-* / --my-* options to the real schema):

  PostgreSQL:  request_id,status,finished_at
  MySQL:       item_id,source_request_id,created_at

Usage:
  python3 tools/reconcile.py tools/samples/pg_results.example.csv tools/samples/mysql_items.example.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def reconcile(
    pg_rows: list[dict[str, str]],
    my_rows: list[dict[str, str]],
    pg_id: str = "request_id",
    pg_status: str = "status",
    my_ref: str = "source_request_id",
    ok_value: str = "ok",
) -> dict:
    ok_ids = [r[pg_id] for r in pg_rows if r[pg_status].strip().lower() == ok_value]
    all_pg_ids = {r[pg_id] for r in pg_rows}
    items_by_request: dict[str, int] = {}
    for r in my_rows:
        ref = r[my_ref].strip()
        if ref:
            items_by_request[ref] = items_by_request.get(ref, 0) + 1

    orphans = sorted(i for i in set(ok_ids) if i not in items_by_request)
    duplicates = sorted(i for i, n in items_by_request.items() if n > 1)
    unknown = sorted(i for i in items_by_request if i not in all_pg_ids)
    failed_in_processing = sorted(
        r[pg_id] for r in pg_rows if r[pg_status].strip().lower() != ok_value
    )
    rate = len(orphans) / len(set(ok_ids)) if ok_ids else 0.0
    return {
        "processed_ok": len(set(ok_ids)),
        "items_created": len(items_by_request),
        "orphans": orphans,
        "orphan_rate": round(rate, 4),
        "duplicate_items": duplicates,
        "items_without_processing_result": unknown,
        "failed_in_processing": failed_in_processing,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pg_csv", type=Path)
    parser.add_argument("mysql_csv", type=Path)
    parser.add_argument("--pg-id", default="request_id")
    parser.add_argument("--pg-status", default="status")
    parser.add_argument("--my-ref", default="source_request_id")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)

    result = reconcile(
        read_csv(args.pg_csv), read_csv(args.mysql_csv), args.pg_id, args.pg_status, args.my_ref
    )
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"processed ok in PostgreSQL : {result['processed_ok']}")
        print(f"items created in MySQL     : {result['items_created']}")
        print(f"lost between the services  : {len(result['orphans'])} ({result['orphan_rate']:.0%})")
        for req_id in result["orphans"]:
            print(f"  - {req_id}")
        if result["duplicate_items"]:
            print(f"duplicate items            : {', '.join(result['duplicate_items'])}")
        if result["items_without_processing_result"]:
            print(f"items with no PG result    : {', '.join(result['items_without_processing_result'])}")
    return 1 if result["orphans"] else 0


if __name__ == "__main__":
    sys.exit(main())
