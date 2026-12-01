// Automation tab: which tool for which kind of test, with pros, cons and the
// test cases each tool would automate. Data: data/automation-tools.json
// (placeholder twin under demo/ for ?demo=1).
import { fetchJson, escapeHtml, demoAware, emptyState } from './app.js';

const FIT = {
  recommended: { label: 'Recommended', cls: 'badge-ok' },
  alternative: { label: 'Alternative', cls: 'badge-pending' },
  'not-recommended': { label: 'Not for this stack', cls: 'badge-bad' },
};

let data = null;
let root = null;

export async function initToolsGuide() {
  root = document.getElementById('tools-root');
  const path = demoAware('data/automation-tools.json');
  try {
    data = await fetchJson(path);
  } catch (error) {
    root.innerHTML = `<p class="file-error">${escapeHtml(error.message)}</p>`;
    return;
  }
  if (!data.categories?.length) {
    root.innerHTML = emptyState('tools-empty', 'The tool comparison', 'data/automation-tools.json');
    return;
  }

  root.innerHTML = `
    ${data.intro ? `<p data-testid="tools-intro">${escapeHtml(data.intro)}</p>` : ''}
    <div class="card table-wrap"><table data-testid="tools-summary">
      <thead><tr><th>Kind of test</th><th>Recommended</th><th>Test cases</th></tr></thead>
      <tbody>${data.categories.map((c) => {
        const rec = c.tools.filter((t) => t.fit === 'recommended').map((t) => escapeHtml(t.name)).join(', ') || '—';
        const tcs = [...new Set(c.tools.flatMap((t) => t.testCases ?? []))];
        return `<tr><td>${escapeHtml(c.name)}</td><td>${rec}</td><td>${tcLinks(tcs)}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <div class="seg" role="tablist" data-testid="tools-categories">
      ${data.categories.map((c) => `<button type="button" role="tab" class="seg-btn" data-cat="${escapeHtml(c.id)}" data-testid="tools-cat-${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>`).join('')}
    </div>
    <div data-testid="tools-detail"></div>`;

  for (const button of root.querySelectorAll('[data-cat]')) {
    button.addEventListener('click', () => showCategory(button.dataset.cat));
  }
  showCategory(data.categories[0].id);
}

function tcLinks(ids) {
  return ids.length ? ids.map((id) => `<a class="chip" href="#answers?tc=${escapeHtml(id)}">${escapeHtml(id)}</a>`).join(' ') : '—';
}

function showCategory(id) {
  const c = data.categories.find((x) => x.id === id);
  for (const button of root.querySelectorAll('[data-cat]')) {
    button.setAttribute('aria-selected', String(button.dataset.cat === id));
  }
  root.querySelector('[data-testid="tools-detail"]').innerHTML = `
    ${c.need ? `<p class="note" data-testid="tools-need">${escapeHtml(c.need)}</p>` : ''}
    <div class="grid">${c.tools.map((t) => {
      const fit = FIT[t.fit] ?? { label: t.fit, cls: 'badge-pending' };
      return `<article class="card tool-card" data-testid="tool-${escapeHtml(c.id)}-${escapeHtml(t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">
        <div class="tc-head"><h3>${escapeHtml(t.name)}</h3><span class="badge ${fit.cls}">${escapeHtml(fit.label)}</span></div>
        ${t.note ? `<p>${escapeHtml(t.note)}</p>` : ''}
        <div class="pros-cons">
          <div><strong>Pros</strong><ul>${(t.pros ?? []).map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul></div>
          <div><strong>Cons</strong><ul>${(t.cons ?? []).map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul></div>
        </div>
        <p class="meta">Test cases: ${tcLinks(t.testCases ?? [])}</p>
      </article>`;
    }).join('')}</div>`;
}
