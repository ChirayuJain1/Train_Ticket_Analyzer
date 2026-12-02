# CSC 805 - Phase 3: Train Ticket Distributed Tracing Dashboard

**Group 1**

- Chirayu Jain
- Diya Sehgal
- Rajveer Khurana

**Course:** CSC 805 - Data Visualization  
**Semester:** Fall 2026  
**University:** San Francisco State University

## 1. Project Overview

Our project is an interactive web-based visualization dashboard for analyzing distributed tracing data from the Train Ticket microservices application. The system helps users explore service performance, span activity, communication between microservices, and individual trace timelines.

We used D3.js to create interactive visualizations with filtering, tooltips, and detailed data exploration.

## 2. Technologies Used

- **HTML:** Dashboard structure.
- **CSS:** User interface design and styling.
- **JavaScript:** Data handling and user interactions.
- **D3.js:** Interactive charts and visualizations.
- **Python:** Dataset cleaning and preprocessing.
- **CSV:** Storage of processed tracing data.

## 3. Running the Project

Download or clone the repository and open a terminal in the project directory.

Run the following command:

```bash
python3 -m http.server 8000
```

Open the following URL in a web browser:

http://localhost:8000/

The D3.js library and processed dataset are included in the project. No additional packages are required to run the dashboard.

## 4. Dataset

The original dataset contains distributed tracing information from the Train Ticket microservices application. The extracted dataset is approximately 14.5 GB. We selected and preprocessed a smaller subset for our visualization system.

| Attribute | Value |
|---|---:|
| Total spans | 2,146 |
| Data variables | 15 |
| Unique trace IDs | 2,028 |
| Source microservices | 3 |
| Traces with multiple spans | 118 |
| Matched parent-child relationships | 92 |

The three selected microservices are:

- `ts-order-service`
- `ts-travel-service`
- `ts-route-plan-service`

Python was used to extract relevant fields from the original JSON-formatted files, calculate span durations, and convert the data into CSV format.

### Connecting the Dataset

The dashboard automatically loads the following file:

```text
data/processed_traces.csv
```

Users can also import another compatible CSV file through the **Dataset & Methods** page.

## 5. Dashboard Features

| View | Description |
|---|---|
| Overview | Displays overall span counts, trace counts, average latency, and service activity. |
| Service Performance | Compares service latency using percentile charts, box plots, and slowest recorded operations. |
| Request Activity | Displays activity over time using stacked bar charts, HTTP method comparisons, and a heatmap. |
| Service Connections | Uses an interactive network graph to visualize observed communication between microservices. |
| Trace Explorer | Displays individual spans and available parent-child relationships using a waterfall chart. |
| Dataset & Methods | Provides dataset information, variable descriptions, and CSV import functionality. |

The dashboard supports interactive tooltips, service filtering, HTTP method filtering, endpoint searching, trace selection, and CSV export.

## 6. System Architecture

```text
Original JSON Trace Dataset
            |
            v
    Python Preprocessing
            |
            v
      Processed CSV
            |
            v
    JavaScript Data Loading
            |
            v
    D3.js Visualizations
            |
            v
    Interactive Dashboard
```

## 7. Project Structure

```text
├── index.html
├── styles.css
├── app.js
├── data/
│   └── processed_traces.csv
├── vendor/
│   ├── d3.v3.min.js
│   └── LICENSE_D3.txt
├── scripts/
│   ├── preprocess_traces.py
│   └── validate_data.py
├── screenshots/
└── README.md
```

## 8. Testing and Limitations

We tested the dashboard views, filtering, trace selection, CSV import, and CSV export functionality.

The dataset represents a selected subset of the original tracing archive. Each record represents an individual span rather than a complete user request. Some parent spans may not be available in the selected dataset.

All recorded HTTP responses in the selected sample have status code 200. Therefore, the dataset is limited in its ability to demonstrate error patterns.

## 9. Data Sources

- Train Ticket Benchmark Repository:  
  https://github.com/FudanSELab/train-ticket

- Train Ticket Distributed Tracing Dataset:  
  https://zenodo.org/records/14921120
