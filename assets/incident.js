// Part 3 · Incident lab: simulator, log triage, cross-database reconcile, Go/No-Go builder.
import { fetchJson, fetchText, escapeHtml, copyText } from './app.js';
import { simulate, withDefaults, sampleLogLines } from './incident-sim.js';

let root = null;
let config = null;
let gng = null;

const PARAMS = [
  { key: 'replicas', label: 'Item Service replicas', min: 1, max: 4, step: 1 },
  { key: 'faultyPods', label: 'Faulty pods', min: 0, max: 4, step: 1 },
  { key: 'mtbfHours', label: 'Hours between crashes (faulty pod)', min: 0.5, max: 24, step: 0.5 },
  { key: 'failWhileReadyPct', label: '% of requests a faulty pod fails while Ready', min: 0, max: 100, step: 5 },
  { key: 'endpointLagSeconds', label: 'Seconds the Service still routes to a crashed pod', min: 0, max: 30, step: 1 },
  { key: 'uploadsPerMinute', label: 'Uploads per minute', min: 0.5, max: 20, step: 0.5 },
];

export async function initIncident() {
  root = document.getElementById('incident-root');
  try {
    [config, gng] = await Promise.all([fetchJson('data/incident.json'), fetchJson('data/go-no-go.json')]);
  } catch (error) {
    root.innerHTML = `<p class="file-error">${escapeHtml(error.message)}</p>`;
    return;
  }

  root.innerHTML = `
    <div class="card intro-card">
      <h2>Incident lab</h2>
      <p>The production bug from Part 3: uploads finish without an error, but about ${config.observed.failureRatePct}% never create an item.
        Simulate it, triage the logs, reconcile the two databases and prepare the Go/No-Go message.</p>
      <p class="note">${escapeHtml(config.source)}</p>
    </div>

    <h2 class="section-title">1 · Simulate the failure</h2>
    <div class="sim-layout">
      <div class="card sim-controls" data-testid="sim-controls">
        <div class="preset-row">${config.presets.map((pr) =>
          `<button type="button" class="button" data-preset="${pr.id}" data-testid="sim-preset-${pr.id}" title="${escapeHtml(pr.note)}">${escapeHtml(pr.name)}</button>`).join('')}
        </div>
        <p class="note" data-testid="sim-preset-note"></p>
        ${PARAMS.map((x) => `<label class="range"><span>${x.label}: <output data-out="${x.key}"></output></span>
          <input type="range" min="${x.min}" max="${x.max}" step="${x.step}" data-param="${x.key}" data-testid="sim-${x.key}"></label>`).join('')}
        <label><input type="checkbox" data-param="retry" data-testid="sim-retry"> Document Processing retries once on another pod (idempotent)</label>
      </div>
      <div class="card">
        <div class="kpis">
          <div class="kpi"><span class="kpi-label">Uploads lost</span><span class="kpi-value" data-testid="sim-failure-rate"></span><span class="kpi-sub" data-testid="sim-lost"></span></div>
          <div class="kpi"><span class="kpi-label">Restarts</span><span class="kpi-value" data-testid="sim-restarts"></span><span class="kpi-sub">reported: ${config.observed.restarts} in ${config.observed.days} days</span></div>
          <div class="kpi"><span class="kpi-label">Reported</span><span class="kpi-value">~${config.observed.failureRatePct}%</span><span class="kpi-sub">of uploads</span></div>
        </div>
        <figure class="chart">
          <svg data-testid="sim-chart" viewBox="0 0 720 170" role="img" aria-label="Share of lost uploads per hour"></svg>
          <figcaption class="note">Bars: share of uploads lost per hour. Red ticks: crashes of each faulty pod.</figcaption>
        </figure>
        <div class="table-wrap"><table data-testid="sim-pods"><thead><tr><th>Pod</th><th>Ready</th><th>Status</th><th>Restarts</th><th>Age</th></tr></thead><tbody></tbody></table></div>
        <details class="inline-details"><summary>Log lines for the first lost uploads</summary><pre data-testid="sim-log"></pre></details>
      </div>
    </div>

    <h2 class="section-title">2 · Triage the log</h2>
    <div class="two-col">
      <div class="card">
        <label for="triage-input">Document Processing log</label>
        <textarea id="triage-input" data-testid="triage-input" spellcheck="false"></textarea>
        <p class="note">Same rules as <code>tools/log_triage.py</code>. Lines without a request id are attributed to the last id seen.</p>
      </div>
      <div class="card">
        <div class="table-wrap"><table data-testid="triage-table"><thead><tr><th>Request</th><th>Last stage</th><th>Outcome</th><th>Images</th><th>Notes</th></tr></thead><tbody></tbody></table></div>
        <p class="note" data-testid="triage-summary"></p>
      </div>
    </div>

    <h2 class="section-title">3 · Reconcile PostgreSQL and MySQL</h2>
    <div class="two-col">
      <div class="card">
        <label for="pg-input">PostgreSQL results (request_id,status,finished_at)</label>
        <textarea id="pg-input" data-testid="reconcile-pg" spellcheck="false"></textarea>
        <label for="my-input">MySQL items (item_id,source_request_id,created_at)</label>
        <textarea id="my-input" data-testid="reconcile-mysql" spellcheck="false"></textarea>
        <p class="note">Same rules as <code>tools/reconcile.py</code>. The sample exports are synthetic.</p>
      </div>
      <div class="card" data-testid="reconcile-result"></div>
    </div>

    <h2 class="section-title">4 · Go/No-Go message</h2>
    <div class="two-col">
      <div class="card" data-testid="gng-form">
        ${gng.conditions.map((c) => `<label class="check"><input type="checkbox" data-cond="${c.id}" data-testid="gng-${c.id}"> ${escapeHtml(c.text)}${c.required ? ' <span class="req">required for Go</span>' : ''}</label>`).join('')}
        <div class="fields">${gng.fields.map((f) => `<label>${escapeHtml(f.label)}<input type="text" data-field="${f.id}" data-testid="gng-field-${f.id}" placeholder="${escapeHtml(f.placeholder)}"></label>`).join('')}</div>
      </div>
      <div class="card">
        <p>Recommendation: <span class="badge" data-testid="gng-verdict"></span></p>
        <pre class="prompt-text" data-testid="gng-message"></pre>
        <button type="button" class="button" data-testid="gng-copy">Copy message</button>
      </div>
    </div>`;

  // Simulator
  setParams(config.defaults);
  root.querySelector('[data-testid="sim-preset-note"]').textContent = config.presets[0].note;
  for (const button of root.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => {
      const preset = config.presets.find((x) => x.id === button.dataset.preset);
      setParams({ ...config.defaults, ...preset.params });
      root.querySelector('[data-testid="sim-preset-note"]').textContent = preset.note;
      markPreset(preset.id);
      runSimulation();
    });
  }
  for (const input of root.querySelectorAll('[data-param]')) {
    input.addEventListener('input', () => { markPreset(null); runSimulation(); });
  }
  markPreset(config.presets[0].id);
  runSimulation();

  // Triage and reconcile (prefilled with the samples)
  const triage = root.querySelector('[data-testid="triage-input"]');
  const pg = root.querySelector('[data-testid="reconcile-pg"]');
  const my = root.querySelector('[data-testid="reconcile-mysql"]');
  triage.addEventListener('input', runTriage);
  pg.addEventListener('input', runReconcile);
  my.addEventListener('input', runReconcile);
  try {
    [triage.value, pg.value, my.value] = await Promise.all([
      fetchText(config.sampleLog), fetchText(config.sampleCsv.pg), fetchText(config.sampleCsv.mysql),
    ]);
  } catch (error) {
    triage.value = '';
    root.querySelector('[data-testid="triage-summary"]').textContent = error.message;
  }
  runTriage();
  runReconcile();

  // Go/No-Go
  for (const el of root.querySelectorAll('[data-testid="gng-form"] input')) el.addEventListener('input', renderGoNoGo);
  root.querySelector('[data-testid="gng-copy"]').addEventListener('click', (e) =>
    copyText(e.target, root.querySelector('[data-testid="gng-message"]').textContent));
  renderGoNoGo();
}

// ---------------------------------------------------------------- simulator

function markPreset(id) {
  for (const button of root.querySelectorAll('[data-preset]')) {
    button.setAttribute('aria-pressed', String(button.dataset.preset === id));
  }
}

function setParams(values) {
  const p = withDefaults(values);
  for (const x of PARAMS) root.querySelector(`[data-param="${x.key}"]`).value = p[x.key];
  root.querySelector('[data-param="retry"]').checked = Boolean(p.retry);
}

function readParams() {
  const values = { ...config.defaults };
  for (const x of PARAMS) values[x.key] = Number(root.querySelector(`[data-param="${x.key}"]`).value);
  values.faultyPods = Math.min(values.faultyPods, values.replicas);
  values.retry = root.querySelector('[data-param="retry"]').checked;
  return values;
}

function runSimulation() {
  const params = readParams();
  for (const x of PARAMS) root.querySelector(`[data-out="${x.key}"]`).textContent = params[x.key];
  const r = simulate(params);

  root.querySelector('[data-testid="sim-failure-rate"]').textContent = `${r.failureRatePct.toFixed(1)}%`;
  root.querySelector('[data-testid="sim-lost"]').textContent = `${r.failed.toLocaleString('en-US')} of ${r.total.toLocaleString('en-US')}`;
  root.querySelector('[data-testid="sim-restarts"]').textContent = String(r.restarts);
  root.querySelector('[data-testid="sim-pods"] tbody').innerHTML = r.pods.map((pod) => `
    <tr data-faulty="${pod.faulty}"><td>${escapeHtml(pod.name)}</td><td>${pod.ready}</td>
    <td class="${pod.status === 'Running' ? '' : 'bad'}">${pod.status}</td><td>${pod.restarts}</td><td>${pod.age}</td></tr>`).join('');
  root.querySelector('[data-testid="sim-log"]').textContent = r.lostSamples.length
    ? r.lostSamples.map((s, i) => `# ${s.reason} (${s.pod})\n${sampleLogLines(s, i).join('\n')}`).join('\n\n')
    : 'No upload was lost in this run.';
  drawChart(r);
}

function drawChart(r) {
  const svg = root.querySelector('[data-testid="sim-chart"]');
  const W = 720; const top = 10; const H = 110;
  const n = r.hourly.length;
  const bw = W / n;
  const faultyPods = r.pods.filter((pod) => pod.faulty);
  const bars = r.hourly.map((h, i) => {
    const share = h.total ? h.failed / h.total : 0;
    const height = share * H;
    return `<rect class="bar" x="${(i * bw).toFixed(2)}" y="${(top + H - height).toFixed(2)}" width="${Math.max(1, bw - 1).toFixed(2)}" height="${height.toFixed(2)}"><title>Hour ${i + 1}: ${(share * 100).toFixed(0)}% lost</title></rect>`;
  }).join('');
  const lanes = faultyPods.map((pod, li) => {
    const y = top + H + 14 + li * 12;
    const ticks = pod.down.map(([c]) => `<line class="tick" x1="${(c / 3600 * bw).toFixed(2)}" x2="${(c / 3600 * bw).toFixed(2)}" y1="${y - 5}" y2="${y + 5}"/>`).join('');
    return `<line class="lane" x1="0" x2="${W}" y1="${y}" y2="${y}"/>${ticks}`;
  }).join('');
  svg.innerHTML = `
    <line class="axis" x1="0" x2="${W}" y1="${top + H}" y2="${top + H}"/>
    <line class="grid-line" x1="0" x2="${W}" y1="${top + H / 2}" y2="${top + H / 2}"/>
    <text class="axis-label" x="4" y="${top + H / 2 - 3}">50%</text>
    ${bars}${lanes}`;
}

// --------------------------------------------------------------- log triage

const LINE = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+([A-Z]+)\s+\[([\w.-]+)\]\s+(.*)$/;
const STAGES = ['received', 'extracted', 'ai_response', 'saved', 'event_sent', 'acknowledged'];

export function triageLog(text) {
  const requests = new Map();
  const lastId = new Map();
  let unparsed = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const m = raw.match(LINE);
    if (!m) { unparsed += 1; continue; }
    const [, , , service, msg] = m;
    const idMatch = msg.match(/\bid=([\w-]+)/);
    let id;
    let inferred = false;
    if (idMatch) { id = idMatch[1]; lastId.set(service, id); } else if (lastId.has(service)) { id = lastId.get(service); inferred = true; } else { unparsed += 1; continue; }
    if (!requests.has(id)) requests.set(id, { id, stage: null, outcome: 'IN_PROGRESS', images: null, mb: null, saved: null, inferred: 0 });
    const r = requests.get(id);
    if (inferred) r.inferred += 1;
    const reach = (s) => { if (r.stage === null || STAGES.indexOf(s) > STAGES.indexOf(r.stage)) r.stage = s; };
    let mm;
    if (msg.startsWith('Received upload request')) reach('received');
    else if ((mm = msg.match(/Extracted (\d+) images, total size ([\d.]+) MB/))) { r.images = Number(mm[1]); r.mb = Number(mm[2]); reach('extracted'); }
    else if (msg.includes('OpenAI response received')) reach('ai_response');
    else if ((mm = msg.match(/Writing result to PostgreSQL\W+status: (\w+)/))) { r.saved = mm[1]; reach('saved'); }
    else if (msg.startsWith('Sending completion event')) reach('event_sent');
    else if (/No acknowledgement received/.test(msg)) r.outcome = 'NO_ACK';
    else if (/acknowledg(ement|ed)\b/i.test(msg)) { r.outcome = 'ACK'; reach('acknowledged'); }
  }
  return { requests: [...requests.values()], unparsed };
}

function runTriage() {
  const { requests, unparsed } = triageLog(root.querySelector('[data-testid="triage-input"]').value);
  root.querySelector('[data-testid="triage-table"] tbody').innerHTML = requests.map((r) => {
    const notes = [];
    if (r.outcome === 'NO_ACK' && r.saved === 'ok') notes.push('saved in PostgreSQL, not acknowledged: check Item Service and MySQL');
    if (r.mb !== null && r.mb > 50) notes.push(`${r.mb} MB is above the 50 MB limit`);
    if (r.inferred) notes.push(`${r.inferred} line(s) without request id`);
    return `<tr data-testid="triage-row-${escapeHtml(r.id)}" data-outcome="${r.outcome}"><td>${escapeHtml(r.id)}</td><td>${r.stage ?? '—'}</td>
      <td class="${r.outcome === 'NO_ACK' ? 'bad' : ''}">${r.outcome}</td><td>${r.images ?? '—'}${r.mb !== null ? ` · ${r.mb} MB` : ''}</td><td>${escapeHtml(notes.join('; ') || '—')}</td></tr>`;
  }).join('');
  const lost = requests.filter((r) => r.outcome === 'NO_ACK').length;
  root.querySelector('[data-testid="triage-summary"]').textContent =
    `${requests.length} request(s), ${lost} without acknowledgement${unparsed ? `, ${unparsed} line(s) not parsed` : ''}.`;
}

// ---------------------------------------------------------------- reconcile

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    return Object.fromEntries(head.map((h, i) => [h, (cells[i] ?? '').trim()]));
  });
}

export function reconcile(pgText, myText) {
  const pg = parseCsv(pgText);
  const my = parseCsv(myText);
  const ok = new Set(pg.filter((r) => (r.status ?? '').toLowerCase() === 'ok').map((r) => r.request_id));
  const items = new Map();
  for (const r of my) if (r.source_request_id) items.set(r.source_request_id, (items.get(r.source_request_id) ?? 0) + 1);
  const orphans = [...ok].filter((id) => !items.has(id)).sort();
  const duplicates = [...items].filter(([, n]) => n > 1).map(([id]) => id).sort();
  return { processedOk: ok.size, itemsCreated: items.size, orphans, duplicates, rate: ok.size ? orphans.length / ok.size : 0 };
}

function runReconcile() {
  const r = reconcile(root.querySelector('[data-testid="reconcile-pg"]').value, root.querySelector('[data-testid="reconcile-mysql"]').value);
  root.querySelector('[data-testid="reconcile-result"]').innerHTML = `
    <div class="kpis">
      <div class="kpi"><span class="kpi-label">Processed ok (PostgreSQL)</span><span class="kpi-value">${r.processedOk}</span></div>
      <div class="kpi"><span class="kpi-label">Items (MySQL)</span><span class="kpi-value">${r.itemsCreated}</span></div>
      <div class="kpi"><span class="kpi-label">Lost between services</span><span class="kpi-value bad" data-testid="reconcile-rate">${(r.rate * 100).toFixed(0)}%</span></div>
    </div>
    <p><strong data-testid="reconcile-orphan-count">${r.orphans.length}</strong> upload(s) have a result but no item:</p>
    <ul data-testid="reconcile-orphans">${r.orphans.map((id) => `<li><code>${escapeHtml(id)}</code></li>`).join('') || '<li class="muted">none</li>'}</ul>
    ${r.duplicates.length ? `<p>Duplicate items: ${r.duplicates.map(escapeHtml).join(', ')}</p>` : ''}
    <p class="note">These request ids are the input for recovery: their results still exist in PostgreSQL.</p>`;
}

// ---------------------------------------------------------------- Go/No-Go

function renderGoNoGo() {
  const form = root.querySelector('[data-testid="gng-form"]');
  const checked = new Set([...form.querySelectorAll('[data-cond]:checked')].map((el) => el.dataset.cond));
  const field = (id) => {
    const f = gng.fields.find((x) => x.id === id);
    return form.querySelector(`[data-field="${id}"]`).value.trim() || `[${f.label.toLowerCase()}]`;
  };
  const required = gng.conditions.filter((c) => c.required);
  const optional = gng.conditions.filter((c) => !c.required);
  const go = required.every((c) => checked.has(c.id));
  const verdict = root.querySelector('[data-testid="gng-verdict"]');
  verdict.textContent = go ? 'GO' : 'NO-GO';
  verdict.className = `badge ${go ? 'badge-ok' : 'badge-bad'}`;

  const box = (c) => `  [${checked.has(c.id) ? 'x' : ' '}] ${c.text}`;
  root.querySelector('[data-testid="gng-message"]').textContent = [
    "Subject: Go/No-Go input for tomorrow's hotfix | Bug: item not created after upload (Production)",
    '',
    'Status: Confirmed in Production, partly explained, not fixed yet.',
    'What we know: Document Processing finishes OK and saves the result to PostgreSQL. The completion event to Item Service gets no acknowledgement within 30 s, so the item is never created in MySQL, while the UI shows success. One of the two item-service pods (pq3ws) is in CrashLoopBackOff, with 14 restarts in 3 days.',
    `Impact: About 30% of uploads according to users; ${field('lost')} lost uploads according to the PostgreSQL vs MySQL comparison. The AI results are still in PostgreSQL, so the affected items can likely be recovered.`,
    'Still unknown: why the pod crashes, and why the crashing pod still receives events.',
    '',
    go
      ? 'Recommendation: GO. All four conditions are met:'
      : 'Recommendation: NO-GO for this bug until all four conditions are met:',
    ...required.map(box),
    '',
    'Right now, without a release:',
    ...optional.map(box),
    '',
    `Next update: ${field('next')}, or earlier if the crash cause is found.`,
    'Gennady, QA',
  ].join('\n');
}
