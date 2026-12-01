import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';

export const ROOT = resolve(__dirname, '..');

export function readRepoFile(path: string): string {
  return readFileSync(resolve(ROOT, path), 'utf-8');
}

export function readRepoJson<T = any>(path: string): T {
  return JSON.parse(readRepoFile(path)) as T;
}

/** Collect console errors and uncaught exceptions for the lifetime of the page. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}
