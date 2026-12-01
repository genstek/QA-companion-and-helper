// 50 MB lab: which images survive under each reading of the requirement?
import { fetchJson, escapeHtml, downloadBlob } from './app.js';
import {
  LIMITS, ASSUMPTION, select, allInterpretations, interpretationKey, describeInterpretation,
} from './limit-rule.js';

const COLORS = ['#dc2626', '#16a34a', '#2563eb', '#ea580c', '#7c3aed', '#0d9488', '#db2777', '#65711c'];
const COLOR_NAMES = ['red', 'green', 'blue', 'orange', 'purple', 'teal', 'magenta', 'olive'];
const fmt = (n) => n.toLocaleString('en-US');

/** Parse one size per line (or separated by spaces/semicolons). Commas and
 *  underscores inside a number are thousands separators. */
export function parseSizes(text) {
  const tokens = text.split(/[\s;]+/).map((t) => t.replace(/[,_]/g, '')).filter(Boolean);
  const sizes = tokens.map(Number);
  const bad = tokens.find((t, i) => !/^\d+$/.test(t) || !Number.isSafeInteger(sizes[i]));
  if (bad !== undefined) throw new Error(`"${bad}" is not a whole number of bytes.`);
  return sizes;
}

let state = null;

export async function initLab() {
  const root = document.getElementById('lab-root');
  let data;
  try {
    data = await fetchJson('test-data-factory/cases.json');
  } catch (error) {
    root.innerHTML = `<p class="file-error">${escapeHtml(error.message)}</p>`;
    return;
  }
  state = { cases: data.cases };

  root.innerHTML = `
    <div class="lab-layout">
      <div class="card lab-controls">
        <div>
          <label for="lab-preset">Dataset</label><br>
          <select id="lab-preset" data-testid="lab-preset">
            ${data.cases.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)}</option>`).join('')}
            <option value="custom">custom</option>
          </select>
          <p class="note" data-testid="lab-purpose"></p>
        </div>
        <div>
          <label for="lab-sizes">Image sizes in bytes, in document order</label>
          <textarea id="lab-sizes" data-testid="lab-sizes" spellcheck="false"></textarea>
          <p class="note">One per line. Commas inside a number are ignored.</p>
          <p class="lab-error" data-testid="lab-error" hidden></p>
        </div>
        <fieldset>
          <legend>What does "50 MB" mean?</legend>
          <label><input type="radio" name="lab-unit" value="binary" data-testid="lab-unit-binary"> 52,428,800 bytes (binary)</label>
          <label><input type="radio" name="lab-unit" value="decimal" data-testid="lab-unit-decimal"> 50,000,000 bytes (decimal)</label>
        </fieldset>
        <fieldset>
          <legend>When an image does not fit…</legend>
          <label><input type="radio" name="lab-policy" value="stop" data-testid="lab-policy-stop"> stop: drop it and all later images</label>
          <label><input type="radio" name="lab-policy" value="skip" data-testid="lab-policy-skip"> skip it and continue</label>
        </fieldset>
        <label><input type="checkbox" data-testid="lab-inclusive"> A total of exactly the limit is allowed</label>
        <p class="note">Defaults are working assumption A2: decimal MB, stop at the first image that does not fit, limit inclusive.</p>
      </div>
      <div class="card">
        <p class="lab-summary" data-testid="lab-summary"></p>
        <div class="table-wrap">
          <table data-testid="lab-table">
            <thead><tr><th>Image</th><th class="num">Size</th><th class="num">Running total</th><th>Result</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <div class="ambiguity" data-testid="lab-ambiguity"></div>
        <div class="downloads" data-testid="lab-downloads">
          <strong>Download this dataset</strong>
          <button type="button" class="button" data-testid="lab-download-docx">DOCX</button>
          <button type="button" class="button" data-testid="lab-download-zip">Images (.zip)</button>
          <button type="button" class="button" data-testid="lab-download-manifest">manifest.json</button>
          <span class="note" data-testid="lab-download-status"></span>
          <p class="note">Generated in your browser: valid PNGs of the exact sizes above, colour-coded by position, stored
            uncompressed. Same sizes as <code>test-data-factory/factory.py</code>; the padding bytes differ.</p>
        </div>
      </div>
    </div>`;

  state.preset = root.querySelector('[data-testid="lab-preset"]');
  state.sizes = root.querySelector('[data-testid="lab-sizes"]');
  state.error = root.querySelector('[data-testid="lab-error"]');
  state.purpose = root.querySelector('[data-testid="lab-purpose"]');
  root.querySelector(`[data-testid="lab-unit-${ASSUMPTION.unit}"]`).checked = true;
  root.querySelector(`[data-testid="lab-policy-${ASSUMPTION.policy}"]`).checked = true;
  root.querySelector('[data-testid="lab-inclusive"]').checked = ASSUMPTION.inclusive;

  state.preset.addEventListener('change', () => applyPreset(state.preset.value));
  state.sizes.addEventListener('input', () => {
    state.preset.value = 'custom';
    state.purpose.textContent = 'Your own sizes.';
    update();
  });
  root.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach((el) => el.addEventListener('change', update));

  root.querySelector('[data-testid="lab-download-docx"]').addEventListener('click', () => download('docx'));
  root.querySelector('[data-testid="lab-download-zip"]').addEventListener('click', () => download('zip'));
  root.querySelector('[data-testid="lab-download-manifest"]').addEventListener('click', () => download('manifest'));

  applyPreset('tc05-over');
}

async function download(kind) {
  const status = document.querySelector('[data-testid="lab-download-status"]');
  let sizes;
  try {
    sizes = parseSizes(state.sizes.value);
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  const preset = state.cases.find((c) => c.id === state.preset.value);
  const id = preset ? preset.id : 'custom';
  const title = preset ? preset.title : 'Custom sizes';
  status.textContent = 'Generating…';
  await new Promise((r) => setTimeout(r, 30)); // let the status paint before heavy work
  try {
    const fx = await import('./fixtures.js');
    const images = fx.caseImages(sizes, preset?.kinds ?? []);
    if (kind === 'docx') downloadBlob(`${id}.docx`, fx.buildDocx(`Test document: ${title}`, images));
    if (kind === 'zip') downloadBlob(`${id}-images.zip`, fx.zipStored(images.map((i) => [`${i.label}.png`, i.data])));
    if (kind === 'manifest') downloadBlob(`${id}-manifest.json`, JSON.stringify(fx.manifest(id, title, images), null, 2), 'application/json');
    status.textContent = `Ready: ${fmt(sizes.reduce((a, b) => a + b, 0))} bytes of images.`;
  } catch (error) {
    status.textContent = error.message;
  }
}

function applyPreset(id) {
  const found = state.cases.find((c) => c.id === id);
  if (found) {
    state.preset.value = id;
    state.sizes.value = found.sizes.map(fmt).join('\n');
    state.purpose.textContent = `${found.title}. ${found.purpose}`;
  }
  update();
}

function currentInterpretation() {
  const root = document.getElementById('lab-root');
  return {
    unit: root.querySelector('input[name="lab-unit"]:checked').value,
    policy: root.querySelector('input[name="lab-policy"]:checked').value,
    inclusive: root.querySelector('[data-testid="lab-inclusive"]').checked,
  };
}

function update() {
  const root = document.getElementById('lab-root');
  const tbody = root.querySelector('[data-testid="lab-table"] tbody');
  const summary = root.querySelector('[data-testid="lab-summary"]');
  const ambiguity = root.querySelector('[data-testid="lab-ambiguity"]');

  let sizes;
  try {
    sizes = parseSizes(state.sizes.value);
    state.error.hidden = true;
  } catch (error) {
    state.error.textContent = error.message;
    state.error.hidden = false;
    return;
  }

  const chosen = currentInterpretation();
  const flags = select(sizes, LIMITS[chosen.unit], chosen.policy, chosen.inclusive);
  let running = 0;
  tbody.innerHTML = sizes.map((size, i) => {
    running += size;
    const status = flags[i] ? 'processed' : 'dropped';
    const label = `IMG-${String(i + 1).padStart(2, '0')}`;
    return `<tr data-testid="lab-row-${i + 1}" data-status="${status}">
      <td><span class="swatch" style="background:${COLORS[i % COLORS.length]}" title="${COLOR_NAMES[i % COLOR_NAMES.length]}"></span>${label}</td>
      <td class="num">${fmt(size)}</td><td class="num">${fmt(running)}</td>
      <td class="status">${status}</td></tr>`;
  }).join('');

  const kept = flags.filter(Boolean).length;
  summary.textContent = `${kept} of ${sizes.length} images processed · ${sizes.length - kept} dropped · ` +
    `document total ${fmt(running)} bytes · limit ${fmt(LIMITS[chosen.unit])} bytes`;

  // Compare all eight readings of the requirement.
  const outcomes = new Map();
  for (const it of allInterpretations()) {
    const result = select(sizes, LIMITS[it.unit], it.policy, it.inclusive);
    const key = result.map((f) => (f ? '1' : '0')).join('');
    if (!outcomes.has(key)) outcomes.set(key, { result, readings: [] });
    outcomes.get(key).readings.push(interpretationKey(it.unit, it.policy, it.inclusive));
  }
  const agree = outcomes.size === 1;
  ambiguity.dataset.agree = String(agree);
  ambiguity.dataset.outcomes = String(outcomes.size);
  if (agree) {
    ambiguity.innerHTML = '<strong>All 8 readings of the requirement agree on this dataset.</strong> It cannot tell implementations apart.';
  } else {
    const items = [...outcomes.values()].map(({ result, readings }) => {
      const keptLabels = result.map((f, i) => (f ? `IMG-${String(i + 1).padStart(2, '0')}` : null)).filter(Boolean);
      return `<li><strong>${keptLabels.length ? keptLabels.join(', ') : 'no images'}</strong> processed: ${readings.length} reading(s), e.g. ${escapeHtml(describeInterpretation(parseKey(readings[0])))}</li>`;
    });
    ambiguity.innerHTML = `<strong>The readings disagree: ${outcomes.size} different outcomes.</strong>
      This dataset tells implementations apart, so it is worth a test case.<ul>${items.join('')}</ul>`;
  }
}

function parseKey(key) {
  const [unit, policy, incl] = key.split('-');
  return { unit, policy, inclusive: incl === 'incl' };
}
