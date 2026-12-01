// The optional single-file export (tools/build_single_html.py) must work offline from disk.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { ROOT, trackErrors } from './helpers';

const OUT = resolve(ROOT, 'test-results', 'single-file', 'qa-companion.html');

test.beforeAll(() => {
  execFileSync('python3', ['tools/build_single_html.py', '--out', OUT], { cwd: ROOT });
});

test('the single HTML file opens from disk and every tab works without a server', async ({ page }) => {
  const errors = trackErrors(page);
  const url = pathToFileURL(OUT).href;
  await page.goto(`${url}#answers`);
  await expect(page.getByTestId('answers-body').getByRole('heading', { level: 1, name: 'Part 4 — AI Tool Usage' })).toBeVisible();
  await page.goto(`${url}#tests`);
  await expect(page.getByTestId('tc-card-TC-01')).toBeVisible();
  await page.goto(`${url}#incident`);
  await expect(page.getByTestId('triage-row-a1b2c3')).toBeVisible();
  await page.goto(`${url}#ai-review`);
  await expect(page.getByTestId('ai-prompt')).not.toBeEmpty();
  await page.goto(`${url}?demo=1#ai-review?mode=judge`);
  await expect(page.getByTestId('judge-summary')).toBeVisible();
  expect(errors).toEqual([]);
});
