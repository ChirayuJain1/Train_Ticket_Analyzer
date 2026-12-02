# CSC 805 - Phase 3: Train Ticket Distributed Tracing Dashboard

**Group 1:** Chirayu Jain, Diya Sehgal, Rajveer Khurana  
**Course:** CSC 805 - Data Visualization, Fall 2026  
**Stack:** HTML, CSS, JavaScript, D3.js (locally bundled v3.5.6), Python 3 (standard library), CSV

## 1. Run the complete dashboard (WSL / Ubuntu)

Extract the ZIP. Open WSL and change into the extracted project folder. For example, if you extracted the folder to `D:\CSC 805\Phase3`, run:

```bash
cd "/mnt/d/CSC 805/Phase3/CSC805_Phase3_Complete"
python3 -m http.server 8000
```

Open **http://localhost:8000/** in your Windows browser.

**Do not double-click `index.html`.** Running a small HTTP server allows D3.js to read its CSV file correctly. No Python dependencies, Node packages, database, or network access are required to run the packaged dashboard. D3.js is provided in `vendor/d3.v3.min.js`.

If port 8000 is already in use:

```bash
python3 -m http.server 8080
```

Then visit **http://localhost:8080/**.

## 2. Connect your data

### Option A: Use the included dataset (already connected)

The app loads `data/processed_traces.csv` when the page starts. It is **your actual Phase 2 CSV**, containing **2,146 spans and 15 variables**. No setup is needed beyond running the server.

### Option B: Replace it with a newer processed CSV

1. Keep the same column names as the original processed CSV.
2. Place your new file in `data/` and rename it to `processed_traces.csv`, replacing the older copy.
3. Refresh `http://localhost:8000/` (Ctrl+Shift+R if the browser cached an old copy).

### Option C: Use the in-app CSV selector

Open **Dataset & methods** in the sidebar and click **Choose CSV file**. This reads the selected CSV in your browser and immediately redraws the charts. It does **not** permanently replace the file in `data/`, and the file is not uploaded to an external server. Reloading the page returns to the included file.

### Option D: Generate a bigger sample from the original 14.5 GB archive

The extracted dataset should contain the three directories `ts-order-service`, `ts-travel-service`, and `ts-route-plan-service`. Run this in the Phase 3 folder:

```bash
python3 scripts/preprocess_traces.py \
    "/mnt/d/CSC 805/dataCleaning/Data" \
    --files-per-service 25 \
    --output data/processed_traces.csv
```

Use the *actual path on your computer* in place of the path shown. The script reads up to 25 JSON-formatted `.txt`/`.json` files **per service**, one file at a time. To process more, increase `--files-per-service` to 50, 100, etc. It is not necessary to process all 14.5 GB for a class demo.

Verify the generated file:

```bash
python3 scripts/validate_data.py data/processed_traces.csv
```

It reports records, unique trace IDs, matched parent references, and service totals.

## 3. What the dashboard includes

| View | Implementation |
| --- | --- |
| Overview | Live count of spans and trace IDs, average latency, per-service trend lines, service share, service metrics |
| Service performance | Median/P95 comparison, latency distribution box plots, 10 slowest recorded spans |
| Request activity | Stacked activity by selected time interval, HTTP method comparison, activity heatmap |
| Service connections | Interactive D3 force graph of observed outbound client-span destinations, draggable nodes, connection table |
| Trace explorer | Real parent-child relationships where both spans are present; nanosecond-precision offsets via BigInt; searchable trace IDs |
| Dataset & methods | CSV import, data dictionary, summary, preprocessing and interpretation notes |

**All other views** follow the global service, method, and endpoint filters. The trace explorer intentionally uses all rows for the selected trace ID, even when filters are active, so cross-service relationships are not accidentally hidden. Use **Export filtered CSV** to save the current filtered records.

## 4. Why the visualizations use spans rather than 'requests'

Each row of this CSV describes an **observed span**, not necessarily a complete end-to-end user request. Therefore a span count is not equivalent to a request count. The matching `trace_id` / `parent_span_id` fields support some cross-service links, but many related spans may fall outside the bounded sample. Destination names are obtained from HTTP URLs; the service network only counts client spans (`span_kind == 3`). The graph is an **observed outbound-call view**, not a complete call graph.

**Sample facts:** 2,146 spans; 2,028 trace IDs; 118 traces with more than one span; 92 observable parent-child matches; 3 source microservices; a short interval on July 30, 2024; only status 200 appears in this CSV. The project should not present the status results as a realistic production error rate.

## 5. Project structure

```text
CSC805_Phase3_Complete/
├── index.html                  Entry page
├── styles.css                  Layout and styles
├── app.js                      D3.js charts, filters, timeline, CSV upload
├── data/
│   └── processed_traces.csv    Original 2,146-row dataset
├── vendor/
│   ├── d3.v3.min.js            Bundled D3.js library for offline use
│   └── LICENSE_D3.txt
├── scripts/
│   ├── preprocess_traces.py    JSON -> CSV conversion
│   ├── validate_data.py       Built-in validation (no packages needed)
│   └── generate_reports.py    Optional: regenerate PDFs (requires pandas, Pillow, ReportLab)
├── screenshots/                Captures of all six real dashboard views
├── docs/
│   ├── Phase3_Group_Report.pdf
│   ├── DEMO_SCRIPT.md
│   ├── Individual_Work_Report_Draft.pdf
│   ├── INDIVIDUAL_WORK_REPORT_EDIT.md
│   ├── REPORT_LINKS_README.md
│   └── SUBMISSION_CHECKLIST.md
└── README.md
```

## 6. Validation performed

- `node --check app.js` passed.
- All six screens rendered in a headless Chromium browser without JavaScript errors.
- Filtering by service and method, endpoint search, trace selection, CSV export, and manual CSV import were tested.
- Preprocessing test using the three originally shared JSON files extracted 157 span records and 4 matching parent relationships.
- `validate_data.py` checked the supplied 2,146-row file, reporting zero invalid records.

## 7. Phase 3 submission requirements

The **group report** is included as `docs/Phase3_Group_Report.pdf` and has six screenshots from the implemented dashboard (not the Phase 2 sketches). You still need to:

1. Record and upload your own 2–3-minute demo using `docs/DEMO_SCRIPT.md` as a guide, then add its video link.
2. Upload the source folder to **your** GitHub repository and add that repository URL to the final submission/report source.
3. Confirm the facts in the individual contributions template before submitting.

No GitHub repository or hosted video was created in this ZIP; external publication requires the group's account.

## 8. References and AI assistance

- Benchmark: https://github.com/FudanSELab/train-ticket
- Tracing dataset: https://zenodo.org/records/14921120

**AI-use statement:** AI assistance was used to help structure and format the reports, improve wording and grammar, and develop, review, and debug the Python preprocessing script and JavaScript dashboard code. The data and statistics come from the provided trace files and processed CSV.
