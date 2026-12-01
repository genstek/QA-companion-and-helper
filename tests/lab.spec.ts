import { test, expect, type Page } from '@playwright/test';
import { readRepoJson } from './helpers';

type Case = { id: string; sizes: number[]; expected: Record<string, boolean[]> };
const cases = readRepoJson<{ assumption: string; interpretations: string[]; cases: Case[] }>(
  'test-data-factory/cases.json',
);

async function setInterpretation(page: Page, key: string) {
  const [unit, policy, incl] = key.split('-');
  await page.getByTestId(`lab-unit-${unit}`).check();
  await page.getByTestId(`lab-policy-${policy}`).check();
  await page.getByTestId('lab-inclusive').setChecked(incl === 'incl');
}

async function statuses(page: Page, count: number) {
  const result: string[] = [];
  for (let i = 1; i <= count; i++) {
    result.push((await page.getByTestId(`lab-row-${i}`).getAttribute('data-status')) ?? '');
  }
  return result;
}

test.describe('50 MB lab', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#lab');
    await expect(page.getByTestId('lab-table')).toBeVisible();
  });

  // One test per dataset in cases.json: the JavaScript model in the page must
  // give the same result as the Python reference model, under all 8 readings.
  for (const c of cases.cases) {
    test(`matches the Python oracle for ${c.id}`, async ({ page }) => {
      await page.getByTestId('lab-preset').selectOption(c.id);
      await expect(page.getByTestId('lab-table').locator('tbody tr')).toHaveCount(c.sizes.length);
      for (const key of cases.interpretations) {
        await setInterpretation(page, key);
        const expected = c.expected[key].map((f) => (f ? 'processed' : 'dropped'));
        expect(await statuses(page, c.sizes.length), `${c.id} under ${key}`).toEqual(expected);
      }
    });
  }

  test('defaults to the documented assumption and the boundary-above dataset', async ({ page }) => {
    await expect(page.getByTestId('lab-preset')).toHaveValue('boundary-above');
    await expect(page.getByTestId('lab-unit-binary')).toBeChecked();
    await expect(page.getByTestId('lab-policy-stop')).toBeChecked();
    await expect(page.getByTestId('lab-inclusive')).toBeChecked();
    await expect(page.getByTestId('lab-row-6')).toHaveAttribute('data-status', 'dropped');
    await expect(page.getByTestId('lab-summary')).toContainText('5 of 6 images processed');
    await expect(page.getByTestId('lab-summary')).toContainText('52,428,801');
  });

  test('flags datasets on which the readings disagree', async ({ page }) => {
    await page.getByTestId('lab-preset').selectOption('unit-discriminator');
    await expect(page.getByTestId('lab-ambiguity')).toHaveAttribute('data-agree', 'false');
    await page.getByTestId('lab-preset').selectOption('boundary-above');
    await expect(page.getByTestId('lab-ambiguity')).toHaveAttribute('data-agree', 'true');
  });

  test('accepts custom sizes and rejects invalid input', async ({ page }) => {
    const sizes = page.getByTestId('lab-sizes');
    await sizes.fill('30,000,000\n30,000,000\n1');
    await expect(page.getByTestId('lab-preset')).toHaveValue('custom');
    await expect(page.getByTestId('lab-row-2')).toHaveAttribute('data-status', 'dropped');
    await expect(page.getByTestId('lab-row-3')).toHaveAttribute('data-status', 'dropped');
    await page.getByTestId('lab-policy-skip').check();
    await expect(page.getByTestId('lab-row-3')).toHaveAttribute('data-status', 'processed');

    await sizes.fill('10 MB');
    await expect(page.getByTestId('lab-error')).toBeVisible();
    await expect(page.getByTestId('lab-error')).toContainText('"MB" is not a whole number of bytes');
  });
});
