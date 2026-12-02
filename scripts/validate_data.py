#!/usr/bin/env python3
"""Validate a processed Train Ticket trace CSV without third-party Python packages."""
import argparse
import csv
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

FIELDS = {'service', 'trace_id', 'span_id', 'parent_span_id', 'span_name', 'span_kind',
          'start_time_unix_nano', 'end_time_unix_nano', 'duration_ms', 'http_method',
          'http_status_code', 'destination_service', 'endpoint_path', 'component', 'source_file'}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('csv_file', nargs='?', default='data/processed_traces.csv', type=Path)
    a = ap.parse_args()
    totals = Counter()
    traces = Counter()
    by_service = Counter()
    start_min = start_max = None
    parents = defaultdict(set)
    pending = []
    problems = []
    with a.csv_file.open(newline='', encoding='utf-8') as handle:
        reader = csv.DictReader(handle)
        missing = FIELDS - set(reader.fieldnames or [])
        if missing:
            raise SystemExit('Missing columns: ' + ', '.join(sorted(missing)))
        for line, row in enumerate(reader, start=2):
            try:
                start, end = int(row['start_time_unix_nano']), int(row['end_time_unix_nano'])
                duration = float(row['duration_ms'])
                if start > end or duration < 0:
                    raise ValueError('negative timestamp interval or duration')
            except (ValueError, TypeError) as err:
                problems.append(f'Line {line}: {err}')
                continue
            totals['spans'] += 1
            traces[row['trace_id']] += 1
            by_service[row['service']] += 1
            if not row['parent_span_id']:
                totals['missing_parent_ids'] += 1
            if row['http_status_code'] and row['http_status_code'] != '200':
                totals['non_200_codes'] += 1
            parents[row['trace_id']].add(row['span_id'])
            pending.append((row['trace_id'], row['parent_span_id']))
            start_min = start if start_min is None else min(start_min, start)
            start_max = start if start_max is None else max(start_max, start)
    totals['matched_parent_links'] = sum(bool(pid) and pid in parents[tid] for tid, pid in pending)
    multi = sum(n > 1 for n in traces.values())
    def utc(n):
        return datetime.fromtimestamp(n // 1_000_000_000, timezone.utc).isoformat() if n is not None else 'n/a'
    print(f'File: {a.csv_file}')
    print(f'Records: {totals["spans"]:,} | Variables: {len(FIELDS)} | Trace IDs: {len(traces):,}')
    print(f'Traces with 2+ spans: {multi} | Matched parent links: {totals["matched_parent_links"]}')
    print(f'Blank parent IDs: {totals["missing_parent_ids"]:,} | Non-200 codes: {totals["non_200_codes"]}')
    print(f'Time window (UTC): {utc(start_min)} to {utc(start_max)}')
    for svc, n in sorted(by_service.items()):
        print(f'  {svc}: {n:,} spans')
    print('Invalid records:', len(problems))
    for problem in problems[:5]:
        print('  ', problem)
    if problems:
        raise SystemExit(1)

if __name__ == '__main__':
    main()
