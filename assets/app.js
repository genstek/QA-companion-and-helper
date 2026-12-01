// Companion page: hash routing, lazy loading, markdown rendering.
// Plain ES modules, no framework, no build step.
import { marked } from './vendor/marked.esm.js';

export const TABS = ['overview', 'answers', 'lab', 'automation', 'ai-review'];

// ------------------------------------------------------------------ fetching

const textCache = new Map();

/** Fetch a text file once per page load. Rejects with a readable Error. */
export function fetchText(path) {
  if (!textCache.has(path)) {
    const request = fetch(path, { cache: 'no-cache' }).then((res) => {
      if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status}).`);
      return res.text();
    });
    // Do not cache failures: a later attempt may succeed.
    request.catch(() => textCache.delete(path));
    textCache.set(path, request);
  }
  return textCache.get(path);
}

export async function fetchJson(path) {
  return JSON.parse(await fetchText(path));
}

// ------------------------------------------------------------------ markdown

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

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
      button.textContent = h.textContent.replace(/\s+—.*$/, '');
      button.addEventListener('click', () => h.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      toc.append(button);
    }
  } catch (error) {
    root.innerHTML = `<p class="file-error" data-testid="answers-error">${escapeHtml(error.message)}</p>`;
  }
}

// ------------------------------------------------------------------- routing

const loaders = {
  answers: () => loadAnswers(),
  lab: () => import('./lab.js').then((m) => m.initLab()),
  'ai-review': () => import('./ai-review.js').then((m) => m.initAiReview()),
};
const started = new Map();

export function parseHash(hash = location.hash) {
  const [name, query = ''] = hash.replace(/^#/, '').split('?');
  return { tab: TABS.includes(name) ? name : 'overview', params: new URLSearchParams(query) };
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
  if (loaders[tab] && !started.has(tab)) started.set(tab, loaders[tab]());
  await started.get(tab);
  if (tab === 'ai-review') {
    const m = await import('./ai-review.js');
    m.selectFromParams(params);
  }
}

window.addEventListener('hashchange', route);
route();
