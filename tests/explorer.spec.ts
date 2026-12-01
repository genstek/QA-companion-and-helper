import { test, expect } from '@playwright/test';
import { readRepoFile, readRepoJson } from './helpers';

type TC = { id: string; title: string; priority: string; area: string; risks: string[]; automation: { decision: string } };
type Risk = { id: string; title: string; questions: string[]; gap_reason?: string };
const trace = readRepoJson<{ risks: Risk[]; questions: { id: string }[]; areas: string[]; testCases: TC[] }>('data/traceability.json');

test.describe('traceability.json', () => {
  test('references only known risks, questions and areas', () => {
    const riskIds = new Set(trace.risks.map((r) => r.id));
    const qIds = new Set(trace.questions.map((q) => q.id));
    for (const t of trace.testCases) {
      expect(['P1', 'P2', 'P3'], t.id).toContain(t.priority);
      expect(trace.areas, t.id).toContain(t.area);
      expect(['automate', 'manual'], t.id).toContain(t.automation.decision);
      for (const r of t.risks) expect(riskIds.has(r), `${t.id} -> ${r}`).toBe(true);
    }
    for (const r of trace.risks) for (const q of r.questions) expect(qIds.has(q), `${r.id} -> ${q}`).toBe(true);
  });

  test('every test case has a matching title in ANSWERS.md, and vice versa', () => {
    const answers = readRepoFile('docs/ANSWERS.md');
    const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const headings = [...answers.matchAll(/<strong>(TC-\d+)\.? ([^<]+)<\/strong>/g)].map((m) => ({ id: m[1], title: unescape(m[2]) }));
    expect(headings.map((h) => h.id)).toEqual(trace.testCases.map((t) => t.id));
    for (const t of trace.testCases) {
      expect(headings.find((h) => h.id === t.id)!.title, t.id).toBe(t.title);
    }
  });
});

test.describe('Test-case explorer', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#tests');
    await expect(page.getByTestId('tc-list')).toBeVisible();
  });

  test('shows every test case and filters by priority, risk, automation and text', async ({ page }) => {
    const cards = page.getByTestId('tc-list').locator('[data-testid^="tc-card-"]');
    await expect(cards).toHaveCount(trace.testCases.length);

    await page.getByTestId('tc-filter-priority').selectOption('P1');
    await expect(cards).toHaveCount(trace.testCases.filter((t) => t.priority === 'P1').length);
    await page.getByTestId('tc-filter-priority').selectOption('');

    await page.getByTestId('tc-filter-risk').selectOption('R1');
    await expect(cards).toHaveCount(trace.testCases.filter((t) => t.risks.includes('R1')).length);
    await page.getByTestId('tc-filter-risk').selectOption('');

    await page.getByTestId('tc-filter-automation').selectOption('manual');
    await expect(cards).toHaveCount(trace.testCases.filter((t) => t.automation.decision === 'manual').length);
    await page.getByTestId('tc-filter-automation').selectOption('');

    await page.getByTestId('tc-search').fill('GIF');
    await expect(cards).toHaveCount(1);
    await expect(page.getByTestId('tc-card-TC-08')).toBeVisible();

    await page.getByTestId('tc-search').fill('no such case');
    await expect(page.getByTestId('tc-none')).toBeVisible();
  });

  test('the traceability matrix flags risks without a test case', async ({ page }) => {
    for (const r of trace.risks) {
      const covered = trace.testCases.filter((t) => t.risks.includes(r.id)).length;
      await expect(page.getByTestId(`trace-row-${r.id}`)).toHaveAttribute('data-covered', String(covered));
      if (covered === 0) await expect(page.getByTestId(`gap-${r.id}`)).toBeVisible();
      else await expect(page.getByTestId(`gap-${r.id}`)).toHaveCount(0);
    }
  });

  test('a card opens the test case in the full answers', async ({ page }) => {
    await page.getByTestId('tc-open-TC-12').click();
    await expect(page).toHaveURL(/#answers\?tc=TC-12$/);
    const title = page.getByTestId('answers-body').locator('th', { hasText: /^TC-12[. ]/ });
    await expect(title).toBeInViewport();
  });
});
