/* CSC 805 Phase 3: Train Ticket Trace Dashboard.
 * D3.js charts are based on observed spans, not synthetic request statistics.
 * The source CSV is bundled at data/processed_traces.csv and may be replaced
 * with another compatible CSV using Dataset & methods > Choose CSV file.
 * NAMES:- Chirayu Jain, Diya Sehgal, Rajveer Singh Khurana
 */
(function () {
  'use strict';

  var COLORS = {
    'ts-order-service': '#167c88',
    'ts-travel-service': '#7157c5',
    'ts-route-plan-service': '#b77721'
  };
  var FALLBACK_COLORS = ['#507c98', '#5eaa97', '#cb7e83', '#86a7bf'];
  var REQUIRED = [
    'service',
    'trace_id',
    'span_id',
    'parent_span_id',
    'span_name',
    'span_kind',
    'start_time_unix_nano',
    'end_time_unix_nano',
    'duration_ms',
    'http_method',
    'http_status_code',
    'destination_service',
    'endpoint_path',
    'component',
    'source_file'
  ];
  var VIEW_TEXT = {
    overview: ['Overview', 'A quick look at the observed Train Ticket tracing sample.'],
    performance: ['Service performance', 'Compare span latencies across microservices.'],
    activity: ['Request activity', 'Explore recorded span activity by time, service, and method.'],
    dependencies: ['Service connections', 'Explore outbound calls recorded in client spans.'],
    traces: ['Trace explorer', 'Inspect spans that belong to the same trace ID.'],
    dataset: ['Dataset & methods', 'Understand, validate, and connect your tracing data.']
  };
  var raw = [], filtered = [], loadedName = 'data/processed_traces.csv';
  var currentView = 'overview', selectedTrace = null, selectedNetwork = null;
  var tooltip = document.getElementById('tooltip');
  var traceGroups = {}, binSeconds = 10;
  var chartNumber = d3.format(',');

  function el(id) {
    return document.getElementById(id);
  }

  function text(id, value) {
    var node = el(id);
    if (node) node.textContent = value;
  }

  function fmt(v, digits) {
    return isFinite(v) ? Number(v).toFixed(digits == null ? 2 : digits) : '—';
  }

  function prettyService(s) {
    return (s || 'Unknown').replace(/^ts-/, '').replace(/-service$/, '').replace(/-/g, ' ');
  }

  function serviceColor(s) {
    if (COLORS[s]) return COLORS[s];
    var hash = 0;
    for (var i = 0; i < s.length; i++) hash += s.charCodeAt(i);
    return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function niceTime(ms, includeDate) {
    var d = new Date(ms);
    if (!isFinite(d.getTime())) return 'unknown';
    return (includeDate ? d.toISOString().replace('T', ' ').slice(0, 19) : d.toISOString().slice(11, 19)) + ' UTC';
  }

  function score(d) {
    var n = Number(d);
    return isFinite(n) ? n : 0;
  }

  function quantile(values, p) {
    return values.length ? d3.quantile(values, p) : 0;
  }

  function sortedServices(rows) {
    return d3.keys(d3.nest().key(function (d) {
      return d.service;
    }).map(rows)).sort();
  }

  function showTip(html) {
    tooltip.innerHTML = html;
    tooltip.style.display = 'block';
    moveTip();
  }

  function moveTip() {
    if (!d3.event) return;
    var ev = d3.event;
    var left = Math.min(window.innerWidth - tooltip.offsetWidth - 8, ev.clientX + 14);
    tooltip.style.left = Math.max(8, left) + 'px';
    tooltip.style.top = Math.max(8, Math.min(window.innerHeight - tooltip.offsetHeight - 8, ev.clientY + 14)) + 'px';
  }

  function hideTip() {
    tooltip.style.display = 'none';
  }

  function svgCanvas(id, W, H, m) {
    var svg = d3.select('#' + id);
    svg.selectAll('*').remove();
    var a = { svg: svg, W: W, H: H, m: m || { top: 20, right: 25, bottom: 42, left: 110 } };
    a.width = W - a.m.left - a.m.right;
    a.height = H - a.m.top - a.m.bottom;
    a.g = svg.append('g').attr('transform', 'translate(' + a.m.left + ',' + a.m.top + ')');
    return a;
  }

  function emptyChart(c, label) {
    c.svg.append('text')
      .attr('class', 'empty-chart')
      .attr('x', c.W / 2)
      .attr('y', c.H / 2)
      .attr('text-anchor', 'middle')
      .text(label || 'No data for current filters');
  }

  function axis(c, scale, type, opts) {
    opts = opts || {};
    var ax = d3.svg.axis().scale(scale).orient(type).ticks(opts.ticks || 5);
    if (opts.format) ax.tickFormat(opts.format);
    c.g.append('g')
      .attr('class', 'axis')
      .attr('transform', type === 'bottom' ? 'translate(0,' + c.height + ')' : null)
      .call(ax);
  }

  function gridLines(c, yScale, count) {
    var ticks = yScale.ticks(count || 5);
    c.g.selectAll('line.gridline')
      .data(ticks)
      .enter()
      .append('line')
      .attr('class', 'gridline')
      .attr('x1', 0)
      .attr('x2', c.width)
      .attr('y1', function (d) {
        return yScale(d);
      })
      .attr('y2', function (d) {
        return yScale(d);
      });
  }

  function niceQuantities(rows) {
    return d3.nest()
      .key(function (d) {
        return d.service;
      })
      .entries(rows)
      .map(function (d) {
        var arr = d.values.map(function (r) {
          return r.duration_ms;
        }).sort(d3.ascending);
        return {
          name: d.key,
          count: arr.length,
          average: d3.mean(arr),
          min: d3.min(arr),
          q1: quantile(arr, .25),
          median: quantile(arr, .5),
          q3: quantile(arr, .75),
          p95: quantile(arr, .95),
          max: d3.max(arr)
        };
      })
      .sort(function (a, b) {
        return b.count - a.count;
      });
  }

  function safeBin(rows, seconds) {
    if (!raw.length) return [];
    var spanMs = d3.max(raw, function (d) {
      return d.startMs;
    }) - d3.min(raw, function (d) {
      return d.startMs;
    });
    var width = Math.max(seconds * 1000, Math.ceil(spanMs / (240 * seconds * 1000)) * seconds * 1000),
      begin = Math.floor(d3.min(raw, function (d) {
        return d.startMs;
      }) / width) * width,
      end = Math.max(begin + width, Math.ceil(d3.max(raw, function (d) {
        return d.startMs;
      }) / width) * width);
    var groups = {};
    rows.forEach(function (d) {
      var k = Math.floor(d.startMs / width) * width;
      var key = k + ':' + d.service;
      groups[key] = (groups[key] || 0) + 1;
    });
    var services = sortedServices(rows);
    var bins = [];
    for (var t = begin; t <= end; t += width) {
      var b = { time: t, total: 0 };
      services.forEach(function (s) {
        b[s] = groups[t + ':' + s] || 0;
        b.total += b[s];
      });
      bins.push(b);
    }
    return { bins: bins, services: services, begin: begin, end: end, seconds: width / 1000 };
  }

  function pill(s) {
    var cls = s === 'ts-order-service' ? 'order' : s === 'ts-travel-service' ? 'travel' : s === 'ts-route-plan-service' ? 'route' : '';
    return '<span class="pill ' + cls + '">' + esc(prettyService(s)) + '</span>';
  }

  function legendHTML(services) {
    return services.map(function (s) {
      return '<span class="legend-item"><i style="background:' + serviceColor(s) + '"></i>' + esc(prettyService(s)) + '</span>';
    }).join('');
  }

  // Nanosecond timestamps cannot safely be converted straight into JS Number.
  // BigInt is used for differences; individual duration_ms values are preserved.

  function parseRows(rows, fileName) {
    if (!rows || !rows.length) throw new Error('The CSV is empty.');
    var columns = d3.keys(rows[0]);
    var missing = REQUIRED.filter(function (k) {
      return columns.indexOf(k) < 0;
    });
    if (missing.length) throw new Error('Missing required columns: ' + missing.join(', '));
    var good = [];
    var invalid = 0;
    rows.forEach(function (r) {
      try {
        if (!String(r.start_time_unix_nano || '').trim() || !String(r.end_time_unix_nano || '').trim() || !String(r.trace_id || '').trim() || !String(r.span_id || '').trim()) {
          invalid++;
          return;
        }
        var start = BigInt(String(r.start_time_unix_nano).trim()),
          end = BigInt(String(r.end_time_unix_nano).trim());
        if (end < start) {
          invalid++;
          return;
        }
        var duration = r.duration_ms === '' ? Number(end - start) / 1e6 : Number(r.duration_ms);
        if (!isFinite(duration) || duration < 0) {
          invalid++;
          return;
        }
        var status = String(r.http_status_code == null ? '' : r.http_status_code).trim() === '' ? null : Number(r.http_status_code);
        var cleaned = {
          service: String(r.service || 'Unknown'),
          trace_id: String(r.trace_id || ''),
          span_id: String(r.span_id || ''),
          parent_span_id: String(r.parent_span_id || ''),
          span_name: String(r.span_name || ''),
          span_kind: Number(r.span_kind),
          start_time_unix_nano: String(start),
          end_time_unix_nano: String(end),
          startNs: start,
          endNs: end,
          startMs: Number(start / 1000000n),
          duration_ms: duration,
          http_method: String(r.http_method || 'Unknown'),
          http_status_code: status !== null && isFinite(status) ? status : null,
          destination_service: String(r.destination_service || ''),
          endpoint_path: String(r.endpoint_path || ''),
          component: String(r.component || ''),
          source_file: String(r.source_file || '')
        };
        good.push(cleaned);
      } catch (e) {
        invalid++;
      }
    });
    if (!good.length) throw new Error('No valid tracing rows were found.');
    return { rows: good, invalid: invalid, fileName: fileName };
  }

  function onDataset(parsed) {
    raw = parsed.rows;
    loadedName = parsed.fileName;
    traceGroups = d3.nest().key(function (d) {
      return d.trace_id;
    }).map(raw);
    selectedTrace = null;
    selectedNetwork = null;
    buildFilterOptions();
    el('endpointFilter').value = '';
    text('fileBadge', chartNumber(raw.length) + ' spans loaded');
    text('dataPeriod', niceTime(d3.min(raw, function (d) {
      return d.startMs;
    }), true) + ' – ' + niceTime(d3.max(raw, function (d) {
      return d.startMs;
    }), false));
    text('loadStatus', 'Dataset loaded: ' + loadedName + ' · ' + chartNumber(raw.length) + ' valid spans' + (parsed.invalid ? ' · ' + parsed.invalid + ' rows skipped' : '') + '.');
    el('loadStatus').classList.remove('error');
    text('datasetSource', 'Source: ' + loadedName + '. File has been parsed locally in your browser.');
    updateTraceChoices();
    applyFilters();
  }

  function buildFilterOptions() {
    [['serviceFilter', 'service'], ['methodFilter', 'http_method']].forEach(function (pair) {
      var select = el(pair[0]);
      select.innerHTML = '<option value="">All ' + (pair[1] === 'service' ? 'services' : 'methods') + '</option>';
      var values = d3.set(raw.map(function (d) {
        return d[pair[1]];
      })).values().sort();
      values.forEach(function (v) {
        var op = document.createElement('option');
        op.value = v;
        op.textContent = pair[1] === 'service' ? prettyService(v) : v;
        select.appendChild(op);
      });
    });
  }

  function applyFilters() {
    var svc = el('serviceFilter').value,
      method = el('methodFilter').value,
      endpoint = el('endpointFilter').value.trim().toLowerCase();
    filtered = raw.filter(function (d) {
      return (!svc || svc === d.service) && (!method || method === d.http_method) && (!endpoint || d.endpoint_path.toLowerCase().indexOf(endpoint) >= 0 || d.destination_service.toLowerCase().indexOf(endpoint) >= 0);
    });
    text('filterCount', chartNumber(filtered.length) + ' of ' + chartNumber(raw.length) + ' spans');
    renderActiveView();
  }

  function setView(view) {
    if (!VIEW_TEXT[view]) return;
    currentView = view;
    hideTip();
    d3.selectAll('.nav-btn').classed('active', function () {
      return this.getAttribute('data-view') === view;
    }).attr('aria-current', function () {
      return this.getAttribute('data-view') === view ? 'page' : 'false';
    });
    el('globalFilters').hidden = el('filterHeading').hidden = view === 'traces' || view === 'dataset';
    el('exportButton').hidden = view === 'traces' || view === 'dataset';
    d3.selectAll('.view').classed('active', function () {
      return this.id === 'view-' + view;
    });
    text('viewTitle', VIEW_TEXT[view][0]);
    text('viewSubtitle', VIEW_TEXT[view][1]);
    try {
      window.location.hash = view;
    } catch (e) { }
    renderActiveView();
  }

  function renderActiveView() {
    if (!raw.length) return;
    if (currentView === 'overview') renderOverview();
    else if (currentView === 'performance') renderPerformance();
    else if (currentView === 'activity') renderActivity();
    else if (currentView === 'dependencies') renderDependencies();
    else if (currentView === 'traces') renderTrace();
    else if (currentView === 'dataset') renderDataset();
  }

  function horizontalBars(id, data, accessor, opts) {
    opts = opts || {};
    var c = svgCanvas(id, opts.W || 600, opts.H || 270, { top: 18, right: opts.right || 55, bottom: 42, left: opts.left || 135 });
    if (!data.length) {
      emptyChart(c);
      return;
    }
    var x = d3.scale.linear().domain([0, d3.max(data, function (d) {
      return accessor(d);
    }) || 1]).nice().range([0, c.width]);
    var y = d3.scale.ordinal().domain(data.map(function (d) {
      return d.name;
    })).rangeRoundBands([0, c.height], .29);
    // Keep quantitative bars anchored at zero.
    axis(c, x, 'bottom', { ticks: 5, format: opts.percent ? d3.format('.0%') : d3.format(',.3g') });
    c.g.selectAll('text.service-label')
      .data(data)
      .enter()
      .append('text')
      .attr('class', 'tick-label')
      .attr('x', -10)
      .attr('y', function (d) {
        return y(d.name) + y.rangeBand() / 2 + 3;
      })
      .attr('text-anchor', 'end')
      .text(function (d) {
        return prettyService(d.name);
      });
    c.g.selectAll('rect.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('x', 0)
      .attr('y', function (d) {
        return y(d.name);
      })
      .attr('height', y.rangeBand())
      .attr('width', function (d) {
        return Math.max(0, x(accessor(d)));
      })
      .attr('rx', 3)
      .style('fill', function (d) {
        return serviceColor(d.name);
      })
      .on('mousemove', function (d) {
        showTip('<strong>' + esc(prettyService(d.name)) + '</strong><br>' + esc(opts.label || 'Value') + ': ' + fmt(accessor(d), opts.digits || 2) + (opts.unit || ''));
      })
      .on('mouseout', hideTip);
    c.g.selectAll('text.bar-value')
      .data(data)
      .enter()
      .append('text')
      .attr('x', function (d) {
        return x(accessor(d)) + 7;
      })
      .attr('y', function (d) {
        return y(d.name) + y.rangeBand() / 2 + 4;
      })
      .attr('font-size', 11)
      .attr('fill', '#52687c')
      .text(function (d) {
        return opts.digits === 0 ? chartNumber(accessor(d)) : fmt(accessor(d), 1);
      });
  }

  function renderOverview() {
    text('kpiSpans', chartNumber(filtered.length));
    text('kpiTraces', chartNumber(d3.set(filtered.map(function (d) {
      return d.trace_id;
    })).values().length));
    text('kpiAvg', filtered.length ? fmt(d3.mean(filtered, function (d) {
      return d.duration_ms;
    }), 2) + ' ms' : '—');
    text('kpiErrors', chartNumber(filtered.filter(function (d) {
      return d.http_status_code !== null && (d.http_status_code < 200 || d.http_status_code >= 300);
    }).length));
    var serviceStats = niceQuantities(filtered), services = sortedServices(filtered);
    el('overviewLegend').innerHTML = legendHTML(services);
    horizontalBars('overviewLatency', serviceStats, function (d) {
      return d.average;
    }, { label: 'Average duration', unit: ' ms', H: 270 });
    el('overviewTable').innerHTML = serviceStats.map(function (s) {
      return '<tr><td>' + pill(s.name) + '</td><td>' + chartNumber(s.count) + '</td><td>' + fmt(s.median, 2) + ' ms</td><td>' + fmt(s.p95, 2) + ' ms</td></tr>';
    }).join('') || '<tr><td colspan="4">No matches</td></tr>';
    var c = svgCanvas('overviewActivity', 820, 300, { top: 20, right: 18, bottom: 48, left: 55 }),
      info = safeBin(filtered, 10);
    text('overviewInterval', 'Recorded spans grouped into ' + info.seconds + '-second windows (UTC)');
    if (!info.bins.length || !services.length) {
      emptyChart(c);
    }
    else {
      var x = d3.scale.linear().domain([info.begin, info.end]).range([0, c.width]),
        max = d3.max(info.bins, function (b) {
          return b.total;
        }) || 1,
        y = d3.scale.linear().domain([0, max]).nice().range([c.height, 0]);
      gridLines(c, y, 5);
      axis(c, y, 'left', { ticks: 5, format: d3.format('d') });
      axis(c, x, 'bottom', {        
ticks: 6, format: function (ms) {
          return niceTime(ms, false).replace(' UTC', '');
        }      
});
      info.services.forEach(function (s) {
        var line = d3.svg.line().x(function (d) {
          return x(d.time);
        }).y(function (d) {
          return y(d[s]);
        }).interpolate('linear');
        c.g.append('path')
          .datum(info.bins)
          .attr('fill', 'none')
          .attr('stroke', serviceColor(s))
          .attr('stroke-width', 2.8)
          .attr('d', line);
      });
      c.g.append('text').attr('class', 'axis-label').attr('x', 0).attr('y', -6).text('Spans / ' + info.seconds + ' sec');
    }
    var share = svgCanvas('overviewShare', 350, 235, { top: 10, right: 5, bottom: 12, left: 5 });
    el('shareLegend').innerHTML = '';
    if (!serviceStats.length) {
      emptyChart(share);
    } else {
      var pie = d3.layout.pie().sort(null).value(function (d) {
        return d.count;
      }),
        arc = d3.svg.arc().innerRadius(67).outerRadius(96),
        g = share.svg.append('g').attr('transform', 'translate(175,115)');
      g.selectAll('path')
        .data(pie(serviceStats))
        .enter()
        .append('path')
        .attr('d', arc)
        .style('fill', function (d) {
          return serviceColor(d.data.name);
        })
        .attr('stroke', '#fff')
        .attr('stroke-width', 3)
        .on('mousemove', function (d) {
          showTip(esc(prettyService(d.data.name)) + ': ' + chartNumber(d.data.count) + ' spans (' + fmt(100 * d.data.count / filtered.length, 1) + '%)');
        })
        .on('mouseout', hideTip);
      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 0)
        .attr('font-size', 24)
        .attr('font-weight', 800)
        .attr('fill', '#1d3449')
        .text(chartNumber(filtered.length));
      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 18)
        .attr('font-size', 11)
        .attr('fill', '#8293a2')
        .text('spans');
      el('shareLegend').innerHTML = serviceStats.map(function (d) {
        return '<div class="share-row"><button type="button" data-service="' + esc(d.name) + '" class="legend-item" title="Filter to this service"><i style="background:' + serviceColor(d.name) + '"></i>' + esc(prettyService(d.name)) + '</button><strong>' + fmt(100 * d.count / filtered.length, 1) + '% · ' + chartNumber(d.count) + '</strong></div>';
      }).join('');
      el('shareLegend').querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          el('serviceFilter').value = this.getAttribute('data-service');
          applyFilters();
        });
      });
    }
  }

  function renderPerformance() {
    var stats = niceQuantities(filtered),
      c = svgCanvas('perfPercentile', 650, 330, { top: 20, right: 36, bottom: 44, left: 145 });
    if (!stats.length) {
      emptyChart(c);
    } else {
      var x = d3.scale.linear().domain([0, d3.max(stats, function (d) {
        return d.p95;
      }) || 1]).nice().range([0, c.width]),
        y = d3.scale.ordinal().domain(stats.map(function (d) {
          return d.name;
        })).rangeRoundBands([0, c.height], .3);
      axis(c, x, 'bottom', { ticks: 5, format: d3.format(',.3g') });
      stats.forEach(function (s) {
        var by = y(s.name), band = y.rangeBand();
        c.g.append('text')
          .attr('class', 'tick-label')
          .attr('x', -12)
          .attr('y', by + band / 2 + 3)
          .attr('text-anchor', 'end')
          .text(prettyService(s.name));
        [{ label: 'Median', value: s.median, color: '#489ca4', off: 0 }, { label: 'P95', value: s.p95, color: '#e7a45b', off: .52 }].forEach(function (a) {
          c.g.append('rect')
            .attr('x', 0)
            .attr('y', by + band * a.off)
            .attr('height', band * .44)
            .attr('width', Math.max(0, x(a.value)))
            .attr('rx', 2)
            .style('fill', a.color)
            .on('mousemove', function () {
              showTip(esc(prettyService(s.name)) + '<br>' + a.label + ': ' + fmt(a.value, 3) + ' ms');
            })
            .on('mouseout', hideTip);
        });
      });
    }
    var box = svgCanvas('perfBox', 650, 330, { top: 22, right: 45, bottom: 50, left: 130 });
    if (!stats.length) {
      emptyChart(box);
    } else {
      // Shift by one to preserve near-zero values on a logarithmic chart.
      var max = d3.max(stats, function (d) {
        return d.max;
      }) || 1,
        xx = d3.scale.log().domain([1, Math.max(10, max + 1)]).range([0, box.width]),
        yy = d3.scale.ordinal().domain(stats.map(function (d) {
          return d.name;
        })).rangeRoundBands([0, box.height], .4);
      var bticks = [1, 2, 6, 11, 51, 101, 501, 1001].filter(function (v) {
        return v <= Math.max(10, max + 1);
      });
      box.g.append('g')
        .attr('class', 'axis')
        .attr('transform', 'translate(0,' + box.height + ')')
        .call(d3.svg.axis().scale(xx).orient('bottom').tickValues(bticks).tickFormat(function (v) {
          return String(v - 1);
        }));
      box.g.append('text')
        .attr('x', box.width / 2)
        .attr('y', box.height + 43)
        .attr('text-anchor', 'middle')
        .attr('class', 'axis-label')
        .text('Duration (ms, logarithmic +1 axis)');
      stats.forEach(function (s) {
        var mid = yy(s.name) + yy.rangeBand() / 2, col = serviceColor(s.name), bx = function (d) {
          return xx(d + 1);
        };
        box.g.append('line')
          .attr('x1', bx(s.min))
          .attr('x2', bx(s.max))
          .attr('y1', mid)
          .attr('y2', mid)
          .attr('stroke', col)
          .attr('stroke-width', 2);
        box.g.append('rect')
          .attr('x', bx(s.q1))
          .attr('y', mid - 14)
          .attr('width', Math.max(2, bx(s.q3) - bx(s.q1)))
          .attr('height', 28)
          .attr('fill', col)
          .attr('fill-opacity', .21)
          .attr('stroke', col)
          .attr('stroke-width', 1.6);
        box.g.append('line')
          .attr('x1', bx(s.median))
          .attr('x2', bx(s.median))
          .attr('y1', mid - 14)
          .attr('y2', mid + 14)
          .attr('stroke', col)
          .attr('stroke-width', 3);
        [s.min, s.max].forEach(function (v) {
          box.g.append('line')
            .attr('x1', bx(v))
            .attr('x2', bx(v))
            .attr('y1', mid - 7)
            .attr('y2', mid + 7)
            .attr('stroke', col)
            .attr('stroke-width', 2);
        });
        box.g.append('text')
          .attr('class', 'tick-label')
          .attr('x', -12)
          .attr('y', mid + 4)
          .attr('text-anchor', 'end')
          .text(prettyService(s.name));
        box.g.append('rect')
          .attr('x', 0)
          .attr('y', mid - 17)
          .attr('width', box.width)
          .attr('height', 34)
          .attr('fill', 'transparent')
          .on('mousemove', function () {
            showTip('<b>' + esc(prettyService(s.name)) + '</b><br>Min: ' + fmt(s.min, 2) + ' ms<br>Q1: ' + fmt(s.q1, 2) + ' ms<br>Median: ' + fmt(s.median, 2) + ' ms<br>Q3: ' + fmt(s.q3, 2) + ' ms<br>Max: ' + fmt(s.max, 2) + ' ms');
          })
          .on('mouseout', hideTip);
      });
    }
    var slow = filtered.slice().sort(function (a, b) {
      return b.duration_ms - a.duration_ms;
    }).slice(0, 10);
    el('slowTable').innerHTML = slow.map(function (r) {
      return '<tr><td>' + pill(r.service) + '</td><td title="' + esc(r.endpoint_path) + '">' + esc((r.span_name || r.endpoint_path || 'unknown').slice(0, 52)) + '</td><td>' + esc(r.http_method) + '</td><td><b>' + fmt(r.duration_ms, 2) + ' ms</b></td><td>' + niceTime(r.startMs, false) + '</td></tr>';
    }).join('') || '<tr><td colspan="5">No matching rows</td></tr>';
  }

  function renderActivity() {
    var info = safeBin(filtered, binSeconds), services = info.services || [];
    text('activityInterval', 'Each stack shows service contributions in ' + info.seconds + '-second windows (UTC)' + (info.seconds > binSeconds ? ' · widened to fit the recorded period' : '') + '.');
    el('activityLegend').innerHTML = legendHTML(services);
    var c = svgCanvas('activityStacked', 1100, 335, { top: 20, right: 30, bottom: 52, left: 55 });
    if (!services.length || !info.bins.length) {
      emptyChart(c);
    } else {
      var x = d3.scale.ordinal().domain(info.bins.map(function (b) {
        return b.time;
      })).rangeRoundBands([0, c.width], .12),
        y = d3.scale.linear().domain([0, d3.max(info.bins, function (b) {
          return b.total;
        }) || 1]).nice().range([c.height, 0]);
      gridLines(c, y, 5);
      axis(c, y, 'left', { ticks: 5, format: d3.format('d') });
      info.bins.forEach(function (b) {
        var offset = 0;
        services.forEach(function (s) {
          var val = b[s], base = offset;
          offset += val;
          if (!val) return;
          c.g.append('rect')
            .attr('x', x(b.time))
            .attr('y', y(offset))
            .attr('width', x.rangeBand())
            .attr('height', Math.max(0, y(base) - y(offset)))
            .attr('fill', serviceColor(s))
            .on('mousemove', function () {
              showTip('<b>' + esc(prettyService(s)) + '</b><br>' + niceTime(b.time, false) + '<br>' + val + ' spans');
            })
            .on('mouseout', hideTip);
        });
      });
      var skip = Math.max(1, Math.ceil(info.bins.length / 7));
      info.bins.forEach(function (b, i) {
        if (i % skip !== 0) return;
        c.g.append('text')
          .attr('class', 'tick-label')
          .attr('text-anchor', 'middle')
          .attr('x', x(b.time) + x.rangeBand() / 2)
          .attr('y', c.height + 17)
          .text(niceTime(b.time, false).slice(0, 8));
      });
    }
    var mc = svgCanvas('activityMethods', 650, 315, { top: 24, right: 25, bottom: 55, left: 60 });
    el('methodLegend').innerHTML = '';
    text('heatMax', '—');
    if (!services.length) {
      emptyChart(mc);
    } else {
      var methods = d3.set(filtered.map(function (d) {
        return d.http_method;
      })).values().sort(), by = {}, max = 0;
      filtered.forEach(function (r) {
        var key = r.service + ':' + r.http_method;
        by[key] = (by[key] || 0) + 1;
        max = Math.max(max, by[key]);
      });
      var x = d3.scale.ordinal().domain(services).rangeRoundBands([0, mc.width], .25),
        y = d3.scale.linear().domain([0, max || 1]).nice().range([mc.height, 0]),
        inner = d3.scale.ordinal().domain(methods).rangeRoundBands([0, x.rangeBand()], .13),
        methodColors = { 'GET': '#4699a1', 'POST': '#d49c63', 'PUT': '#8f79c7' };
      gridLines(mc, y, 5);
      axis(mc, y, 'left', { ticks: 5, format: d3.format('d') });
      services.forEach(function (s) {
        methods.forEach(function (m) {
          var val = by[s + ':' + m] || 0;
          mc.g.append('rect')
            .attr('x', x(s) + inner(m))
            .attr('y', y(val))
            .attr('width', inner.rangeBand())
            .attr('height', mc.height - y(val))
            .attr('fill', methodColors[m] || '#6c9ab0')
            .on('mousemove', function () {
              showTip(esc(prettyService(s)) + '<br>' + esc(m) + ': ' + val + ' spans');
            })
            .on('mouseout', hideTip);
        });
        mc.g.append('text')
          .attr('class', 'tick-label')
          .attr('x', x(s) + x.rangeBand() / 2)
          .attr('y', mc.height + 17)
          .attr('text-anchor', 'middle')
          .text(prettyService(s));
      });
      el('methodLegend').innerHTML = methods.map(function (m) {
        return '<span class="legend-item"><i style="background:' + (methodColors[m] || '#6c9ab0') + '"></i>' + esc(m) + '</span>';
      }).join('');
    }
    var hc = svgCanvas('activityHeatmap', 650, 315, { top: 28, right: 25, bottom: 52, left: 135 });
    if (!services.length || !info.bins.length) {
      emptyChart(hc);
    } else {
      var xh = d3.scale.ordinal().domain(info.bins.map(function (d) {
        return d.time;
      })).rangeRoundBands([0, hc.width], .06),
        yh = d3.scale.ordinal().domain(services).rangeRoundBands([0, hc.height], .48),
        maxCount = d3.max(info.bins, function (b) {
          return d3.max(services, function (s) {
            return b[s];
          });
        }) || 1,
        shade = d3.scale.linear().domain([0, maxCount]).range(['#edf5f6', '#0c8292']);
      text('heatMax', chartNumber(maxCount) + ' spans');
      info.bins.forEach(function (b) {
        services.forEach(function (s) {
          hc.g.append('rect')
            .attr('x', xh(b.time))
            .attr('y', yh(s))
            .attr('width', xh.rangeBand())
            .attr('height', yh.rangeBand())
            .attr('rx', 2)
            .attr('fill', shade(b[s]))
            .on('mousemove', function () {
              showTip(esc(prettyService(s)) + '<br>' + niceTime(b.time, false) + '<br>' + b[s] + ' spans');
            })
            .on('mouseout', hideTip);
        });
      });
      services.forEach(function (s) {
        hc.g.append('text')
          .attr('class', 'tick-label')
          .attr('x', -10)
          .attr('y', yh(s) + yh.rangeBand() / 2 + 4)
          .attr('text-anchor', 'end')
          .text(prettyService(s));
      });
      var step = Math.max(1, Math.ceil(info.bins.length / 5));
      info.bins.forEach(function (b, i) {
        if (i % step !== 0) return;
        hc.g.append('text')
          .attr('class', 'tick-label')
          .attr('x', xh(b.time))
          .attr('y', hc.height + 17)
          .text(niceTime(b.time, false).slice(0, 8));
      });
    }
  }

  function outboundEdges(rows) {
    var entries = d3.nest().key(function (d) {
      return d.service + '\u0000' + d.destination_service;
    }).entries(rows.filter(function (d) {
      return d.span_kind === 3 && d.destination_service;
    }));
    return entries.map(function (e) {
      var parts = e.key.split('\u0000');
      return {
        sourceName: parts[0],
        targetName: parts[1],
        count: e.values.length,
        mean: d3.mean(e.values, function (d) {
          return d.duration_ms;
        })
      };
    }).sort(function (a, b) {
      return b.count - a.count;
    });
  }

  function renderDependencies() {
    var edges = outboundEdges(filtered);
    el('edgeTable').innerHTML = edges.slice(0, 20).map(function (e) {
      return '<tr><td>' + pill(e.sourceName) + '</td><td>' + esc(prettyService(e.targetName)) + '</td><td>' + chartNumber(e.count) + '</td><td>' + fmt(e.mean, 2) + ' ms</td></tr>';
    }).join('') || '<tr><td colspan="4">No client spans under current filters</td></tr>';
    var c = svgCanvas('network', 900, 490, { top: 8, right: 10, bottom: 8, left: 10 }), svg = c.svg;
    if (!edges.length) {
      emptyChart(c, 'No outbound client spans in the selected sample');
      text('networkDetails', 'No service connections under the current filters.');
      return;
    }
    var names = d3.set(edges.reduce(function (arr, e) {
      arr.push(e.sourceName, e.targetName);
      return arr;
    }, [])).values();
    var sources = d3.set(edges.map(function (e) {
      return e.sourceName;
    })).values();
    var nodes = names.map(function (n) {
      return { name: n, isSource: sources.indexOf(n) >= 0, total: 0 };
    }), lookup = {};
    nodes.forEach(function (n, i) {
      lookup[n.name] = i;
    });
    var links = edges.map(function (e) {
      nodes[lookup[e.sourceName]].total += e.count;
      nodes[lookup[e.targetName]].total += e.count;
      return { source: lookup[e.sourceName], target: lookup[e.targetName], count: e.count, mean: e.mean };
    });
    var maxCount = d3.max(links, function (l) {
      return l.count;
    }) || 1;
    var force = d3.layout.force()
      .nodes(nodes)
      .links(links)
      .size([870, 455])
      .gravity(.18)
      .charge(-1150)
      .linkDistance(function (l) {
        return l.source.isSource && l.target.isSource ? 180 : 165;
      })
      .linkStrength(.4)
      .start();
    for (var i = 0; i < 260; i++)force.tick();
    force.stop();
    var defs = svg.append('defs');
    defs.append('marker')
      .attr('id', 'arrowhead')
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 10)
      .attr('refY', 5)
      .attr('markerUnits', 'userSpaceOnUse')
      .attr('markerWidth', 10)
      .attr('markerHeight', 10)
      .attr('orient', 'auto')
      .append('path')
      .attr('d', 'M 0 0 L 10 5 L 0 10 z')
      .attr('fill', '#738fa3');
    var g = svg.append('g').attr('transform', 'translate(18,16)');
    function radius(n) {
      return Math.max(7, Math.min(19, 7 + 1.25 * Math.sqrt(n.total)));
    }
    var lines = g.selectAll('path.link')
      .data(links)
      .enter()
      .append('path')
      .attr('fill', 'none')
      .attr('stroke', '#a5b6c1')
      .attr('stroke-opacity', .6)
      .attr('stroke-width', function (l) {
        return Math.min(9, 1.4 + 5 * Math.sqrt(l.count / maxCount));
      })
      .attr('marker-end', 'url(#arrowhead)')
      .on('mousemove', function (l) {
        showTip('<strong>' + esc(prettyService(l.source.name)) + ' → ' + esc(prettyService(l.target.name)) + '</strong><br>Client spans: ' + l.count + '<br>Average: ' + fmt(l.mean, 2) + ' ms');
      })
      .on('mouseout', hideTip);
    var dots = g.selectAll('circle.node')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('r', radius)
      .attr('fill', function (n) {
        return n.isSource ? serviceColor(n.name) : '#e2eaf1';
      })
      .attr('stroke', function (n) {
        return n.isSource ? '#fff' : '#7e98aa';
      })
      .attr('stroke-width', 2)
      .style('cursor', 'pointer')
      .on('click', function (n) {
        selectedNetwork = n.name;
        setNetworkDetails(n, edges);
        dots.attr('stroke-width', function (d) {
          return d.name === n.name ? 4 : 2;
        }).attr('stroke', function (d) {
          return d.name === n.name ? '#19374b' : d.isSource ? '#fff' : '#7e98aa';
        });
      })
      .on('mousemove', function (n) {
        showTip('<b>' + esc(prettyService(n.name)) + '</b><br>' + (n.isSource ? 'Selected source service' : 'Observed destination') + '<br>Connected client spans: ' + n.total);
      })
      .on('mouseout', hideTip)
      .call(force.drag);
    var labels = g.selectAll('text.node-label')
      .data(nodes)
      .enter()
      .append('text')
      .attr('text-anchor', 'middle')
      .attr('font-size', function (n) {
        return n.isSource ? 12 : 10;
      })
      .attr('font-weight', function (n) {
        return n.isSource ? 800 : 500;
      })
      .attr('fill', '#294256')
      .style('pointer-events', 'none')
      .text(function (n) {
        return prettyService(n.name);
      });
    function update() {
      dots.attr('cx', function (n) {
        return n.x = Math.max(65, Math.min(815, n.x));
      }).attr('cy', function (n) {
        return n.y = Math.max(28, Math.min(427, n.y));
      });
      lines.attr('d', function (l) {
        var a = l.source, b = l.target, dx = b.x - a.x, dy = b.y - a.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
        if (a === b) {
          var rr = radius(a);
          return 'M ' + (a.x + rr) + ' ' + a.y + ' C ' + (a.x + rr + 36) + ' ' + (a.y - 44) + ' ' + (a.x - rr - 36) + ' ' + (a.y - 44) + ' ' + (a.x - rr) + ' ' + a.y;
        }
        var sx = a.x + dx / dist * radius(a),
          sy = a.y + dy / dist * radius(a),
          tx = b.x - dx / dist * (radius(b) + 3),
          ty = b.y - dy / dist * (radius(b) + 3);
        var bend = links.some(function (o) {
          return o.source === b && o.target === a;
        }) ? 20 : 0;
        return 'M ' + sx + ' ' + sy + ' Q ' + ((sx + tx) / 2 - dy / dist * bend) + ' ' + ((sy + ty) / 2 + dx / dist * bend) + ' ' + tx + ' ' + ty;
      });
      labels.attr('x', function (n) {
        return n.x;
      }).attr('y', function (n) {
        return n.y + radius(n) + 14;
      });
    }
    force.on('tick', update);
    update();
    var focus = nodes.filter(function (n) {
      return n.name === selectedNetwork;
    })[0] || nodes.filter(function (n) {
      return n.isSource;
    })[0];
    if (focus) {
      selectedNetwork = focus.name;
      setNetworkDetails(focus, edges);
      dots.attr('stroke-width', function (d) {
        return d.name === focus.name ? 4 : 2;
      }).attr('stroke', function (d) {
        return d.name === focus.name ? '#19374b' : d.isSource ? '#fff' : '#7e98aa';
      });
    }
  }

  function setNetworkDetails(n, edges) {
    var outgoing = edges.filter(function (e) {
      return e.sourceName === n.name;
    }),
      incoming = edges.filter(function (e) {
        return e.targetName === n.name;
      }),
      totalOut = d3.sum(outgoing, function (e) {
        return e.count;
      });
    el('networkDetails').innerHTML = '<h3>' + esc(prettyService(n.name)) + '</h3><span class="detail-number">' + chartNumber(totalOut) + '</span><p>Recorded outbound client spans</p><div class="detail-row"><strong>Service role</strong><br>' + (n.isSource ? 'Source service in the selected dataset' : 'Observed destination only') + '</div><div class="detail-row"><strong>Outgoing connections</strong><br>' + outgoing.length + ' destinations</div><div class="detail-row"><strong>Incoming connections</strong><br>' + incoming.length + ' source services</div>' + (outgoing.length ? '<div class="detail-row"><strong>Top outbound destination</strong><br>' + esc(prettyService(outgoing[0].targetName)) + ' (' + outgoing[0].count + ' spans)</div>' : '');
  }

  function traceWithLinks(arr) {
    var index = {};
    arr.forEach(function (d) {
      index[d.span_id] = d;
    });
    return arr.filter(function (d) {
      return d.parent_span_id && index[d.parent_span_id] && index[d.parent_span_id].trace_id === d.trace_id;
    }).length;
  }

  function updateTraceChoices() {
    var traces = d3.keys(traceGroups)
      .map(function (k) {
        var spans = traceGroups[k];
        return { id: k, n: spans.length, links: traceWithLinks(spans) };
      })
      .filter(function (t) {
        return t.n > 1;
      })
      .sort(function (a, b) {
        return b.links - a.links || b.n - a.n || a.id.localeCompare(b.id);
      });
    var box = el('traceSelect');
    box.innerHTML = '';
    traces.forEach(function (t) {
      var op = document.createElement('option');
      op.value = t.id;
      op.textContent = t.id + ' · ' + t.n + ' spans' + (t.links ? ' · ' + t.links + ' linked' : '');
      box.appendChild(op);
    });
    if (!traces.length) {
      d3.keys(traceGroups).slice(0, 200).forEach(function (k) {
        var op = document.createElement('option');
        op.value = k;
        op.textContent = k + ' · 1 span';
        box.appendChild(op);
      });
    }
    selectedTrace = box.options.length ? box.options[0].value : null;
    box.value = selectedTrace || '';
  }

  function renderTrace() {
    // Intentional: explorer uses the unfiltered dataset to retain complete
    // available cross-service context for each trace ID.
    var spans = (traceGroups[selectedTrace] || []).slice().sort(function (a, b) {
      return a.startNs < b.startNs ? -1 : (a.startNs > b.startNs ? 1 : 0);
    });
    text('traceCount', chartNumber(spans.length));
    text('traceServices', d3.set(spans.map(function (s) {
      return s.service;
    })).values().length);
    var min = spans.length ? spans[0].startNs : 0n,
      max = spans.reduce(function (m, r) {
        return r.endNs > m ? r.endNs : m;
      }, min);
    var spanWindow = Number(max - min) / 1e6;
    text('traceWindow', spans.length ? fmt(spanWindow, 2) + ' ms' : '—');
    text('traceLinks', traceWithLinks(spans));
    text('traceCaution', spans.length ? 'This view uses all available spans for the selected trace ID, independent of global filters. ' + traceWithLinks(spans) + ' parent-child links are observable in this CSV; other parents may be outside the sample.' : 'No trace available. Try a different CSV or search.');
    var height = Math.max(260, 100 + spans.length * 44),
      svg = d3.select('#traceWaterfall').attr('viewBox', '0 0 1100 ' + height);
    svg.selectAll('*').remove();
    var c = {
      svg: svg,
      W: 1100,
      H: height,
      m: { top: 20, right: 40, bottom: 48, left: 200 },
      g: svg.append('g').attr('transform', 'translate(200,20)')
    };
    c.width = 860;
    c.height = height - 68;
    if (!spans.length) {
      emptyChart(c, 'No spans available for the selected trace');
      el('traceTable').innerHTML = '';
      return;
    }
    var x = d3.scale.linear().domain([0, Math.max(.01, spanWindow)]).range([0, c.width]),
      y = d3.scale.ordinal().domain(spans.map(function (s, i) {
        return i;
      })).rangeRoundBands([0, c.height], .25);
    axis(c, x, 'bottom', {      
ticks: 8, format: function (v) {
        return fmt(v, Math.abs(v) < 1 ? 2 : 0);
      }    
});
    c.g.append('text')
      .attr('x', c.width / 2)
      .attr('y', c.height + 41)
      .attr('class', 'axis-label')
      .attr('text-anchor', 'middle')
      .text('Milliseconds since earliest observed span');
    var idx = {};
    spans.forEach(function (s, i) {
      idx[s.span_id] = i;
    });
    // Only draw links where the parent is present in the same trace.
    spans.forEach(function (s, i) {
      var p = idx[s.parent_span_id];
      if (p === undefined || !s.parent_span_id) return;
      var ps = spans[p],
        px = x(Number(ps.startNs - min) / 1e6),
        cy = y(i) + y.rangeBand() / 2,
        py = y(p) + y.rangeBand() / 2,
        ex = x(Number(s.startNs - min) / 1e6);
      c.g.append('path')
        .attr('d', 'M ' + px + ' ' + py + ' L ' + (px - 8) + ' ' + py + ' L ' + (px - 8) + ' ' + cy + ' L ' + ex + ' ' + cy)
        .attr('fill', 'none')
        .attr('stroke', '#adc0ca')
        .attr('stroke-dasharray', '3 3')
        .attr('stroke-width', 1.2);
    });
    var bars = c.g.selectAll('rect.trace-bars')
      .data(spans)
      .enter()
      .append('rect')
      .attr('class', 'trace-bars')
      .attr('id', function (d, i) {
        return 'bar-' + i;
      })
      .attr('x', function (d) {
        return x(Number(d.startNs - min) / 1e6);
      })
      .attr('y', function (d, i) {
        return y(i);
      })
      .attr('height', y.rangeBand())
      .attr('width', function (d) {
        return Math.max(2.5, x(Number(d.endNs - d.startNs) / 1e6));
      })
      .attr('rx', 3)
      .attr('fill', function (d) {
        return serviceColor(d.service);
      })
      .on('mousemove', function (d) {
        showTip('<strong>' + esc(prettyService(d.service)) + '</strong><br>' + esc(d.span_name || d.http_method || 'operation') + '<br>Duration: ' + fmt(d.duration_ms, 3) + ' ms<br>Span: ' + esc(d.span_id) + '<br>Parent: ' + esc(d.parent_span_id || 'not recorded'));
      })
      .on('mouseout', hideTip)
      .on('click', function (d, i) {
        highlightSpan(i);
      });
    c.g.selectAll('text.tracelabel')
      .data(spans)
      .enter()
      .append('text')
      .attr('class', 'tick-label')
      .attr('x', -13)
      .attr('y', function (d, i) {
        return y(i) + y.rangeBand() / 2 + 4;
      })
      .attr('text-anchor', 'end')
      .text(function (d) {
        return prettyService(d.service);
      });
    el('traceTable').innerHTML = spans.map(function (r, i) {
      return '<tr tabindex="0" class="click-row" data-span-index="' + i + '"><td>' + pill(r.service) + '</td><td><code>' + esc(r.span_id) + '</code></td><td><code>' + esc(r.parent_span_id || '—') + '</code></td><td>' + esc((r.span_name || r.http_method || 'unknown').slice(0, 40)) + '</td><td>' + fmt(r.duration_ms, 3) + ' ms</td><td>' + esc(r.http_method) + ' ' + (r.http_status_code == null ? '—' : r.http_status_code) + '</td></tr>';
    }).join('');
    Array.prototype.forEach.call(el('traceTable').querySelectorAll('tr'), function (tr) {
      tr.addEventListener('click', function () {
        highlightSpan(Number(tr.getAttribute('data-span-index')));
      });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          highlightSpan(Number(tr.getAttribute('data-span-index')));
        }
      });
    });
  }

  function highlightSpan(i) {
    d3.selectAll('.trace-bars').classed('selected-bar', false);
    d3.select('#bar-' + i).classed('selected-bar', true);
    Array.prototype.forEach.call(el('traceTable').querySelectorAll('tr'), function (tr) {
      tr.style.background = Number(tr.getAttribute('data-span-index')) === i ? '#eaf5f8' : '';
    });
  }

  function renderDataset() {
    var validStatuses = raw.filter(function (r) {
      return r.http_status_code !== null;
    });
    var non2xx = validStatuses.filter(function (r) {
      return r.http_status_code < 200 || r.http_status_code >= 300;
    }).length;
    el('statusNote').innerHTML = '<strong>Status codes:</strong> ' + chartNumber(validStatuses.length) + ' spans have a recorded HTTP status; ' + chartNumber(non2xx) + ' are non-2xx. These are span observations, not a production request error rate.';
    var linkedCount = 0;
    d3.keys(traceGroups).forEach(function (k) {
      linkedCount += traceWithLinks(traceGroups[k]);
    });
    var items = [
      ['Records', chartNumber(raw.length)],
      ['Columns', String(REQUIRED.length)],
      ['Unique trace IDs', chartNumber(d3.set(raw.map(function (d) {
        return d.trace_id;
      })).values().length)],
      ['Source services', String(sortedServices(raw).length)],
      ['Matched parent links', chartNumber(linkedCount)],
      ['Recorded period', niceTime(d3.min(raw, function (d) {
        return d.startMs;
      }), true) + ' to ' + niceTime(d3.max(raw, function (d) {
        return d.startMs;
      }), true)],
      ['Known HTTP statuses', chartNumber(validStatuses.length)],
      ['Missing parent IDs', chartNumber(raw.filter(function (d) {
        return !d.parent_span_id;
      }).length)]
    ];
    el('datasetMetrics').innerHTML = items.map(function (pair) {
      return '<div><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>';
    }).join('');
    var descriptions = {
      'service': 'Source microservice name',
      'trace_id': 'Distributed trace identifier',
      'span_id': 'Span identifier',
      'parent_span_id': 'Parent span, if recorded',
      'span_name': 'Operation or handler name',
      'span_kind': '2 = server, 3 = client in this sample',
      'start_time_unix_nano': 'Span start timestamp, nanoseconds',
      'end_time_unix_nano': 'Span end timestamp, nanoseconds',
      'duration_ms': 'Operation duration in milliseconds',
      'http_method': 'HTTP method, e.g. GET, POST',
      'http_status_code': 'HTTP response status',
      'destination_service': 'Hostname from recorded HTTP URL',
      'endpoint_path': 'Recorded HTTP endpoint path',
      'component': 'Instrumentation component',
      'source_file': 'Original filename used by preprocessing'
    };
    el('schemaTable').innerHTML = REQUIRED.map(function (k) {
      return '<tr><td><code>' + esc(k) + '</code></td><td>' + esc(descriptions[k]) + '</td></tr>';
    }).join('');
  }

  function exportCSV() {
    if (!filtered.length) {
      alert('There are no matching rows to export.');
      return;
    }
    var output = filtered.map(function (r) {
      var obj = {};
      REQUIRED.forEach(function (k) {
        obj[k] = r[k] == null ? '' : r[k];
      });
      return obj;
    });
    var content = d3.csv.format(output);
    var file = new Blob([content], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url;
    a.download = 'filtered_traces.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setView(btn.getAttribute('data-view'));
    });
  });
  el('serviceFilter').addEventListener('change', applyFilters);
  el('methodFilter').addEventListener('change', applyFilters);
  el('endpointFilter').addEventListener('input', applyFilters);
  el('binSelect').addEventListener('change', function () {
    binSeconds = Number(this.value);
    renderActivity();
  });
  el('clearFilters').addEventListener('click', function () {
    el('serviceFilter').value = '';
    el('methodFilter').value = '';
    el('endpointFilter').value = '';
    applyFilters();
  });
  el('exportButton').addEventListener('click', exportCSV);
  el('resetNetwork').addEventListener('click', function () {
    selectedNetwork = null;
    renderDependencies();
  });
  el('traceSelect').addEventListener('change', function () {
    selectedTrace = this.value;
    renderTrace();
  });
  el('traceSearchBtn').addEventListener('click', function () {
    var sought = el('traceSearch').value.trim();
    if (!traceGroups[sought]) {
      alert('Trace ID was not found in the currently loaded CSV.');
      return;
    }
    selectedTrace = sought;
    var existing = Array.prototype.some.call(el('traceSelect').options, function (o) {
      return o.value === sought;
    });
    if (!existing) {
      var op = document.createElement('option');
      op.value = sought;
      op.textContent = sought + ' · ' + traceGroups[sought].length + ' span(s)';
      el('traceSelect').appendChild(op);
    }
    el('traceSelect').value = sought;
    renderTrace();
  });
  el('traceSearch').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') el('traceSearchBtn').click();
  });
  el('csvFile').addEventListener('change', function (ev) {
    var file = ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        onDataset(parseRows(d3.csv.parse(reader.result), file.name));
      } catch (err) {
        text('loadStatus', 'Could not load file: ' + err.message);
        el('loadStatus').classList.add('error');
      }
    };
    reader.onerror = function () {
      text('loadStatus', 'Unable to read the selected CSV file.');
      el('loadStatus').classList.add('error');
    };
    reader.readAsText(file);
  });

  try {
    d3.csv('data/processed_traces.csv', function (err, rows) {
      if (err) {
        text('loadStatus', 'Could not load data/processed_traces.csv. Run python3 -m http.server 8000 in this folder, then visit http://localhost:8000/. Or choose a CSV on the Dataset page.');
        el('loadStatus').classList.add('error');
        setView('dataset');
        return;
      }
      try {
        onDataset(parseRows(rows, 'data/processed_traces.csv'));
        var hash = window.location.hash.replace('#', '');
        if (VIEW_TEXT[hash]) setView(hash);
      } catch (e) {
        text('loadStatus', 'CSV validation error: ' + e.message);
        el('loadStatus').classList.add('error');
        setView('dataset');
      }
    });
  } catch (e) {
    text('loadStatus', 'Unable to start the dashboard: ' + e.message);
    el('loadStatus').classList.add('error');
  }
})();