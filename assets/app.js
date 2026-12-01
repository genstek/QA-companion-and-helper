// Companion page: hash routing, lazy loading, markdown rendering.
// Plain ES modules, no framework, no build step.
import { marked } from './vendor/marked.esm.js';

export const TABS = ['overview', 'answers', 'tests', 'lab', 'incident', 'automation', 'ai-review'];

// Demo mode (?demo=1) swaps in clearly labelled placeholder data for features
// whose real content does not exist yet. It never runs unless asked for.
export const DEMO = new URLSearchParams(location.search).has('demo');

/** Real data path, or its placeholder twin under demo/ when demo mode is on. */
export function demoAware(path) {
  return DEMO ? `demo/${path}` : path;
}

// ------------------------------------------------------------------ fetching

const textCache = new Map();

/** Fetch a text file once per page load. Rejects with a readable Error.
 *  The single-file build embeds files in window.__QA_EMBED__ instead. */
export function fetchText(path) {
  if (!textCache.has(path)) {
    const embedded = window.__QA_EMBED__;
    let request;
    if (embedded) {
      request = path in embedded
        ? Promise.resolve(embedded[path])
        : Promise.reject(new Error(`Could not load ${path} (not included in this file).`));
    } else {
      request = fetch(path, { cache: 'no-cache' }).then((res) => {
        if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status}).`);
        return res.text();
      });
    }
    // Do not cache failures: a later attempt may succeed.
    request.catch(() => textCache.delete(path));
    textCache.set(path, request);
  }
  return textCache.get(path);
}

export async function fetchJson(path) {
  return JSON.parse(await fetchText(path));
}

// ------------------------------------------------------------------ helpers

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Copy text and give feedback on the button. */
export async function copyText(button, text) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed: select the text manually';
  }
  setTimeout(() => { button.textContent = label; }, 2000);
}

/** Offer bytes or text as a file download. */
export function downloadBlob(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Empty state shown when a data file has no content yet. */
export function emptyState(testId, what, file) {
  return `<div class="empty" data-testid="${escapeHtml(testId)}">
    <p><strong>${escapeHtml(what)}</strong> has not been added yet.</p>
    <p class="note">Add it to <code>${escapeHtml(file)}</code> (see <code>data/README.md</code>), or open the page with
      <a href="?demo=1${escapeHtml(location.hash)}">?demo=1</a> to preview the layout with placeholder text.</p>
  </div>`;
}

// ------------------------------------------------------------------ markdown

/** Split an optional YAML front-matter block (simple `key: "value"` lines only). */
export function splitFrontMatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return { meta: {}, body: markdown };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+):\s*"?(.*?)"?\s*$/);
    if (kv) meta[kv[1]] = kv[2];
  }
  return { meta, body: markdown.slice(match[0].length) };
}

function slugify(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
}

/** Render markdown into an element and give headings stable ids. */
export function renderMarkdown(target, markdown, idPrefix = '') {
  target.innerHTML = marked.parse(markdown, { gfm: true });
  const used = new Set();
  for (const h of target.querySelectorAll('h1, h2, h3, h4')) {
    let id = idPrefix + slugify(h.textContent);
    while (used.has(id)) id += '-x';
    used.add(id);
    h.id = id;
  }
  for (const a of target.querySelectorAll('a[href^="http"]')) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
}

// ------------------------------------------------------------------- answers

async function loadAnswers() {
  const root = document.getElementById('answers-root');
  try {
    const { meta, body } = splitFrontMatter(await fetchText('docs/ANSWERS.md'));
    root.innerHTML = `
      <h2 class="doc-title">${escapeHtml(meta.title || 'Answers')}</h2>
      <p class="doc-sub">${escapeHtml([meta.subtitle, meta.author].filter(Boolean).join(' · '))}</p>
      <nav class="toc" data-testid="answers-toc" aria-label="Parts"></nav>
      <article class="md" data-testid="answers-body"></article>`;
    const article = root.querySelector('article');
    renderMarkdown(article, body, 'a-');

    const toc = root.querySelector('.toc');
    for (const h of article.querySelectorAll('h1')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = h.textContent.replace(/^(Part \d+)[.\s—].*$/, '$1');
      button.addEventListener('click', () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      toc.append(button);
    }
  } catch (error) {
    root.innerHTML = `<p class="file-error" data-testid="answers-error">${escapeHtml(error.message)}</p>`;
  }
}

/** #answers?tc=TC-04 scrolls to that test case's heading. */
function scrollAnswers(params) {
  const tc = params.get('tc');
  if (!tc) return;
  // A test case title is an h3 heading or the header row of its table, written
  // "TC-04 Title" or "TC-04. Title".
  const heading = [...document.querySelectorAll('[data-testid="answers-body"] h3, [data-testid="answers-body"] th')]
    .find((h) => {
      const text = h.textContent.trim();
      return text.startsWith(`${tc} `) || text.startsWith(`${tc}.`);
    });
  if (heading) {
    heading.scrollIntoView({ block: 'start' });
    heading.classList.add('flash');
    setTimeout(() => heading.classList.remove('flash'), 1600);
  }
}

// ------------------------------------------------------------------- routing

const loaders = {
  answers: () => loadAnswers(),
  tests: () => import('./explorer.js').then((m) => m.initExplorer()),
  lab: () => import('./lab.js').then((m) => m.initLab()),
  incident: () => import('./incident.js').then((m) => m.initIncident()),
  automation: () => import('./tools-guide.js').then((m) => m.initToolsGuide()),
  'ai-review': () => import('./ai-review.js').then((m) => m.initAiReview()),
};
const afterRoute = {
  answers: (params) => scrollAnswers(params),
  'ai-review': (params) => import('./ai-review.js').then((m) => m.selectFromParams(params)),
};
const started = new Map();

export function parseHash(hash = location.hash) {
  const [name, query = ''] = hash.replace(/^#/, '').split('?');
  return { tab: TABS.includes(name) ? name : 'overview', params: new URLSearchParams(query) };
}

function showDemoBanner() {
  const banner = document.querySelector('[data-testid="demo-banner"]');
  if (banner) banner.hidden = !DEMO;
  const link = document.querySelector('[data-testid="demo-exit"]');
  if (link) link.href = location.pathname + location.hash;
}

async function route() {
  const { tab, params } = parseHash();
  for (const panel of document.querySelectorAll('[data-panel]')) {
    panel.hidden = panel.dataset.panel !== tab;
  }
  for (const link of document.querySelectorAll('[data-tab]')) {
    const active = link.dataset.tab === tab;
    link.setAttribute('aria-selected', String(active));
    // On narrow screens the tab bar scrolls sideways: keep the active tab visible.
    if (active) {
      const bar = link.parentElement;
      const left = link.offsetLeft - bar.offsetLeft;
      if (left < bar.scrollLeft || left + link.offsetWidth > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = left - 16;
      }
    }
  }
  showDemoBanner();
  if (loaders[tab] && !started.has(tab)) started.set(tab, loaders[tab]());
  await started.get(tab);
  if (afterRoute[tab]) await afterRoute[tab](params);
}

window.addEventListener('hashchange', route);
route();
