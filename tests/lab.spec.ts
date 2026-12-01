import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readRepoJson, zipEntries } from './helpers';

type Case = { id: string; sizes: number[]; kinds?: string[]; expected: Record<string, boolean[]> };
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

  test('defaults to assumption A2 and the TC-05 tc05_over dataset', async ({ page }) => {
    await expect(page.getByTestId('lab-preset')).toHaveValue('tc05-over');
    await expect(page.getByTestId('lab-unit-decimal')).toBeChecked();
    await expect(page.getByTestId('lab-policy-stop')).toBeChecked();
    await expect(page.getByTestId('lab-inclusive')).toBeChecked();
    for (const n of [1, 2, 3, 4]) await expect(page.getByTestId(`lab-row-${n}`)).toHaveAttribute('data-status', 'processed');
    await expect(page.getByTestId('lab-row-5')).toHaveAttribute('data-status', 'dropped');
    await expect(page.getByTestId('lab-row-6')).toHaveAttribute('data-status', 'dropped');
    await expect(page.getByTestId('lab-summary')).toContainText('4 of 6 images processed');
    await expect(page.getByTestId('lab-summary')).toContainText('54,000,000');
  });

  test('the TC-05 boundary files give the results the document expects', async ({ page }) => {
    const expectations: Record<string, string> = {
      'tc05-below': '2 of 2', 'tc05-exact': '2 of 2', 'tc05-above': '1 of 2', 'tc05-single': '0 of 1', 'tc05-doc': '2 of 2',
    };
    for (const [id, kept] of Object.entries(expectations)) {
      await page.getByTestId('lab-preset').selectOption(id);
      await expect(page.getByTestId('lab-summary')).toContainText(`${kept} images processed`);
    }
    await page.getByTestId('lab-preset').selectOption('tc05-above');
    await page.getByTestId('lab-unit-binary').check();
    await expect(page.getByTestId('lab-summary')).toContainText('2 of 2 images processed'); // MiB keeps both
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

test.describe('50 MB lab downloads', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#lab');
    await expect(page.getByTestId('lab-table')).toBeVisible();
  });

  test('the DOCX holds every image, uncompressed, with the exact sizes of the dataset', async ({ page }) => {
    const c = cases.cases.find((x) => x.id === 'boundary-above')!;
    await page.getByTestId('lab-preset').selectOption(c.id);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('lab-download-docx').click()]);
    expect(download.suggestedFilename()).toBe(`${c.id}.docx`);
    const entries = zipEntries(readFileSync((await download.path())!));
    const media = entries.filter((e) => e.name.startsWith('word/media/'));
    expect(media.map((e) => e.size)).toEqual(c.sizes);
    expect(media.every((e) => e.method === 0)).toBe(true);
    expect(media.reduce((s, e) => s + e.size, 0)).toBe(52_428_801);
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels']) {
      expect(entries.map((e) => e.name)).toContain(part);
    }
  });

  test('images zip and manifest match the dataset, including damaged images', async ({ page }) => {
    const c = cases.cases.find((x) => x.id === 'damaged-images')!;
    await page.getByTestId('lab-preset').selectOption(c.id);
    const [zip] = await Promise.all([page.waitForEvent('download'), page.getByTestId('lab-download-zip').click()]);
    const buf = readFileSync((await zip.path())!);
    expect(zipEntries(buf).map((e) => e.size)).toEqual(c.sizes);

    const [man] = await Promise.all([page.waitForEvent('download'), page.getByTestId('lab-download-manifest').click()]);
    const manifest = JSON.parse(readFileSync((await man.path())!, 'utf-8'));
    expect(manifest.total_bytes).toBe(c.sizes.reduce((a, b) => a + b, 0));
    expect(manifest.images.map((i: any) => i.kind)).toEqual(c.kinds);
  });

  test('generated PNGs are valid: signature, chunk CRCs and exact size', async ({ page }) => {
    const ok = await page.evaluate(async () => {
      const fx = await import('/assets/fixtures.js');
      const png = fx.makePng(100_000, 'teal', 3);
      const sig = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => png[i] === b);
      let pos = 8; let crcOk = true; const types: string[] = [];
      while (pos < png.length) {
        const len = (png[pos] << 24 | png[pos + 1] << 16 | png[pos + 2] << 8 | png[pos + 3]) >>> 0;
        const type = png.slice(pos + 4, pos + 8);
        const data = png.slice(pos + 8, pos + 8 + len);
        const crc = (png[pos + 8 + len] << 24 | png[pos + 9 + len] << 16 | png[pos + 10 + len] << 8 | png[pos + 11 + len]) >>> 0;
        if (fx.crc32(type, data) !== crc) crcOk = false;
        types.push(String.fromCharCode(...type));
        pos += 12 + len;
      }
      let tooSmall = '';
      try { fx.makePng(10); } catch (e) { tooSmall = (e as Error).message; }
      return { size: png.length, sig, crcOk, types, tooSmall };
    });
    expect(ok.size).toBe(100_000);
    expect(ok.sig).toBe(true);
    expect(ok.crcOk).toBe(true);
    expect(ok.types).toEqual(['IHDR', 'qaPd', 'IDAT', 'IEND']);
    expect(ok.tooSmall).toContain('below the minimum PNG size');
  });
});
