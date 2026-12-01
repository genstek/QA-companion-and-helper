import { test, expect } from '@playwright/test';
import { trackErrors } from './helpers';

const TABS = ['overview', 'answers', 'tests', 'lab', 'incident', 'automation', 'ai-review'];

// An element that only exists once the tab's lazily loaded content has rendered.
const LOADED: Record<string, string> = {
  overview: 'panel-overview',
  answers: 'answers-body',
  tests: 'tc-list',
  lab: 'lab-table',
  incident: 'sim-failure-rate',
  automation: 'tools-root',
  'ai-review': 'ai-select',
};

test('every tab opens, shows only its own panel and logs no console errors', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');

  for (const tab of TABS) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page).toHaveURL(new RegExp(`#${tab}$`));
    await expect(page.getByTestId(`tab-${tab}`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId(`panel-${tab}`)).toBeVisible();
    await expect(page.getByTestId(LOADED[tab])).toBeVisible();
    for (const other of TABS.filter((t) => t !== tab)) {
      await expect(page.getByTestId(`panel-${other}`)).toBeHidden();
    }
  }

  expect(errors).toEqual([]);
});

test('a direct link opens the requested tab', async ({ page }) => {
  await page.goto('/#lab');
  await expect(page.getByTestId('panel-lab')).toBeVisible();
  await expect(page.getByTestId('panel-overview')).toBeHidden();
});

test('an unknown hash falls back to the overview', async ({ page }) => {
  await page.goto('/#does-not-exist');
  await expect(page.getByTestId('panel-overview')).toBeVisible();
  await expect(page.getByTestId('tab-overview')).toHaveAttribute('aria-selected', 'true');
});

test('the page does not scroll horizontally', async ({ page }) => {
  for (const tab of TABS) {
    await page.goto(`/#${tab}`);
    await expect(page.getByTestId(LOADED[tab])).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on #${tab}`).toBeLessThanOrEqual(0);
  }
});

test('the active tab is scrolled into view in the tab bar', async ({ page }) => {
  await page.goto('/#ai-review');
  await expect(page.getByTestId('ai-select')).toBeVisible();
  await expect(page.getByTestId('tab-ai-review')).toBeInViewport({ ratio: 1 });
});

test('every tab also opens in demo mode without console errors, with the DEMO banner', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/?demo=1');
  await expect(page.getByTestId('demo-banner')).toBeVisible();
  for (const tab of TABS) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page.getByTestId(LOADED[tab])).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the DEMO banner is hidden with real data', async ({ page }) => {
  await page.goto('/#ai-review');
  await expect(page.getByTestId('ai-select')).toBeVisible();
  await expect(page.getByTestId('demo-banner')).toBeHidden();
});
