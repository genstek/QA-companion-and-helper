import { test, expect } from '@playwright/test';
import { readRepoFile } from './helpers';

const answers = readRepoFile('docs/ANSWERS.md');
const h1 = [...answers.matchAll(/^# (.+)$/gm)].map((m) => m[1].trim());
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

test.describe('Full answers tab', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#answers');
    await expect(page.getByTestId('answers-body')).toBeVisible();
  });

  test('renders the title from the front matter and all four parts', async ({ page }) => {
    await expect(page.getByTestId('answers-root')).toContainText('QA Engineer Technical Home Assignment');
    const body = page.getByTestId('answers-body');
    for (const part of ['Part 1. Story Analysis', 'Part 2. Test Case Design', 'Part 3. Technical Investigation', 'Part 4. AI Tool Usage']) {
      await expect(body.getByRole('heading', { level: 1, name: part })).toBeVisible();
    }
    // The YAML front matter and the "generated" note must not leak into the rendered text.
    await expect(body).not.toContainText('subtitle:');
    await expect(body).not.toContainText('Generated from');
  });

  test('the table of contents has one button per top-level section and jumps to it', async ({ page }) => {
    const toc = page.getByTestId('answers-toc');
    await expect(toc.getByRole('button')).toHaveCount(h1.length);
    await toc.getByRole('button', { name: 'Part 3', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Part 3. Technical Investigation' })).toBeInViewport();
  });

  test('test cases render as tables with their titles', async ({ page }) => {
    const body = page.getByTestId('answers-body');
    await expect(body.locator('th', { hasText: /^TC-01[. ]/ })).toBeVisible();
    await expect(body.locator('th', { hasText: /^TC-12[. ]/ })).toBeVisible();
  });
});

test('ANSWERS.md is the generated copy of the Word document', () => {
  expect(answers).toContain('Generated from docs/QA_Home_Assignment_Gennady_Glukhov.docx');
});

test('the prompt in ai-usage/prompt.md is the one quoted in the document', () => {
  const doc = unescape(answers.replace(/<[^>]+>/g, '\n')).replace(/[ \t]+/g, ' ');
  for (const line of readRepoFile('ai-usage/prompt.md').split('\n').filter((l) => l.trim())) {
    expect(doc, line.slice(0, 60)).toContain(line.trim());
  }
});
