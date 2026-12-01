// Layout checks with the clearly labelled placeholder data in demo/ (?demo=1).
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { ROOT, readRepoJson } from './helpers';

const demo = readRepoJson<any>('demo/ai-usage/models.json');
const real = readRepoJson<any>('ai-usage/models.json');
const demoTools = readRepoJson<any>('demo/data/automation-tools.json');

test('every demo text file is marked as a placeholder', () => {
  const dir = resolve(ROOT, 'demo/ai-usage');
  for (const tool of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const f of ['raw.md', 'review.md']) {
      const text = readFileSync(resolve(dir, tool.name, f), 'utf-8');
      expect(text, `${tool.name}/${f}`).toContain('DEMO PLACEHOLDER');
    }
  }
  for (const m of demo.models) expect(m.name).toContain('DEMO');
  expect(demo.rubric).toEqual(real.rubric);
});

test.describe('AI review with demo data', () => {
  test('shows run metadata for a reviewed tool', async ({ page }) => {
    const m = demo.models.find((x: any) => x.status === 'done');
    await page.goto(`/?demo=1#ai-review?model=${m.id}`);
    await expect(page.getByTestId('ai-meta')).toContainText(m.model);
    await expect(page.getByTestId('ai-meta')).toContainText(m.run_date);
    await expect(page.getByTestId('ai-meta').getByRole('link')).toHaveAttribute('href', m.evidence);
  });

  test('compare mode shows score differences and both raw answers side by side', async ({ page }) => {
    const [a, b] = demo.models.filter((x: any) => x.status === 'done');
    await page.goto(`/?demo=1#ai-review?model=${a.id}&mode=compare&b=${b.id}`);
    await expect(page.getByTestId('ai-view-compare')).toBeVisible();
    await expect(page.getByTestId('ai-view-single')).toBeHidden();
    const max = demo.rubric.length * 2;
    const sum = (m: any) => demo.rubric.reduce((s: number, c: any) => s + m.scores[c.id], 0);
    await expect(page.getByTestId('diff-total-a')).toHaveText(`${sum(a)}/${max}`);
    await expect(page.getByTestId('diff-total-b')).toHaveText(`${sum(b)}/${max}`);
    const c0 = demo.rubric[0].id;
    const delta = a.scores[c0] - b.scores[c0];
    await expect(page.getByTestId(`diff-${c0}`).locator('td.delta')).toHaveText(delta > 0 ? `+${delta}` : String(delta));
    await expect(page.getByTestId('ai-side-a')).toContainText('DEMO PLACEHOLDER');
    await expect(page.getByTestId('ai-side-b')).toContainText('DEMO PLACEHOLDER');

    const pending = demo.models.find((x: any) => x.status === 'pending');
    await page.getByTestId('ai-compare-b').selectOption(pending.id);
    await expect(page.getByTestId('ai-side-b')).toHaveText('Not run yet.');
    await expect(page).toHaveURL(new RegExp(`mode=compare&b=${pending.id}$`));
  });

  test('judge mode computes agreement between judge and human scores', async ({ page }) => {
    await page.goto('/?demo=1#ai-review?mode=judge');
    const judged = demo.models.filter((x: any) => x.status === 'done' && x.judge);
    await expect(page.getByTestId('judge-summary').locator('tbody tr')).toHaveCount(judged.length);
    for (const m of judged) {
      const same = demo.rubric.filter((c: any) => m.scores[c.id] === m.judge.scores[c.id]).length;
      const pct = Math.round((same / demo.rubric.length) * 100);
      await expect(page.getByTestId(`judge-agree-${m.id}`)).toHaveText(`${pct}%`);
    }
    const first = judged[0];
    const disagree = demo.rubric.find((c: any) => first.scores[c.id] !== first.judge.scores[c.id]);
    await expect(page.getByTestId(`judge-crit-${disagree.id}`)).toHaveAttribute(
      'data-diff', String(Math.abs(first.scores[disagree.id] - first.judge.scores[disagree.id])));
  });

  test('with no judge scores, judge mode shows an empty state', async ({ page }) => {
    // The real data may already have judge scores, so serve a copy without them.
    const real = readRepoJson<any>('ai-usage/models.json');
    const noJudge = { ...real, models: real.models.map(({ judge, ...m }: any) => m) };
    await page.route('**/ai-usage/models.json', (route) => route.fulfill({ json: noJudge }));
    await page.goto('/#ai-review?mode=judge');
    await expect(page.getByTestId('judge-empty')).toBeVisible();
  });
});

test.describe('Automation tools guide', () => {
  test('real data: empty state until the comparison is added', async ({ page }) => {
    const real = readRepoJson<any>('data/automation-tools.json');
    test.skip(real.categories.length > 0, 'real content exists');
    await page.goto('/#automation');
    await expect(page.getByTestId('tools-empty')).toBeVisible();
  });

  test('demo data: summary table, category switch and tool cards', async ({ page }) => {
    await page.goto('/?demo=1#automation');
    await expect(page.getByTestId('tools-summary').locator('tbody tr')).toHaveCount(demoTools.categories.length);
    const second = demoTools.categories[1];
    await page.getByTestId(`tools-cat-${second.id}`).click();
    await expect(page.getByTestId(`tools-cat-${second.id}`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('tools-detail').locator('.tool-card')).toHaveCount(second.tools.length);
  });
});
