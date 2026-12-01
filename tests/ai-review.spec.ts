// Tests for the "Part 4 · AI review" tab, generated from ai-usage/models.json.
// Adding a tool (files + a JSON entry) needs no change here.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { ROOT, readRepoFile, readRepoJson } from './helpers';

type Criterion = { id: string; name: string; hint: string };
type Model = {
  id: string;
  name: string;
  status: 'done' | 'pending';
  raw: string;
  review: string;
  scores?: Record<string, number>;
  notes?: Record<string, string>;
};
type Data = { task: string; prompt: string; scale: string; rubric: Criterion[]; models: Model[] };

const data = readRepoJson<Data>('ai-usage/models.json');
const MAX = data.rubric.length * 2;
const done = data.models.filter((m) => m.status === 'done');
const pending = data.models.filter((m) => m.status === 'pending');
const sum = (m: Model) => data.rubric.reduce((s, c) => s + (m.scores?.[c.id] ?? 0), 0);

async function openTab(page: Page, modelId?: string) {
  await page.goto(modelId ? `/#ai-review?model=${modelId}` : '/#ai-review');
  await expect(page.getByTestId('ai-select')).toBeVisible();
}

// ------------------------------------------------------------ data checks

test.describe('models.json', () => {
  test('is well formed', () => {
    expect(data.rubric.length).toBeGreaterThan(0);
    expect(new Set(data.rubric.map((c) => c.id)).size).toBe(data.rubric.length);
    expect(new Set(data.models.map((m) => m.id)).size).toBe(data.models.length);
    for (const m of data.models) {
      expect(['done', 'pending'], `${m.id} status`).toContain(m.status);
      expect(m.raw, `${m.id} raw path`).toMatch(/^ai-usage\/.+\.md$/);
      expect(m.review, `${m.id} review path`).toMatch(/^ai-usage\/.+\.md$/);
    }
    expect(existsSync(resolve(ROOT, data.prompt))).toBe(true);
  });

  test('the judge prompt names every rubric criterion', () => {
    const judgePrompt = readRepoFile('ai-usage/judge-prompt.md');
    for (const c of data.rubric) expect(judgePrompt, c.id).toContain(`- ${c.id}:`);
  });

  for (const m of pending) {
    test(`pending ${m.id} carries no scores, notes or output`, () => {
      expect(m.scores, 'no scores for a tool that has not been run').toBeUndefined();
      expect(m.notes, 'no notes for a tool that has not been run').toBeUndefined();
      expect((m as any).judge, 'no judge scores for a tool that has not been run').toBeUndefined();
      expect(existsSync(resolve(ROOT, m.raw)), `${m.raw} must not exist while pending`).toBe(false);
    });
  }

  for (const m of done) {
    test(`done ${m.id}: every criterion has a 0-2 score and a note; files exist`, () => {
      for (const c of data.rubric) {
        expect([0, 1, 2], `${m.id}.${c.id} score`).toContain(m.scores?.[c.id]);
        expect((m.notes?.[c.id] ?? '').trim(), `${m.id}.${c.id} note`).not.toBe('');
      }
      expect(existsSync(resolve(ROOT, m.raw)), m.raw).toBe(true);
      expect(existsSync(resolve(ROOT, m.review)), m.review).toBe(true);
    });
  }
});

// ------------------------------------------------------- LLM judge (data)

const judgeCfg = (data as any).judge as { output?: string; mapping?: Record<string, string> } | undefined;
const judged = done.filter((m) => (m as any).judge?.scores);

if (judgeCfg?.output) {
  test.describe('LLM judge scores', () => {
    const output = readRepoJson<Record<string, { scores: Record<string, number>; notes: Record<string, string> }>>(judgeCfg.output!);

    test('every judged tool is copied unchanged from the judge output, by its blind label', () => {
      const mapping = judgeCfg.mapping ?? {};
      expect(Object.keys(mapping).sort()).toEqual(Object.keys(output).sort());
      expect(Object.values(mapping).sort()).toEqual(judged.map((m) => m.id).sort());
      for (const [label, id] of Object.entries(mapping)) {
        const m = data.models.find((x) => x.id === id) as any;
        expect(m.judge.label, id).toBe(label);
        expect(m.judge.scores, id).toEqual(output[label].scores);
        expect(m.judge.notes, id).toEqual(output[label].notes);
      }
    });

    test('the judge scored every criterion 0-2 with a note', () => {
      for (const m of judged as any[]) {
        for (const c of data.rubric) {
          expect([0, 1, 2], `${m.id}.${c.id}`).toContain(m.judge.scores[c.id]);
          expect(m.judge.notes[c.id]?.length, `${m.id}.${c.id} note`).toBeGreaterThan(0);
        }
      }
    });
  });

  test('judge view: one row per judged tool with both totals and the agreement', async ({ page }) => {
    await page.goto('/#ai-review?mode=judge');
    await expect(page.getByTestId('judge-summary').locator('tbody tr')).toHaveCount(judged.length);
    for (const m of judged as any[]) {
      const same = data.rubric.filter((c) => m.scores[c.id] === m.judge.scores[c.id]).length;
      const row = page.getByTestId(`judge-row-${m.id}`);
      await expect(row).toContainText(`${sum(m)}/${MAX}`);
      await expect(row).toContainText(`${data.rubric.reduce((s, c) => s + m.judge.scores[c.id], 0)}/${MAX}`);
      await expect(page.getByTestId(`judge-agree-${m.id}`)).toHaveText(`${Math.round((same / data.rubric.length) * 100)}%`);
    }
  });
}

// ------------------------------------------------------------- UI: shared

test('the dropdown lists every tool and labels pending ones', async ({ page }) => {
  await openTab(page);
  const options = page.getByTestId('ai-select').locator('option');
  await expect(options).toHaveCount(data.models.length);
  for (const [i, m] of data.models.entries()) {
    const label = m.status === 'done' ? m.name : `${m.name} (not run yet)`;
    await expect(options.nth(i)).toHaveText(label);
  }
});

test('the prompt is not empty and does not change when the selection changes', async ({ page }) => {
  await openTab(page);
  const prompt = page.getByTestId('ai-prompt');
  const expected = readRepoFile(data.prompt).trim();
  await expect(prompt).toHaveText(expected, { useInnerText: false });
  expect(expected.length).toBeGreaterThan(100);
  for (const m of data.models) {
    await page.getByTestId('ai-select').selectOption(m.id);
    await expect(prompt).toHaveText(expected);
  }
});

test('the comparison table has one row per criterion plus a total, and highlights the selection', async ({ page }) => {
  await openTab(page);
  const table = page.getByTestId('ai-compare');
  await expect(table.locator('tbody tr')).toHaveCount(data.rubric.length + 1);
  for (const m of data.models) {
    await page.getByTestId('ai-select').selectOption(m.id);
    await expect(table.locator(`th[data-model="${m.id}"]`)).toHaveClass(/is-selected/);
    for (const other of data.models.filter((o) => o.id !== m.id)) {
      await expect(table.locator(`th[data-model="${other.id}"]`)).not.toHaveClass(/is-selected/);
    }
  }
});

test('the selected tool is kept in the URL and restored from a direct link', async ({ page }) => {
  const last = data.models[data.models.length - 1];
  await openTab(page);
  await page.getByTestId('ai-select').selectOption(last.id);
  await expect(page).toHaveURL(new RegExp(`#ai-review\\?model=${last.id}$`));
  await page.reload();
  await expect(page.getByTestId('ai-select')).toHaveValue(last.id);
});

test('scorecard and comparison sit side by side on desktop and stack under 760 px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openTab(page);
  const card = page.getByTestId('ai-scorecard');
  const table = page.getByTestId('ai-compare');
  let a = (await card.boundingBox())!;
  let b = (await table.boundingBox())!;
  expect(b.x).toBeGreaterThan(a.x + a.width - 1);

  await page.setViewportSize({ width: 700, height: 900 });
  a = (await card.boundingBox())!;
  b = (await table.boundingBox())!;
  expect(b.y).toBeGreaterThan(a.y + a.height - 1);
});

// ----------------------------------------------------- UI: per done model

for (const m of done) {
  test(`done ${m.id}: status, scores, totals, raw and review`, async ({ page }) => {
    await openTab(page, m.id);
    await expect(page.getByTestId('ai-status')).toHaveText('reviewed');
    for (const c of data.rubric) {
      await expect(page.getByTestId(`score-${c.id}`)).toHaveAttribute('data-score', String(m.scores![c.id]));
    }
    await expect(page.getByTestId('ai-total-value')).toHaveText(`${sum(m)} / ${MAX}`);
    await expect(page.getByTestId(`compare-total-${m.id}`)).toHaveText(`${sum(m)}/${MAX}`);
    await expect(page.getByTestId('ai-pending')).toHaveCount(0);
    const raw = page.getByTestId('ai-raw');
    await expect(raw.locator('.loading')).toHaveCount(0);
    await expect(raw.locator('.file-error')).toHaveCount(0);
    await expect(raw).not.toContainText('Not run yet');
    expect((await raw.textContent())!.trim().length).toBeGreaterThan(0);
    await expect(page.getByTestId('ai-review-body')).toContainText(/What I (would )?change/);
    if ((m as any).scores_status === 'draft') await expect(page.getByTestId('ai-scores-draft')).toBeVisible();
    else await expect(page.getByTestId('ai-scores-draft')).toHaveCount(0);
    if ((m as any).note) await expect(page.getByTestId('ai-run-note')).toHaveText((m as any).note);
  });
}

// -------------------------------------------------- UI: per pending model

for (const m of pending) {
  test(`pending ${m.id}: shows "not run yet" and no invented content`, async ({ page }) => {
    await openTab(page, m.id);
    await expect(page.getByTestId('ai-status')).toHaveText('not run yet');
    await expect(page.getByTestId('ai-pending')).toBeVisible();
    await expect(page.getByTestId('ai-total-value')).toHaveCount(0);
    await expect(page.locator('[data-testid^="score-"]')).toHaveCount(0);
    await expect(page.getByTestId(`compare-total-${m.id}`)).toHaveText('—');
    await expect(page.getByTestId('ai-raw')).toHaveText('Not run yet.');
    await expect(page.getByTestId('ai-review-body')).toHaveText('Not reviewed yet.');
    if ((m as any).note) await expect(page.getByTestId('ai-pending-note')).toHaveText((m as any).note);
  });
}

// ------------------------------------- UI: done path with a test fixture
// The real data may have no reviewed tool yet, so the rendering of a reviewed
// tool is also checked with a clearly labelled fixture served in place of
// models.json. The fixture files live under tests/fixtures/ and are never
// shown on the published page.

test.describe('rendering of a reviewed tool (fixture)', () => {
  const fixtureScores = Object.fromEntries(data.rubric.map((c, i) => [c.id, i % 3]));
  const fixtureNotes = Object.fromEntries(data.rubric.map((c) => [c.id, `Fixture note for ${c.id}`]));
  const fixture: Model = {
    id: 'fixture',
    name: 'Test fixture (not an AI tool)',
    status: 'done',
    raw: 'tests/fixtures/ai-review/raw.md',
    review: 'tests/fixtures/ai-review/review.md',
    scores: fixtureScores,
    notes: fixtureNotes,
  };
  const broken: Model = { ...fixture, id: 'broken', name: 'Fixture with missing files', raw: 'tests/fixtures/ai-review/missing-raw.md', review: 'tests/fixtures/ai-review/missing-review.md' };
  // Once every real tool has been run there is no pending entry left, so the
  // pending path is also covered by a fixture.
  const pendingFixture: Model = { id: 'fixture-pending', name: 'Pending fixture (not an AI tool)', status: 'pending', raw: 'tests/fixtures/ai-review/never-run.md', review: 'tests/fixtures/ai-review/never-reviewed.md' };

  test.beforeEach(async ({ page }) => {
    await page.route('**/ai-usage/models.json', (route) =>
      route.fulfill({ json: { ...data, models: [...data.models, fixture, broken, pendingFixture] } }),
    );
  });

  test('a pending tool shows "not run yet" and no invented content', async ({ page }) => {
    await openTab(page, pendingFixture.id);
    await expect(page.getByTestId('ai-select').locator(`option[value="${pendingFixture.id}"]`)).toHaveText(`${pendingFixture.name} (not run yet)`);
    await expect(page.getByTestId('ai-status')).toHaveText('not run yet');
    await expect(page.getByTestId('ai-pending')).toBeVisible();
    await expect(page.getByTestId('ai-total-value')).toHaveCount(0);
    await expect(page.locator('[data-testid^="score-"]')).toHaveCount(0);
    await expect(page.getByTestId(`compare-total-${pendingFixture.id}`)).toHaveText('—');
    await expect(page.getByTestId('ai-raw')).toHaveText('Not run yet.');
    await expect(page.getByTestId('ai-review-body')).toHaveText('Not reviewed yet.');
  });

  test('scorecard, total, comparison, raw and review', async ({ page }) => {
    await openTab(page, 'fixture');
    await expect(page.getByTestId('ai-status')).toHaveText('reviewed');
    for (const c of data.rubric) {
      const item = page.getByTestId(`score-${c.id}`);
      await expect(item).toHaveAttribute('data-score', String(fixtureScores[c.id]));
      await expect(item).toContainText(`${fixtureScores[c.id]} / 2`);
      await expect(item).toContainText(`Fixture note for ${c.id}`);
      await expect(item.locator('.score-name')).toHaveAttribute('title', c.hint);
    }
    const total = sum(fixture);
    await expect(page.getByTestId('ai-total-value')).toHaveText(`${total} / ${MAX}`);
    await expect(page.getByTestId('compare-total-fixture')).toHaveText(`${total}/${MAX}`);
    for (const m of pending) await expect(page.getByTestId(`compare-total-${m.id}`)).toHaveText('—');
    await expect(page.getByTestId('ai-compare').locator('th[data-model="fixture"]')).toHaveClass(/is-selected/);

    await page.locator('#ai-raw-details > summary').click();
    await expect(page.getByTestId('ai-raw').locator('table')).toBeVisible();
    await expect(page.getByTestId('ai-raw').locator('td').first()).toContainText('line one');
    await expect(page.getByTestId('ai-raw')).toContainText('not an AI tool');
    const review = page.getByTestId('ai-review-body');
    await expect(review).toContainText('Reflection');
    await expect(review).not.toContainText('must be hidden'); // first H1 is stripped
    await expect(page.locator('#ai-review-details')).toHaveAttribute('open', '');
  });

  test('switching from a reviewed to a pending tool clears the scorecard', async ({ page }) => {
    await openTab(page, 'fixture');
    await expect(page.getByTestId('ai-total-value')).toBeVisible();
    await page.getByTestId('ai-select').selectOption(pendingFixture.id);
    await expect(page.getByTestId('ai-total-value')).toHaveCount(0);
    await expect(page.locator('[data-testid^="score-"]')).toHaveCount(0);
  });

  test('a missing file shows a readable message instead of failing', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await openTab(page, 'broken');
    await expect(page.getByTestId('ai-raw')).toContainText('Could not load tests/fixtures/ai-review/missing-raw.md (HTTP 404).');
    await expect(page.getByTestId('ai-review-body')).toContainText('Could not load');
    await expect(page.getByTestId('ai-total-value')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test('a link without a mode opens the single-tool view, even after the compare view', async ({ page }) => {
  const [a, b] = data.models;
  await page.goto(`/#ai-review?model=${a.id}&mode=compare&b=${b.id}`);
  await expect(page.getByTestId('ai-view-compare')).toBeVisible();
  await page.evaluate((id) => { location.hash = `#ai-review?model=${id}`; }, b.id);
  await expect(page.getByTestId('ai-view-single')).toBeVisible();
  await expect(page.getByTestId('ai-view-compare')).toBeHidden();
  await expect(page.getByTestId('ai-select')).toHaveValue(b.id);
});
