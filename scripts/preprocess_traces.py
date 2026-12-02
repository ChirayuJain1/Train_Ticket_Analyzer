#!/usr/bin/env python3
"""Convert a bounded sample of Train Ticket JSON-formatted trace .txt files to CSV.

Example (from the Phase 3 folder in WSL):
    python3 scripts/preprocess_traces.py \
        "/mnt/d/CSC 805/dataCleaning/Data" \
        --files-per-service 25 \
        --output data/processed_traces.csv

This reads one JSON file at a time. It does NOT load the full 14.5 GB dataset.
"""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

DEFAULT_SERVICES = [
    "ts-order-service",
    "ts-travel-service",
    "ts-route-plan-service",
]
COLUMNS = [
    "service", "trace_id", "span_id", "parent_span_id", "span_name",
    "span_kind", "start_time_unix_nano", "end_time_unix_nano",
    "duration_ms", "http_method", "http_status_code",
    "destination_service", "endpoint_path", "component", "source_file",
]


def typed_value(node):
    """Convert an OpenTelemetry-style attribute value to its native scalar."""
    if isinstance(node, dict):
        for key in ("string_value", "int_value", "double_value", "bool_value", "stringValue", "intValue"):
            if key in node:
                return node[key]
        return None
    return node


def attributes(items):
    result = {}
    for a in items or []:
        if isinstance(a, dict) and a.get("key"):
            result[a["key"]] = typed_value(a.get("value", {}))
    return result


def records_from_file(path):
    with path.open("r", encoding="utf-8") as handle:
        document = json.load(handle)
    groups = document.get("resource_spans", document.get("resourceSpans", []))
    for group in groups:
        resource = attributes(group.get("resource", {}).get("attributes", []))
        source_service = str(resource.get("service.name", path.parent.name))
        scopes = group.get("scopeSpans", group.get("scope_spans", []))
        for scope in scopes:
            for span in scope.get("spans", []):
                start = span.get("start_time_unix_nano", span.get("startTimeUnixNano"))
                end = span.get("end_time_unix_nano", span.get("endTimeUnixNano"))
                try:
                    start, end = int(start), int(end)
                    if end < start:
                        continue
                except (TypeError, ValueError):
                    continue
                attr = attributes(span.get("attributes", []))
                url = str(attr.get("http.url") or "")
                parsed = urlparse(url)
                # Only client-span URLs are used by the service network view.
                status = attr.get("http.status_code", "")
                yield {
                    "service": source_service,
                    "trace_id": str(span.get("trace_id", span.get("traceId", ""))),
                    "span_id": str(span.get("span_id", span.get("spanId", ""))),
                    "parent_span_id": str(span.get("parent_span_id", span.get("parentSpanId", "")) or ""),
                    "span_name": str(span.get("name") or ""),
                    "span_kind": span.get("kind", ""),
                    "start_time_unix_nano": start,
                    "end_time_unix_nano": end,
                    "duration_ms": round((end - start) / 1_000_000, 6),
                    "http_method": str(attr.get("http.method") or ""),
                    "http_status_code": status if status is not None else "",
                    "destination_service": parsed.hostname or "",
                    "endpoint_path": parsed.path or "",
                    "component": str(attr.get("component") or ""),
                    "source_file": path.name,
                }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dataset_root", type=Path, help="Folder containing service subfolders")
    parser.add_argument("--services", nargs="+", default=DEFAULT_SERVICES, help="Service folder names")
    parser.add_argument("--files-per-service", type=int, default=25, help="Maximum files from each service (default: 25)")
    parser.add_argument("--output", type=Path, default=Path("data/processed_traces.csv"))
    args = parser.parse_args()
    if args.files_per_service < 1:
        parser.error("--files-per-service must be at least 1")
    if not args.dataset_root.is_dir():
        parser.error(f"Dataset directory was not found: {args.dataset_root}")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    span_counts, file_counts = Counter(), Counter()
    seen_errors = []
    with args.output.open("w", newline="", encoding="utf-8") as out:
        writer = csv.DictWriter(out, fieldnames=COLUMNS)
        writer.writeheader()
        for service in args.services:
            folder = args.dataset_root / service
            if not folder.is_dir():
                print(f"WARNING: missing service folder: {folder}")
                continue
            # Deterministic selection keeps reruns reproducible.
            paths = sorted([p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in {".txt", ".json"}])
            chosen = paths[:args.files_per_service]
            print(f"{service}: processing {len(chosen)} of {len(paths)} files")
            for path in chosen:
                try:
                    for row in records_from_file(path):
                        writer.writerow(row)
                        span_counts[row["service"]] += 1
                    file_counts[service] += 1
                except (json.JSONDecodeError, UnicodeError, OSError, ValueError, KeyError) as error:
                    seen_errors.append(f"{path.name}: {error}")
                    print(f"  Skipping unreadable file {path.name}: {error}")
    print(f"\nCSV written to: {args.output.resolve()}")
    print(f"Files processed: {sum(file_counts.values())}")
    print(f"Spans exported: {sum(span_counts.values()):,}")
    print("Spans by source service:")
    for service, count in sorted(span_counts.items()):
        print(f"  {service}: {count:,}")
    print(f"Files with errors: {len(seen_errors)}")
    if not span_counts:
        print("WARNING: No spans were produced. Check your folder names and source JSON format.")


if __name__ == "__main__":
    main()
