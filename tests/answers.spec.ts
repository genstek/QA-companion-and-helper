import { test, expect } from '@playwright/test';
import { readRepoFile } from './helpers';

test.describe('Full answers tab', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#answers');
    await expect(page.getByTestId('answers-body')).toBeVisible();
  });

  test('renders the title from the front matter and all four parts', async ({ page }) => {
    await expect(page.getByTestId('answers-root')).toContainText('QA Engineer — Technical Home Assignment');
    const body = page.getByTestId('answers-body');
    for (const part of [
      'Part 1 — Story Analysis',
      'Part 2 — Test Case Design',
      'Part 3 — Technical Investigation',
      'Part 4 — AI Tool Usage',
    ]) {
      await expect(body.getByRole('heading', { level: 1, name: part })).toBeVisible();
    }
    // The YAML front matter itself must not leak into the rendered text.
    await expect(body).not.toContainText('subtitle:');
  });

  test('the table of contents jumps to each part', async ({ page }) => {
    const toc = page.getByTestId('answers-toc');
    await expect(toc.getByRole('button')).toHaveCount(5);
    await toc.getByRole('button', { name: 'Part 3' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Part 3 — Technical Investigation' })).toBeInViewport();
  });

  test('test cases render with their field tables', async ({ page }) => {
    const body = page.getByTestId('answers-body');
    await expect(body.getByRole('heading', { level: 3, name: /^TC-01 ·/ })).toBeVisible();
    await expect(body.getByRole('heading', { level: 3, name: /^TC-14 ·/ })).toBeVisible();
    await expect(body.locator('table').first()).toBeVisible();
  });
});

test('the prompt quoted in ANSWERS.md is identical to ai-usage/prompt.md', () => {
  const answers = readRepoFile('docs/ANSWERS.md');
  const block = answers.match(/## 4\.1 Prompt[\s\S]*?```text\n([\s\S]*?)```/);
  expect(block, 'a ```text block under "## 4.1 Prompt"').not.toBeNull();
  expect(block![1]).toBe(readRepoFile('ai-usage/prompt.md'));
});
