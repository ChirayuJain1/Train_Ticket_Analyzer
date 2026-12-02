import os, math, re
import pandas as pd
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.utils import ImageReader
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT

BASE=os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PDF=f'{BASE}/docs/Phase3_Group_Report.pdf'
GITHUB_URL=os.environ.get('CSC805_GITHUB_URL','[Group to add GitHub repository link]')
VIDEO_URL=os.environ.get('CSC805_VIDEO_URL','[Group to add hosted video link]')
IND=f'{BASE}/docs/Individual_Work_Report_Draft.pdf'
W,H=A4
NAVY=HexColor('#17364e')
TEAL=HexColor('#0e7f8b')
INK=HexColor('#1a2837')
MUTED=HexColor('#63758a')
LIGHT=HexColor('#e6eaf0')

style=ParagraphStyle('body',fontName='Helvetica',fontSize=10.2,leading=16,textColor=INK,spaceAfter=10)
style_sm=ParagraphStyle('small',fontName='Helvetica',fontSize=9.4,leading=14.3,textColor=INK)
style_cap=ParagraphStyle('caption',fontName='Helvetica',fontSize=10,leading=15.2,textColor=INK)

def para(c,txt,x,y,w,sty=style):
    p=Paragraph(txt,sty)
    aw,ah=p.wrap(w,900)
    p.drawOn(c,x,y-ah)
    return y-ah

def line(c,x1,y1,x2,y2,color=LIGHT,width=1):
    c.setStrokeColor(color);c.setLineWidth(width);c.line(x1,y1,x2,y2)

def base_page(c,title,number):
    c.setFillColor(NAVY)
    c.setFont('Helvetica-Bold',9)
    c.drawString(42,H-37,'CSC 805  /  PHASE 3')
    c.setFillColor(MUTED)
    c.setFont('Helvetica',9)
    c.drawRightString(W-42,H-37,'GROUP 1  |  FALL 2026')
    line(c,42,H-47,W-42,H-47,TEAL,1.25)
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',18);c.drawString(42,H-79,title)
    line(c,42,42,W-42,42,LIGHT,.8)
    c.setFillColor(MUTED);c.setFont('Helvetica',8)
    c.drawString(42,27,'Train Ticket Distributed Tracing Dashboard  |  CSC 805')
    c.drawRightString(W-42,27,str(number))

def rounded_box(c,x,y,w,h,fill=HexColor('#f5f8fa'),border=LIGHT,r=6):
    c.setFillColor(fill);c.setStrokeColor(border);c.roundRect(x,y,w,h,r,stroke=1,fill=1)

def tile(c,x,y,w,h,big,small):
    rounded_box(c,x,y,w,h)
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',18);c.drawString(x+13,y+h-29,str(big))
    c.setFillColor(MUTED);c.setFont('Helvetica',8.5);c.drawString(x+13,y+12,small)

def scaled_image(c,path,avail_x,top,avail_w,avail_h):
    img=Image.open(path);iw,ih=img.size
    scale=min(avail_w/iw,avail_h/ih)
    draw_w=iw*scale;draw_h=ih*scale
    x=avail_x+(avail_w-draw_w)/2
    y=top-draw_h
    c.drawImage(ImageReader(img),x,y,draw_w,draw_h,preserveAspectRatio=True,mask='auto')
    return y

def architecture(c,x,y,w,labels):
    heights=[54,54,54,54]
    for i,(title,sub) in enumerate(labels):
        yy=y-i*96
        rounded_box(c,x,yy,w,heights[i],fill=HexColor('#f2f7f8'),border=HexColor('#c8d9df'))
        c.setFont('Helvetica-Bold',12);c.setFillColor(NAVY);c.drawCentredString(x+w/2,yy+32,title)
        c.setFont('Helvetica',9);c.setFillColor(MUTED);c.drawCentredString(x+w/2,yy+16,sub)
        if i<len(labels)-1:
            c.setFillColor(TEAL); c.setFont('Helvetica-Bold',18);c.drawCentredString(x+w/2,yy-25,'v')

c=canvas.Canvas(PDF,pagesize=A4)
c.setTitle('CSC 805 Phase 3 - Train Ticket Distributed Tracing Dashboard')
c.setAuthor('Chirayu Jain, Diya Sehgal, Rajveer Khurana')

# Cover
c.setFillColor(NAVY);c.rect(0,H-165,W,165,stroke=0,fill=1)
c.setFillColor(white);c.setFont('Helvetica-Bold',14);c.drawString(58,H-65,'SAN FRANCISCO STATE UNIVERSITY')
c.setFont('Helvetica',12);c.drawString(58,H-90,'CSC 805  |  Data Visualization  |  Fall 2026')
c.setFillColor(TEAL);c.rect(58,H-186,100,4,stroke=0,fill=1)
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',29);c.drawString(58,H-270,'Visualization Project')
c.drawString(58,H-311,'Phase 3')
c.setFont('Helvetica',18);c.drawString(58,H-354,'Train Ticket Distributed Tracing')
c.drawString(58,H-378,'Dashboard Implementation')
line(c,58,H-410,W-58,H-410,LIGHT,1)
c.setFont('Helvetica-Bold',13);c.drawString(58,H-455,'Group 1')
c.setFont('Helvetica',12)
for i,name in enumerate(['Chirayu Jain','Diya Sehgal','Rajveer Khurana']):c.drawString(58,H-482-i*27,name)
c.setFillColor(MUTED);c.setFont('Helvetica',10);c.drawString(58,H-603,'Instructor: Dr. Shahrukh Humayoun')
c.drawString(58,H-626,'Department of Computer Science')
para(c,'This report describes the implemented visualization system, the processed dataset, and the six completed dashboard views.',58,H-675,W-116,style_sm)
c.setFillColor(MUTED);c.setFont('Helvetica',9);c.drawString(58,49,'CSC 805  |  Visualization System Implementation')
c.showPage()

# Section 1
base_page(c,'1. Project overview',2)
y=H-110
y=para(c,'We developed a web-based dashboard to study distributed tracing data from the Train Ticket microservices benchmark. The goal is to explore how often different operations appear in the recorded sample, compare their latency, and inspect the service calls and parent-child span relationships that can be recovered.',42,y,W-84)
y=para(c,'The system was implemented using HTML, CSS, JavaScript, and D3.js, with Python scripts for preprocessing and checking the original trace exports. All charts use the processed CSV; we did not generate artificial request statistics.',42,y-5,W-84)
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',13);c.drawString(42,y-20,'Implementation architecture')
architecture(c,93,370,410,[('Raw tracing dataset','Zenodo archive: JSON-formatted trace files'),('Python preprocessing','Read spans, extract attributes, calculate duration'),('Processed CSV','2,146 spans, 15 columns, three source services'),('D3.js dashboard','Six views, linked filters, trace explorer, CSV import')])
c.showPage()

# Dataset
base_page(c,'2. Dataset and preprocessing',3)
y=H-108
y=para(c,'<b>Dataset source:</b> Train Ticket tracing data on Zenodo (record 14921120). We used the FudanSELab Train Ticket repository to understand the microservices benchmark. The original extracted dataset is much larger; for the project, we selected 25 trace files from each of three service folders and created a smaller CSV for visualization.',42,y,W-84)
df=pd.read_csv(BASE+'/data/processed_traces.csv',dtype={'trace_id':str,'span_id':str,'parent_span_id':str},keep_default_na=False)
nfiles=df.groupby('service')['source_file'].nunique().sum()
tiles=[('2,146','Span records'),('2,028','Trace IDs'),('15','Variables'),('75','Source files')]
for i,(big,label) in enumerate(tiles):
    tile(c,42+i*129,y-100,119,75,big,label)
y-=132
c.setFont('Helvetica-Bold',12.5);c.setFillColor(NAVY);c.drawString(42,y,'Source services used in the sample')
y-=27
line(c,42,y+15,W-42,y+15,LIGHT,1)
col=[42,255,348,443]
for x,v in zip(col,['Service','Spans','Mean (ms)','P95 (ms)']):
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',9);c.drawString(x,y,v)
y-=21
for s,g in df.groupby('service'):
    vals=g.duration_ms
    c.setFillColor(INK);c.setFont('Helvetica',9.2)
    values=[s,int(vals.size),f'{vals.mean():.2f}',f'{vals.quantile(.95):.2f}']
    for x,v in zip(col,values):c.drawString(x,y,str(v))
    line(c,42,y-9,W-42,y-9,LIGHT,.6)
    y-=33
y-=9
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12.5);c.drawString(42,y,'Preprocessing and validation')
y-=14
y=para(c,'Each JSON-formatted <font name="Courier">.txt</font> file contains nested <font name="Courier">resource_spans</font>, <font name="Courier">scopeSpans</font>, and span objects. The preprocessing script extracts IDs, HTTP attributes, service names, URLs and timestamps, then calculates <b>duration_ms = (end - start) / 1,000,000</b>. It writes one record for each valid span with 15 fields.',42,y,W-84,style_sm)
y=para(c,'The output was checked for invalid durations and missing required fields. The dataset contains <b>118 trace IDs with more than one span</b> and <b>92 matching parent references</b> within the sample. The time coverage is approximately 15:00:15 to 15:04:11 UTC on July 30, 2024.',42,y-4,W-84,style_sm)
y=para(c,'<b>Limitations:</b> Because we sampled only three services and a short period, we cannot claim the results represent the entire benchmark. All 2,146 records have HTTP status 200, so the sample is not useful for measuring production error rates. One span does not necessarily equal one complete end-user request.',42,y-4,W-84,style_sm)
c.showPage()

# System description
base_page(c,'3. System description',4)
y=H-115
parts=[
('Navigation and view switching','A sidebar gives access to Overview, Service Performance, Request Activity, Service Connections, Trace Explorer, and Dataset &amp; Methods. Views use the same uploaded CSV and shared layout.'),
('Interactive charts','D3.js renders line charts, grouped and stacked bars, a donut chart, duration box plots, a service-call network, heatmaps, and a span waterfall. Tooltips show exact counts, durations, and service labels when the user hovers.'),
('Filtering and data loading','The global filters select a service, HTTP method, or matching endpoint text. Users can export filtered records as CSV. The dashboard loads <font name="Courier">data/processed_traces.csv</font> by default and can read a replacement compatible CSV with the file picker.'),
('Service connections','The graph uses only client spans (span_kind = 3) with destination hostnames inferred from HTTP URLs. Its edges describe observed outbound calls, not the full system architecture.'),
('Trace explorer','The trace view groups spans using trace_id and matches parent_span_id only when the referenced span occurs in the same sample. Nanosecond timestamp values are handled as integers so relative offsets are not distorted by floating-point precision.'),
]
for i,(h,t) in enumerate(parts):
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12);c.drawString(42,y,h);y=para(c,t,42,y-8,W-84,style_sm)-18
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12);c.drawString(42,y,'Implementation files')
y=para(c,'<font name="Courier">index.html</font> (layout), <font name="Courier">styles.css</font> (design), <font name="Courier">app.js</font> (data loading, filters, D3.js visualizations), <font name="Courier">vendor/d3.v3.min.js</font> (offline library), <font name="Courier">scripts/preprocess_traces.py</font> (raw JSON to CSV), and <font name="Courier">scripts/validate_data.py</font> (dataset checks).',42,y-11,W-84,style_sm)
c.showPage()

# Screenshots
shots=[
('Overview','overview.png','The overview shows the number of recorded spans, unique trace IDs, average span duration, and known non-2xx statuses. A timeline compares the activity from the three services, and the donut chart and table show the distribution of spans by service.'),
('Service performance','performance.png','This view compares median and 95th-percentile span durations for the source microservices. The distribution chart uses a logarithmic axis so shorter and longer durations can be examined together; a table shows the slowest observed spans.'),
('Request activity','activity.png','The stacked chart displays recorded span counts over time, and users can switch between 5-, 10-, 20-, and 30-second bins. Additional charts compare HTTP methods by service and show which time windows contain more recorded spans.'),
('Service connections','dependencies.png','The service network shows outbound calls captured in client spans, using HTTP destination hostnames as endpoints. Users can click or drag service nodes; a side panel and table provide counts and average client-span durations for the observed links.'),
('Trace explorer','traces.png','The trace explorer displays spans that share a selected trace ID and marks parent-child matches when both records are present. The waterfall chart uses the original timestamps to show when each span begins and how long it lasts, relative to the earliest observed span.'),
('Dataset & methods','dataset.png','The dataset view lists the column definitions, the sample summary, and important interpretation limits. Users can import a compatible processed CSV through the file picker and the charts update without uploading the file to a server.'),
]
for j,(heading,img,desc) in enumerate(shots,start=5):
    base_page(c,f'4.{j-4} {heading}',j)
    # A screenshot is included on every view page; do not substitute a wireframe.
    top=H-112
    image_path=f'{BASE}/screenshots/{img}'
    bottom=scaled_image(c,image_path,43,top,W-86,557)
    cy=bottom-26
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',10.5);c.drawString(43,cy,'Figure '+str(j-4)+': '+heading+' view')
    para(c,desc,43,cy-13,W-86,style_cap)
    c.showPage()

# Testing and submission
base_page(c,'5. Testing, limitations, and submission',11)
y=H-110
y=para(c,'<b>Testing:</b> We verified that the original processed file loads with 2,146 spans, that the six views render, and that service and method filters update the charts. We tested the endpoint search, trace selection, local CSV import, filtered CSV export, and the Python preprocessing and validation scripts.',42,y,W-84)
y=para(c,'<b>Dataset limitations:</b> This is a bounded subset with only three source services. Parent spans are not always present, so the trace explorer cannot reconstruct every complete distributed request. The observed connection graph is built from HTTP client-span destinations and should not be treated as a full benchmark topology.',42,y-5,W-84)
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12.5);c.drawString(42,y-12,'How to run')
y=para(c,'From the extracted source folder, run <font name="Courier">python3 -m http.server 8000</font>, then open <font name="Courier">http://localhost:8000/</font>. The dashboard loads <font name="Courier">data/processed_traces.csv</font> automatically. More detailed instructions and the JSON-to-CSV preprocessing command are in <font name="Courier">README.md</font>.',42,y-24,W-84,style_sm)
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12.5);c.drawString(42,y-15,'Sources and submission links')
y=para(c,'<b>Benchmark:</b> https://github.com/FudanSELab/train-ticket<br/><b>Dataset:</b> https://zenodo.org/records/14921120<br/><b>Demo video:</b> '+VIDEO_URL+'<br/><b>System source:</b> '+GITHUB_URL+'',42,y-24,W-84,style_sm)
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12.5);c.drawString(42,y-19,'AI-use statement')
y=para(c,'We used AI assistance to structure and format the report, improve English grammar and wording, and help develop, review, and debug the Python preprocessing code and JavaScript dashboard. All reported tracing statistics were calculated from the dataset.',42,y-29,W-84,style_sm)
y=para(c,'<b>Group contribution report:</b> The editable contribution draft is included separately and must be confirmed by the three members before submission. The video and GitHub links are left blank because the group has to publish those resources from its own accounts.',42,y-15,W-84,style_sm)
c.showPage()
c.save()

# Separate individual draft PDF, explicitly a draft.
c=canvas.Canvas(IND,pagesize=A4)
c.setTitle('CSC 805 Phase 3 - Individual Work Report (Draft for review)')
base_page(c,'Individual work report - draft',1)
y=H-113
y=para(c,'<b>Group 1:</b> Chirayu Jain, Diya Sehgal, Rajveer Khurana. These sections suggest a balanced division of responsibilities. <b>Review and revise them so they reflect the work actually performed.</b>',42,y,W-84,style_sm)-12
contributions=[
('Chirayu Jain','I worked on preparing and checking the tracing data for the dashboard. My tasks included reviewing the processed CSV, checking the service fields and duration values, and testing the Python preprocessing script on the JSON trace files. I also helped discuss which metrics were appropriate for each chart.','I contributed to testing the data loading and the overview and performance views. I reviewed the system description and checked that the reported numbers matched the processed data.'),
('Diya Sehgal','I worked on the dashboard design and visualization layout. My tasks included planning navigation, reviewing the overview and activity charts, and checking whether labels, colors, legends, and filters were understandable. I also compared the final pages with the Phase 2 wireframes.','I contributed to testing the time interval and HTTP method filters. I helped prepare screenshots of the completed views and review the descriptions in the group report.'),
('Rajveer Khurana','I worked on reviewing the service connections and trace explorer. My tasks included checking how outbound calls were represented and how parent span IDs were matched to related spans. I also helped review the waterfall chart and the explanations of span durations.','I contributed to testing the CSV import feature, reviewing the setup instructions, and preparing the demo outline and source package for submission.'),
]
for person,p1,p2 in contributions:
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12.5);c.drawString(42,y,person)
    y=para(c,p1,42,y-11,W-84,style_sm)-7
    y=para(c,p2,42,y,W-84,style_sm)-24
c.setFillColor(NAVY);c.setFont('Helvetica-Bold',12);c.drawString(42,y,'AI Use')
para(c,'We used AI assistance for report formatting and grammar, and for help developing and checking the Python preprocessing and JavaScript dashboard code.',42,y-11,W-84,style_sm)
c.showPage();c.save()
print('Report:',PDF,os.path.getsize(PDF),'Individual:',IND,os.path.getsize(IND))
