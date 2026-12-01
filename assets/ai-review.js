// Part 4 · AI review: one prompt, one rubric, every tool.
// Everything shown comes from ai-usage/models.json and the files it points to
// (placeholder twin under demo/ with ?demo=1). A tool with status "pending" has
// no output: nothing is generated or simulated in its place.
import { fetchJson, fetchText, renderMarkdown, escapeHtml, copyText, demoAware } from './app.js';

let data = null;
let selectedId = null;
let compareB = null;
let mode = 'single';
let root = null;

export async function initAiReview() {
  root = document.getElementById('ai-root');
  try {
    data = await fetchJson(demoAware('ai-usage/models.json'));
  } catch (error) {
    root.innerHTML = `<p class="file-error" data-testid="ai-error">${escapeHtml(error.message)}</p>`;
    return;
  }

  const max = data.rubric.length * 2;
  const options = (id) => data.models.map((m) =>
    `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}${isDone(m) ? '' : ' (not run yet)'}</option>`).join('');
  root.innerHTML = `
    <div class="card" data-testid="ai-intro">
      <h2>Part 4 · AI review</h2>
      <p><strong>Same task, same prompt, same rubric.</strong> ${escapeHtml(data.task)}. Every tool gets
        <code>${escapeHtml(data.prompt)}</code> unchanged, and its answer is scored on ${data.rubric.length}
        criteria (${escapeHtml(data.scale)}; maximum ${max}).</p>
      <p class="note">Tools marked <em>not run yet</em> have no output. Nothing is generated, paraphrased or simulated in their place.</p>
      ${data.scores_note ? `<p class="note" data-testid="ai-scores-note">${escapeHtml(data.scores_note)}</p>` : ''}
    </div>

    <div class="seg" role="tablist" aria-label="View" data-testid="ai-modes">
      <button type="button" class="seg-btn" role="tab" data-mode="single" data-testid="ai-mode-single">One tool</button>
      <button type="button" class="seg-btn" role="tab" data-mode="compare" data-testid="ai-mode-compare">Compare two</button>
      <button type="button" class="seg-btn" role="tab" data-mode="judge" data-testid="ai-mode-judge">LLM judge vs human</button>
    </div>

    <!-- one tool -->
    <div data-view="single" data-testid="ai-view-single">
      <div class="ai-toolbar">
        <label for="ai-select">AI tool</label>
        <select id="ai-select" data-testid="ai-select">${options()}</select>
        <span class="badge" data-testid="ai-status"></span>
      </div>
      <p class="note ai-meta" data-testid="ai-meta"></p>
      <div class="ai-columns">
        <section class="card" aria-labelledby="ai-scorecard-title">
          <h3 id="ai-scorecard-title">Scorecard</h3>
          <div data-testid="ai-scorecard"></div>
        </section>
        <section class="card" aria-labelledby="ai-compare-title">
          <h3 id="ai-compare-title">Comparison</h3>
          <div class="table-wrap">
            <table class="compare" data-testid="ai-compare">${compareTable()}</table>
          </div>
        </section>
      </div>
      <div class="ai-details">
        <details id="ai-prompt-details">
          <summary>Prompt (identical for every tool)</summary>
          <div>
            <pre class="prompt-text" data-testid="ai-prompt"><span class="loading">Loading…</span></pre>
            <button type="button" class="button" data-testid="ai-prompt-copy">Copy prompt</button>
          </div>
        </details>
        <details id="ai-raw-details">
          <summary>Raw response, unedited</summary>
          <div class="md" data-testid="ai-raw"></div>
        </details>
        <details id="ai-review-details" open>
          <summary>Review</summary>
          <div class="md" data-testid="ai-review-body"></div>
        </details>
      </div>
    </div>

    <!-- compare two -->
    <div data-view="compare" data-testid="ai-view-compare" hidden>
      <div class="ai-toolbar">
        <label>A <select data-testid="ai-compare-a">${options()}</select></label>
        <label>B <select data-testid="ai-compare-b">${options()}</select></label>
      </div>
      <div class="card table-wrap"><table class="compare" data-testid="ai-diff"></table></div>
      <div class="side-by-side">
        <section class="card"><h3 data-testid="ai-side-a-title"></h3><div class="md" data-testid="ai-side-a"></div></section>
        <section class="card"><h3 data-testid="ai-side-b-title"></h3><div class="md" data-testid="ai-side-b"></div></section>
      </div>
    </div>

    <!-- judge -->
    <div data-view="judge" data-testid="ai-view-judge" hidden></div>`;

  root.querySelector('[data-testid="ai-select"]').addEventListener('change', (event) => {
    select(event.target.value);
    syncUrl();
  });
  root.querySelector('[data-testid="ai-prompt-copy"]').addEventListener('click', (event) =>
    copyText(event.target, root.querySelector('[data-testid="ai-prompt"]').textContent));
  for (const button of root.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => { setMode(button.dataset.mode); syncUrl(); });
  }
  root.querySelector('[data-testid="ai-compare-a"]').addEventListener('change', (e) => { select(e.target.value); renderCompare(); syncUrl(); });
  root.querySelector('[data-testid="ai-compare-b"]').addEventListener('change', (e) => { compareB = e.target.value; renderCompare(); syncUrl(); });

  loadPrompt();
  compareB = (data.models[1] ?? data.models[0]).id;
  select(data.models[0].id);
  setMode('single');
}

/** Called by the router on every visit, e.g. #ai-review?model=grok&mode=compare&b=claude */
export function selectFromParams(params) {
  if (!data) return;
  const wanted = params.get('model');
  if (wanted && wanted !== selectedId && data.models.some((m) => m.id === wanted)) select(wanted);
  const b = params.get('b');
  if (b && data.models.some((m) => m.id === b)) compareB = b;
  // A link without ?mode= always means the single-tool view.
  const requested = params.get('mode') || 'single';
  const m = ['single', 'compare', 'judge'].includes(requested) ? requested : 'single';
  if (m !== mode) setMode(m);
  else if (mode === 'compare') renderCompare();
}

function syncUrl() {
  const parts = [`model=${encodeURIComponent(selectedId)}`];
  if (mode !== 'single') parts.push(`mode=${mode}`);
  if (mode === 'compare') parts.push(`b=${encodeURIComponent(compareB)}`);
  history.replaceState(null, '', `${location.pathname}${location.search}#ai-review?${parts.join('&')}`);
}

function setMode(next) {
  mode = next;
  for (const button of root.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-selected', String(button.dataset.mode === mode));
  }
  for (const view of root.querySelectorAll('[data-view]')) view.hidden = view.dataset.view !== mode;
  if (mode === 'compare') renderCompare();
  if (mode === 'judge') renderJudge();
}

function isDone(model) {
  return model.status === 'done';
}

function total(scores) {
  return data.rubric.reduce((sum, c) => sum + (Number(scores?.[c.id]) || 0), 0);
}

function metaLine(model) {
  const bits = [];
  if (model.model) bits.push(`Model: ${escapeHtml(model.model)}`);
  if (model.run_date) bits.push(`Run: ${escapeHtml(model.run_date)}`);
  if (model.attempt) bits.push(`Attempt: ${escapeHtml(model.attempt)}`);
  if (model.evidence) bits.push(`<a href="${escapeHtml(model.evidence)}" target="_blank" rel="noopener">Evidence (shared chat)</a>`);
  if (model.source) bits.push(`Source: ${escapeHtml(model.source)}`);
  const line = bits.join(' · ');
  return model.note ? `${line}${line ? '<br>' : ''}<span data-testid="ai-run-note">${escapeHtml(model.note)}</span>` : line;
}

// ---------------------------------------------------------------- single

function compareTable() {
  const max = data.rubric.length * 2;
  const head = `<thead><tr><th>Criterion</th>${data.models
    .map((m) => `<th data-model="${escapeHtml(m.id)}">${escapeHtml(m.name)}</th>`).join('')}</tr></thead>`;
  const rows = data.rubric.map((c) => `<tr><td title="${escapeHtml(c.hint)}">${escapeHtml(c.name)}</td>${data.models
    .map((m) => {
      const v = isDone(m) ? m.scores?.[c.id] : undefined;
      const text = v === undefined ? '—' : String(v);
      return `<td data-model="${escapeHtml(m.id)}" class="${v === undefined ? '' : `cell-${v}`}">${text}</td>`;
    }).join('')}</tr>`).join('');
  const totals = `<tr class="total"><td>Total</td>${data.models
    .map((m) => `<td data-model="${escapeHtml(m.id)}" data-testid="compare-total-${escapeHtml(m.id)}">${isDone(m) ? `${total(m.scores)}/${max}` : '—'}</td>`)
    .join('')}</tr>`;
  return `${head}<tbody>${rows}${totals}</tbody>`;
}

async function loadPrompt() {
  const target = root.querySelector('[data-testid="ai-prompt"]');
  try {
    target.textContent = await fetchText(data.prompt);
  } catch (error) {
    target.innerHTML = `<span class="file-error">${escapeHtml(error.message)}</span>`;
  }
}

function select(id) {
  const model = data.models.find((m) => m.id === id) || data.models[0];
  selectedId = model.id;
  const done = isDone(model);

  root.querySelector('[data-testid="ai-select"]').value = model.id;
  root.querySelector('[data-testid="ai-compare-a"]').value = model.id;
  const status = root.querySelector('[data-testid="ai-status"]');
  status.textContent = done ? 'reviewed' : 'not run yet';
  status.className = `badge ${done ? 'badge-ok' : 'badge-pending'}`;
  root.querySelector('[data-testid="ai-meta"]').innerHTML = metaLine(model);

  for (const cell of root.querySelectorAll('[data-testid="ai-compare"] [data-model]')) {
    cell.classList.toggle('is-selected', cell.dataset.model === model.id);
  }

  const scorecard = root.querySelector('[data-testid="ai-scorecard"]');
  scorecard.innerHTML = done ? scorecardHtml(model) : pendingHtml(model);

  const raw = root.querySelector('[data-testid="ai-raw"]');
  const review = root.querySelector('[data-testid="ai-review-body"]');
  if (!done) {
    raw.innerHTML = '<p class="muted">Not run yet.</p>';
    review.innerHTML = '<p class="muted">Not reviewed yet.</p>';
    return;
  }
  raw.innerHTML = '<p class="loading">Loading…</p>';
  review.innerHTML = '<p class="loading">Loading…</p>';
  showFile(raw, model.raw, () => selectedId === model.id, (text) => text, `raw-${model.id}-`);
  showFile(review, model.review, () => selectedId === model.id, stripTitle, `rev-${model.id}-`);
}

const stripTitle = (text) => text.replace(/^\s*# .*(\r?\n|$)/, '');

async function showFile(target, path, stillWanted, transform, idPrefix) {
  try {
    const text = await fetchText(path);
    if (!stillWanted()) return; // the user switched tools meanwhile
    renderMarkdown(target, transform(text), idPrefix);
  } catch (error) {
    if (!stillWanted()) return;
    target.innerHTML = `<p class="file-error">${escapeHtml(error.message)}</p>`;
  }
}

function scorecardHtml(model) {
  const items = data.rubric.map((c) => {
    const v = model.scores?.[c.id];
    const shown = v === undefined ? '–' : v;
    return `<li class="score" data-testid="score-${escapeHtml(c.id)}" data-score="${v ?? ''}">
      <div class="score-head">
        <span class="score-name" title="${escapeHtml(c.hint)}">${escapeHtml(c.name)}</span>
        <span class="score-value">${shown} / 2</span>
      </div>
      <div class="meter" aria-hidden="true"><span></span></div>
      <p class="score-note">${escapeHtml(model.notes?.[c.id] ?? '')}</p>
    </li>`;
  }).join('');
  const draft = model.scores_status === 'draft'
    ? '<p class="note draft-flag" data-testid="ai-scores-draft">Draft scores, to be confirmed by the author.</p>' : '';
  const reviewDraft = model.review_status === 'draft'
    ? '<p class="note draft-flag" data-testid="ai-review-draft">The review below is a draft, to be confirmed by the author.</p>' : '';
  return `${draft}${reviewDraft}<ul class="scorecard">${items}</ul>
    <p class="ai-total">Total <strong data-testid="ai-total-value">${total(model.scores)} / ${data.rubric.length * 2}</strong></p>`;
}

function pendingHtml(model) {
  const name = escapeHtml(model.name);
  return `<div class="pending" data-testid="ai-pending">
    <p><strong>Not run yet.</strong> There is no output from ${name}, so there is nothing to score. Nothing is shown in its place.</p>
    ${model.note ? `<p class="note" data-testid="ai-pending-note">${escapeHtml(model.note)}</p>` : ''}
    <p>To add it (see <code>ai-usage/RUN-PROTOCOL.md</code>):</p>
    <ol>
      <li>Run <code>${escapeHtml(data.prompt)}</code> unchanged in ${name}, in a new conversation.</li>
      <li>Save the full answer, unedited, as <code>${escapeHtml(model.raw)}</code>.</li>
      <li>Write the review (verdict, changes table, Reflection) in <code>${escapeHtml(model.review)}</code>.</li>
      <li>Add the scores and notes to <code>ai-usage/models.json</code> and set <code>"status": "done"</code>.</li>
    </ol>
  </div>`;
}

// --------------------------------------------------------------- compare

function renderCompare() {
  const a = data.models.find((m) => m.id === selectedId) ?? data.models[0];
  const b = data.models.find((m) => m.id === compareB) ?? data.models[0];
  root.querySelector('[data-testid="ai-compare-a"]').value = a.id;
  root.querySelector('[data-testid="ai-compare-b"]').value = b.id;
  const max = data.rubric.length * 2;
  const cell = (m, c) => (isDone(m) && m.scores?.[c.id] !== undefined ? m.scores[c.id] : null);
  const rows = data.rubric.map((c) => {
    const va = cell(a, c); const vb = cell(b, c);
    const delta = va !== null && vb !== null ? va - vb : null;
    return `<tr data-testid="diff-${escapeHtml(c.id)}"><td title="${escapeHtml(c.hint)}">${escapeHtml(c.name)}</td>
      <td class="${va === null ? '' : `cell-${va}`}">${va ?? '—'}</td><td class="${vb === null ? '' : `cell-${vb}`}">${vb ?? '—'}</td>
      <td class="delta">${delta === null ? '—' : delta > 0 ? `+${delta}` : delta}</td></tr>`;
  }).join('');
  const ta = isDone(a) ? `${total(a.scores)}/${max}` : '—';
  const tb = isDone(b) ? `${total(b.scores)}/${max}` : '—';
  root.querySelector('[data-testid="ai-diff"]').innerHTML = `
    <thead><tr><th>Criterion</th><th>A · ${escapeHtml(a.name)}</th><th>B · ${escapeHtml(b.name)}</th><th>A − B</th></tr></thead>
    <tbody>${rows}<tr class="total"><td>Total</td><td data-testid="diff-total-a">${ta}</td><td data-testid="diff-total-b">${tb}</td><td></td></tr></tbody>`;

  for (const [side, model] of [['a', a], ['b', b]]) {
    root.querySelector(`[data-testid="ai-side-${side}-title"]`).textContent = `${side.toUpperCase()} · ${model.name}`;
    const target = root.querySelector(`[data-testid="ai-side-${side}"]`);
    if (!isDone(model)) {
      target.innerHTML = '<p class="muted">Not run yet.</p>';
    } else {
      target.innerHTML = '<p class="loading">Loading…</p>';
      const wanted = () => mode === 'compare' && (side === 'a' ? selectedId : compareB) === model.id;
      showFile(target, model.raw, wanted, (t) => t, `side-${side}-${model.id}-`);
    }
  }
}

// ----------------------------------------------------------------- judge

export function agreement(human, judge, rubric) {
  const pairs = rubric.filter((c) => human?.[c.id] !== undefined && judge?.[c.id] !== undefined)
    .map((c) => [human[c.id], judge[c.id]]);
  if (!pairs.length) return null;
  const exact = pairs.filter(([h, j]) => h === j).length;
  const mad = pairs.reduce((s, [h, j]) => s + Math.abs(h - j), 0) / pairs.length;
  return { n: pairs.length, exactPct: Math.round((exact / pairs.length) * 100), meanAbsDiff: Math.round(mad * 100) / 100 };
}

function renderJudge() {
  const view = root.querySelector('[data-testid="ai-view-judge"]');
  const judged = data.models.filter((m) => isDone(m) && m.judge?.scores);
  if (!data.judge || !judged.length) {
    view.innerHTML = `<div class="empty" data-testid="judge-empty">
      <p><strong>No LLM-judge scores yet.</strong></p>
      <p class="note">Run <code>ai-usage/judge-prompt.md</code> in the judge model with the raw answers (tool names hidden),
        then add <code>"judge"</code> to <code>ai-usage/models.json</code> and a <code>"judge": {"scores", "notes"}</code> block to each reviewed tool.
        See <code>ai-usage/RUN-PROTOCOL.md</code>.</p></div>`;
    return;
  }
  const max = data.rubric.length * 2;
  const summary = judged.map((m) => {
    const a = agreement(m.scores, m.judge.scores, data.rubric);
    return `<tr data-testid="judge-row-${escapeHtml(m.id)}"><td>${escapeHtml(m.name)}</td><td>${total(m.scores)}/${max}</td>
      <td>${total(m.judge.scores)}/${max}</td><td data-testid="judge-agree-${escapeHtml(m.id)}">${a.exactPct}%</td><td>${a.meanAbsDiff}</td></tr>`;
  }).join('');
  const current = judged.find((m) => m.id === selectedId) ?? judged[0];
  const detailRows = data.rubric.map((c) => {
    const h = current.scores?.[c.id]; const j = current.judge.scores?.[c.id];
    const d = h !== undefined && j !== undefined ? Math.abs(h - j) : null;
    return `<tr class="${d === null ? '' : `disagree-${d}`}" data-testid="judge-crit-${escapeHtml(c.id)}" data-diff="${d ?? ''}">
      <td>${escapeHtml(c.name)}</td><td class="cell-${h}">${h ?? '—'}</td><td class="cell-${j}">${j ?? '—'}</td>
      <td class="score-note">${escapeHtml(current.judge.notes?.[c.id] ?? '')}</td></tr>`;
  }).join('');
  view.innerHTML = `
    <div class="card">
      <p><strong>Judge:</strong> ${escapeHtml(data.judge.name)}${data.judge.blind ? ' · blind (tool names hidden from the judge)' : ''}.
        The judge's scores are an AI opinion; the human scores decide. Rows where they differ by 1 or more are highlighted.</p>
      <div class="table-wrap"><table data-testid="judge-summary">
        <thead><tr><th>Tool</th><th>Human</th><th>Judge</th><th>Exact agreement</th><th>Mean |difference|</th></tr></thead>
        <tbody>${summary}</tbody></table></div>
    </div>
    <div class="ai-toolbar"><label>Details for <select data-testid="judge-select">${judged
      .map((m) => `<option value="${escapeHtml(m.id)}"${m.id === current.id ? ' selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}</select></label></div>
    <div class="card table-wrap"><table class="compare" data-testid="judge-detail">
      <thead><tr><th>Criterion</th><th>Human</th><th>Judge</th><th>Judge's note</th></tr></thead>
      <tbody>${detailRows}</tbody></table></div>`;
  view.querySelector('[data-testid="judge-select"]').addEventListener('change', (e) => {
    select(e.target.value);
    renderJudge();
    syncUrl();
  });
}
