import { expect } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { STORAGE_KEY } from '../../src/lib/surveyStorage.js';
import { replayAdaptive } from './replayAdaptive.js';
import roles from './adaptive-roles.json' with { type: 'json' };

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const click = (page, name) => button(page, name).click();
export const progress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

export async function restore(page, record) {
  await page.goto('/');
  await page.locator('main').waitFor();
  await page.evaluate(({ key, record }) => {
    localStorage.setItem(key, typeof record === 'string' ? record : JSON.stringify(record));
  }, { key: STORAGE_KEY, record });
  await page.reload();
}

export async function openRole(page, name, note = '') {
  const adaptive = replayAdaptive(roles.find(role => role.name === name));
  adaptive.notes['power:0'] = note;
  await restore(page, { storageVersion: 10, view: 'adaptive', adaptive });
  await expect(page.locator('h1')).toHaveText('我的答卷');
  return adaptive;
}

export async function download(page, action) {
  const pending = page.waitForEvent('download');
  await action.click();
  const file = await pending;
  return readFile(await file.path());
}
