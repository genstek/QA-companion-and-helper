// Part 4 · AI review: one prompt, one rubric, every tool.
// Everything shown comes from ai-usage/models.json and the files it points to.
// A tool with status "pending" has no output: nothing is generated or simulated.
import { fetchJson, fetchText, renderMarkdown, escapeHtml } from './app.js';

let data = null;
let selectedId = null;
let root = null;

export async function initAiReview() {
  root = document.getElementById('ai-root');
  try {
    data = await fetchJson('ai-usage/models.json');
  } catch (error) {
    root.innerHTML = `<p class="file-error" data-testid="ai-error">${escapeHtml(error.message)}</p>`;
    return;
  }

  const max = data.rubric.length * 2;
  root.innerHTML = `
    <div class="card" data-testid="ai-intro">
      <h2>Part 4 · AI review</h2>
      <p><strong>Same task, same prompt, same rubric.</strong> ${escapeHtml(data.task)}. Every tool gets
        <code>${escapeHtml(data.prompt)}</code> unchanged, and its answer is scored on ${data.rubric.length}
        criteria (${escapeHtml(data.scale)}; maximum ${max}).</p>
      <p class="note">Tools marked <em>not run yet</em> have no output. Nothing is generated, paraphrased or simulated in their place.</p>
    </div>

    <div class="ai-toolbar">
      <label for="ai-select">AI tool</label>
      <select id="ai-select" data-testid="ai-select">
        ${data.models.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}${isDone(m) ? '' : ' (not run yet)'}</option>`).join('')}
      </select>
      <span class="badge" data-testid="ai-status"></span>
    </div>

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
    </div>`;

  root.querySelector('[data-testid="ai-select"]').addEventListener('change', (event) => {
    select(event.target.value);
    history.replaceState(null, '', `#ai-review?model=${encodeURIComponent(selectedId)}`);
  });
  root.querySelector('[data-testid="ai-prompt-copy"]').addEventListener('click', async (event) => {
    const text = root.querySelector('[data-testid="ai-prompt"]').textContent;
    try {
      await navigator.clipboard.writeText(text);
      event.target.textContent = 'Copied';
    } catch {
      event.target.textContent = 'Copy failed: select the text manually';
    }
  });

  loadPrompt();
  select(data.models[0].id);
}

/** Called by the router on every visit, e.g. #ai-review?model=grok */
export function selectFromParams(params) {
  if (!data) return;
  const wanted = params.get('model');
  if (wanted && wanted !== selectedId && data.models.some((m) => m.id === wanted)) select(wanted);
}

function isDone(model) {
  return model.status === 'done';
}

function total(model) {
  return data.rubric.reduce((sum, c) => sum + (Number(model.scores?.[c.id]) || 0), 0);
}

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
    .map((m) => `<td data-model="${escapeHtml(m.id)}" data-testid="compare-total-${escapeHtml(m.id)}">${isDone(m) ? `${total(m)}/${max}` : '—'}</td>`)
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
  const status = root.querySelector('[data-testid="ai-status"]');
  status.textContent = done ? 'reviewed' : 'not run yet';
  status.className = `badge ${done ? 'badge-ok' : 'badge-pending'}`;

  for (const cell of root.querySelectorAll('.compare [data-model]')) {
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
  showFile(raw, model.raw, model.id, (text) => text, `raw-${model.id}-`);
  showFile(review, model.review, model.id, (text) => text.replace(/^\s*# .*(\r?\n|$)/, ''), `rev-${model.id}-`);
}

async function showFile(target, path, modelId, transform, idPrefix) {
  try {
    const text = await fetchText(path);
    if (selectedId !== modelId) return; // the user switched tools meanwhile
    renderMarkdown(target, transform(text), idPrefix);
  } catch (error) {
    if (selectedId !== modelId) return;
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
  return `<ul class="scorecard">${items}</ul>
    <p class="ai-total">Total <strong data-testid="ai-total-value">${total(model)} / ${data.rubric.length * 2}</strong></p>`;
}

function pendingHtml(model) {
  const name = escapeHtml(model.name);
  return `<div class="pending" data-testid="ai-pending">
    <p><strong>Not run yet.</strong> There is no output from ${name}, so there is nothing to score. Nothing is shown in its place.</p>
    <p>To add it:</p>
    <ol>
      <li>Run <code>${escapeHtml(data.prompt)}</code> unchanged in ${name}, in a new conversation.</li>
      <li>Save the full answer, unedited, as <code>${escapeHtml(model.raw)}</code>.</li>
      <li>Write the review (verdict, changes table, Reflection) in <code>${escapeHtml(model.review)}</code>.</li>
      <li>Add the scores and notes to <code>ai-usage/models.json</code> and set <code>"status": "done"</code>.</li>
    </ol>
  </div>`;
}
