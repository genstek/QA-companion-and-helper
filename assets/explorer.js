// Part 2 · Test-case explorer: filter cards and a risk × test-case matrix.
// Data: data/traceability.json (metadata; full steps live in docs/ANSWERS.md).
import { fetchJson, escapeHtml } from './app.js';

let data = null;
let root = null;

export async function initExplorer() {
  root = document.getElementById('tests-root');
  try {
    data = await fetchJson('data/traceability.json');
  } catch (error) {
    root.innerHTML = `<p class="file-error">${escapeHtml(error.message)}</p>`;
    return;
  }

  const p1 = data.testCases.filter((t) => t.priority === 'P1').length;
  root.innerHTML = `
    <div class="card intro-card">
      <h2>Test-case explorer</h2>
      <p>${data.testCases.length} test cases (${p1} P1) traced to ${data.risks.length} risks and ${data.questions.length}
        clarifying questions. Open a card to read its steps and expected results in the full answers.</p>
    </div>

    <div class="filters" data-testid="tc-filters">
      <label>Priority
        <select data-testid="tc-filter-priority">
          <option value="">All</option><option value="P1">P1</option><option value="P2">P2</option>
        </select>
      </label>
      <label>Area
        <select data-testid="tc-filter-area">
          <option value="">All</option>
          ${data.areas.map((a) => `<option>${escapeHtml(a)}</option>`).join('')}
        </select>
      </label>
      <label>Risk
        <select data-testid="tc-filter-risk">
          <option value="">All</option>
          ${data.risks.map((r) => `<option value="${r.id}">${r.id} · ${escapeHtml(r.title)}</option>`).join('')}
        </select>
      </label>
      <label>Automation
        <select data-testid="tc-filter-automation">
          <option value="">All</option><option value="automate">Automate</option><option value="manual">Manual</option>
        </select>
      </label>
      <label class="grow">Search
        <input type="text" data-testid="tc-search" placeholder="e.g. GIF, permission, 50 MB">
      </label>
    </div>
    <p class="note" data-testid="tc-count"></p>
    <div class="grid tc-grid" data-testid="tc-list"></div>

    <h2 class="section-title">Traceability: risks × test cases</h2>
    <p class="note">● = the test case covers the risk. A risk with no test case is flagged as a gap, with the reason if it is intentional.</p>
    <div class="card table-wrap"><table class="matrix" data-testid="trace-matrix">${matrixHtml()}</table></div>`;

  for (const el of root.querySelectorAll('.filters select, .filters input')) {
    el.addEventListener('input', renderCards);
  }
  renderCards();
}

function value(testId) {
  return root.querySelector(`[data-testid="${testId}"]`).value;
}

function renderCards() {
  const priority = value('tc-filter-priority');
  const area = value('tc-filter-area');
  const risk = value('tc-filter-risk');
  const automation = value('tc-filter-automation');
  const query = value('tc-search').trim().toLowerCase();

  const shown = data.testCases.filter((t) =>
    (!priority || t.priority === priority) &&
    (!area || t.area === area) &&
    (!risk || t.risks.includes(risk)) &&
    (!automation || t.automation.decision === automation) &&
    (!query || `${t.id} ${t.title} ${t.area} ${t.automation.level}`.toLowerCase().includes(query)));

  root.querySelector('[data-testid="tc-count"]').textContent =
    `Showing ${shown.length} of ${data.testCases.length} test cases.`;
  root.querySelector('[data-testid="tc-list"]').innerHTML = shown.length
    ? shown.map(cardHtml).join('')
    : '<p class="muted" data-testid="tc-none">No test case matches these filters.</p>';
}

function cardHtml(t) {
  const risks = t.risks.map((id) => {
    const r = data.risks.find((x) => x.id === id);
    return `<span class="chip" title="${escapeHtml(r?.title ?? '')}">${id}</span>`;
  }).join('');
  return `<article class="card tc-card" data-testid="tc-card-${t.id}" data-priority="${t.priority}">
    <div class="tc-head"><strong>${t.id}</strong><span class="badge ${t.priority === 'P1' ? 'badge-p1' : 'badge-p2'}">${t.priority}</span></div>
    <h3>${escapeHtml(t.title)}</h3>
    <p class="meta">${escapeHtml(t.area)}</p>
    <div class="chips">${risks}</div>
    <p class="meta"><span class="auto auto-${t.automation.decision}">${t.automation.decision === 'automate' ? 'Automate' : 'Manual'}</span> · ${escapeHtml(t.automation.level)}</p>
    <a href="#answers?tc=${t.id}" data-testid="tc-open-${t.id}">Steps and expected results →</a>
  </article>`;
}

function matrixHtml() {
  const head = `<thead><tr><th>Risk</th>${data.testCases
    .map((t) => `<th class="rot" title="${escapeHtml(t.title)}"><span>${t.id}</span></th>`).join('')}<th>Questions</th></tr></thead>`;
  const rows = data.risks.map((r) => {
    const covered = data.testCases.filter((t) => t.risks.includes(r.id));
    const gap = covered.length === 0;
    const cells = data.testCases
      .map((t) => `<td class="dot">${t.risks.includes(r.id) ? '●' : ''}</td>`).join('');
    const label = `<td class="risk-cell"><strong>${r.id}</strong> ${escapeHtml(r.title)}${gap
      ? `<br><span class="gap" data-testid="gap-${r.id}">No test case${r.gap_reason ? `: ${escapeHtml(r.gap_reason)}` : ''}</span>` : ''}</td>`;
    return `<tr data-testid="trace-row-${r.id}" data-covered="${covered.length}">${label}${cells}<td>${r.questions.join(', ') || '—'}</td></tr>`;
  }).join('');
  return head + `<tbody>${rows}</tbody>`;
}
