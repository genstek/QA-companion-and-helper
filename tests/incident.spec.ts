import { test, expect, type Page } from '@playwright/test';
import { readRepoJson } from './helpers';

const incident = readRepoJson<{ presets: { id: string }[]; observed: { failureRatePct: number } }>('data/incident.json');
const gng = readRepoJson<{ conditions: { id: string; required: boolean }[] }>('data/go-no-go.json');

async function rate(page: Page) {
  return parseFloat((await page.getByTestId('sim-failure-rate').textContent())!);
}

test.describe('Incident lab', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#incident');
    await expect(page.getByTestId('sim-failure-rate')).toHaveText(/%$/);
  });

  test('the production preset reproduces about 30% lost uploads and a CrashLoopBackOff-like restart count', async ({ page }) => {
    const r = await rate(page);
    expect(r).toBeGreaterThan(incident.observed.failureRatePct - 5);
    expect(r).toBeLessThan(incident.observed.failureRatePct + 5);
    const restarts = Number(await page.getByTestId('sim-restarts').textContent());
    expect(restarts).toBeGreaterThanOrEqual(8);
    expect(restarts).toBeLessThanOrEqual(25);
    await expect(page.getByTestId('sim-pods').locator('tbody tr')).toHaveCount(2);
    await expect(page.getByTestId('sim-preset-production')).toHaveAttribute('aria-pressed', 'true');
  });

  test('QA (one healthy replica) cannot reproduce it; crashes alone explain almost nothing; a retry fixes it', async ({ page }) => {
    await page.getByTestId('sim-preset-qa').click();
    expect(await rate(page)).toBe(0);
    await expect(page.getByTestId('sim-pods').locator('tbody tr')).toHaveCount(1);

    await page.getByTestId('sim-preset-crash-only').click();
    expect(await rate(page)).toBeLessThan(1);

    await page.getByTestId('sim-preset-fix-retry').click();
    expect(await rate(page)).toBeLessThan(1);
    await expect(page.getByTestId('sim-retry')).toBeChecked();
  });

  test('changing a parameter re-runs the simulation and clears the preset highlight', async ({ page }) => {
    await page.getByTestId('sim-failWhileReadyPct').fill('100');
    expect(await rate(page)).toBeGreaterThan(40);
    await expect(page.getByTestId('sim-preset-production')).toHaveAttribute('aria-pressed', 'false');
  });

  test('the simulator is deterministic for the same seed', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const m = await import('/assets/incident-sim.js');
      return [m.simulate({}).failed, m.simulate({}).failed, m.backoffSeconds(1), m.backoffSeconds(10)];
    });
    expect(result[0]).toBe(result[1]);
    expect(result[2]).toBe(10);
    expect(result[3]).toBe(300);
  });

  test('log triage flags the sample request from the assignment', async ({ page }) => {
    await expect(page.getByTestId('triage-row-a1b2c3')).toHaveAttribute('data-outcome', 'NO_ACK');
    await expect(page.getByTestId('triage-summary')).toContainText('1 request(s), 1 without acknowledgement');
    await page.getByTestId('triage-input').fill(
      '2026-06-10 10:00:00 INFO [doc-processing] Received upload request id=ok1\n' +
      '2026-06-10 10:00:06 INFO [doc-processing] Acknowledgement received from Item Service id=ok1');
    await expect(page.getByTestId('triage-row-ok1')).toHaveAttribute('data-outcome', 'ACK');
  });

  test('reconcile finds the uploads with a result but no item', async ({ page }) => {
    await expect(page.getByTestId('reconcile-orphan-count')).toHaveText('3');
    await expect(page.getByTestId('reconcile-rate')).toHaveText('30%');
    await expect(page.getByTestId('reconcile-orphans')).toContainText('r-0008');
  });

  test('Go/No-Go is GO only when every required condition is checked', async ({ page }) => {
    await expect(page.getByTestId('gng-verdict')).toHaveText('NO-GO');
    const required = gng.conditions.filter((c) => c.required);
    for (const c of required.slice(0, -1)) await page.getByTestId(`gng-${c.id}`).check();
    await expect(page.getByTestId('gng-verdict')).toHaveText('NO-GO');
    await page.getByTestId(`gng-${required[required.length - 1].id}`).check();
    await expect(page.getByTestId('gng-verdict')).toHaveText('GO');

    await page.getByTestId('gng-field-lost').fill('412');
    await expect(page.getByTestId('gng-message')).toContainText('412 lost uploads');
    await expect(page.getByTestId('gng-message')).toContainText('Recommendation: GO.');
    await expect(page.getByTestId('gng-message')).toContainText('Gennady, QA');
  });
});
