import { expect, test } from 'playwright/test';
import { reportDomains } from '../src/data/reportDomains.js';
import { decodeReport, encodeReport, publicReport } from '../src/lib/reportSnapshot.js';
import { button, click, download, openRole, progress } from './fixtures/surveyPage.js';

const privateNote = '只用于核对的本人说明';
const storage = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const savedCount = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('argument-chain-lab:report:')).length);
test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('保存整份答卷，重测后只读查看和删除，保留新测试草稿', async ({ page }) => {
  await openRole(page, '最小政府', privateNote);
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await page.reload();
  await expect(button(page, '已保存')).toBeVisible();
  expect(await savedCount(page)).toBe(1);
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新测试');
  await click(page, '不支持');
  await page.locator('.question-tools summary').click();
  await page.locator('textarea').fill('新草稿');
  const before = await progress(page);
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.branch-result h2')).toHaveText('自由意志主义');
  await expect(page.locator('.branch-result input:enabled')).toHaveCount(0);
  await expect(button(page, '修改回答')).toHaveCount(0);
  await expect(button(page, '重新测试')).toHaveCount(0);
  await expect(button(page, '保存报告')).toHaveCount(0);
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.getByRole('searchbox').fill(privateNote);
  await expect(page.locator('.branch-record')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await click(page, '返回本地数据');
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: /^删除.*报告$/ }).click();
  expect(await savedCount(page)).toBe(1);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /^删除.*报告$/ }).click();
  expect(await savedCount(page)).toBe(0);
  await click(page, '关闭');
  await expect(page.locator('textarea')).toHaveValue('新草稿');
  expect(await progress(page)).toEqual(before);
});

test('核对后重新评分，旧存档和当前答卷分别保留', async ({ page }) => {
  await openRole(page, '最小政府');
  await click(page, '保存报告');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.locator('.branch-record').filter({ hasText: '当地日用品供应稳定' }).getByRole('button', { name: '修改回答' }).click();
  await click(page, '不确定');
  page.once('dialog', action => action.accept());
  await click(page, '保存修改');
  await expect(button(page, '保存报告')).toBeVisible();
  await expect(page.locator('.branch-result')).not.toContainText('自由意志主义');
  await click(page, '保存报告');
  await page.reload();
  await click(page, '已保存');
  await expect(page.locator('.saved-report')).toHaveCount(2);
  await page.locator('.saved-report').last().click();
  await expect(page.locator('.branch-result h2')).toHaveText('自由意志主义');
  await click(page, '返回本地数据');
  await click(page, '关闭');
  await expect(page.locator('.branch-result')).not.toContainText('自由意志主义');
});

test('分享整份报告，选中议题不改变摘要，预览、下载和收件人图片相同', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 320, height: 680 });
  const session = await openRole(page, '最小政府', privateNote);
  const card = publicReport(session);
  expect(card.fields).toHaveLength(6);
  expect(card.fields[2].map(item => item.text)).toEqual(['市场竞争', '股东决定', '不以税收缩小差距']);
  expect(card.chart).toHaveLength(12);
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.getByRole('searchbox').fill(privateNote);
  await page.keyboard.press('Escape');
  await click(page, '分享报告');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(dialog.locator('img')).toHaveCount(1);
  await expect(dialog.locator('img')).toHaveAttribute('alt', /^自由意志主义/);
  for (const { text } of card.fields.flat()) expect(await dialog.locator('img').getAttribute('alt')).toContain(text);
  const preview = () => dialog.locator('img').evaluate(async img => Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
  const initialPreview = Buffer.from(await preview());
  await page.keyboard.press('Escape');
  await page.locator('.wheel-label').first().click();
  await expect(page.locator('.wheel-topics')).toBeVisible();
  await click(page, '分享报告');
  expect(Buffer.from(await preview()).equals(initialPreview)).toBe(true);
  await expect(dialog).not.toContainText(privateNote);
  await click(page, '复制链接');
  await expect(page.locator('.share-status')).toHaveText('已复制分享链接');
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(decodeReport(url.hash)).toEqual(card);
  expect(JSON.parse(Buffer.from(url.hash.split('.')[1], 'base64url').toString())).toEqual([card.headline, card.idea, card.fields, card.chart]);
  expect(JSON.stringify(card)).not.toContain(privateNote);
  for (const [width, height] of [[320, 568], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  }
  const image = await download(page, button(page, '保存图片'));
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 1500]);
  expect(image.equals(initialPreview)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(button(page, '分享报告')).toBeFocused();
  await page.goto(url.href);
  await expect(page.locator('.shared-idea')).toHaveText(card.idea);
  await expect(page.locator('.shared-claims dt')).toHaveText(reportDomains.map(domain => domain.title));
  await expect(page.locator('.shared-claims dd')).toHaveText(card.fields.map(row => row.map(item => item.text).join('')));
  const chart = page.locator('.shared-chart canvas');
  const count = card.chart.flat().reduce((total, n) => total + n, 0);
  await expect(chart).toHaveAccessibleName(new RegExp('议题覆盖 ' + count + ' / 84'));
  for (const [width, height] of [[1280, 720], [390, 844], [320, 568], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await expect(chart).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.shared-claims')).toBeInViewport({ ratio: 1 });
    await expect(button(page, '保存图片')).toBeInViewport({ ratio: 1 });
  }
  expect((await download(page, button(page, '保存图片'))).equals(image)).toBe(true);
});

test('分享链接和无效链接都能进入收件人自己的答卷', async ({ page }) => {
  const session = await openRole(page, '主张专家考核的工程师', privateNote);
  const card = publicReport(session);
  const hash = encodeReport(card);
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新测试');
  await click(page, '不支持');
  await page.locator('.question-tools summary').click();
  await page.locator('textarea').fill('各自决定');
  const before = await storage(page);
  await page.goto('/#report=1.abc');
  await expect(page.locator('.invalid-report')).toBeVisible();
  await page.goto('/' + hash);
  await expect(page.locator('.shared-report h1')).toHaveAccessibleName(card.headline);
  await expect(page.locator('.shared-idea')).toHaveText(card.idea);
  await expect(page.locator('body')).not.toContainText(privateNote);
  await expect(page.locator('details, .report-wheel, .branch-record, .survey-data')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.invalid-report')).toBeVisible();
  await page.goForward();
  await expect(page.locator('.shared-report')).toBeVisible();
  await page.reload();
  expect(await storage(page)).toEqual(before);
  for (const link of [hash, '#report']) {
    await page.goto('/' + link);
    await click(page, '我也来测');
    await expect(page.locator('#proposition')).toContainText('各地自行处理');
    await expect(page.locator('textarea')).toHaveValue('各自决定');
    expect(await storage(page)).toEqual(before);
  }
});
