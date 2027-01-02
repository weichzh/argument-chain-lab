import { button, click, download, openRole } from './fixtures/surveyPage.js';
import { test, expect } from 'playwright/test';

test.skip(process.env.VITE_RESEARCH_ORIGIN !== 'http://127.0.0.1:8793', '需要本地研究服务');

const url = 'http://127.0.0.1:8793/v1/responses';
const headers = { Origin: 'http://127.0.0.1:4173' };
const agreement = '我同意将这份答卷用于研究';

test('明确授权后提交，重试去重，撤回后阻止重放', async ({ page, request }) => {
  const calls = [];
  page.on('request', req => { if (req.url() === url) calls.push(req); });
  await page.goto('/');
  await click(page, '开始测试');
  for (let i = 0; i < 3; i++) await click(page, '不支持');
  await click(page, '自愿贡献研究答卷');
  await expect(page.getByText('提交 3 道题的回答')).toBeVisible();
  await expect(button(page, '提交研究答卷')).toBeDisabled();
  await click(page, '符合');
  await click(page, '符合');
  await click(page, '核对内容');
  const receipt = (await download(page, button(page, '下载撤回凭证'))).toString();
  await click(page, '返回');
  expect(calls).toHaveLength(0);
  await page.getByLabel(agreement).check();
  await click(page, '提交研究答卷');
  await expect(page.getByText('研究答卷已提交。')).toBeVisible();
  expect((await download(page, button(page, '下载撤回凭证'))).toString()).toBe(receipt);
  const body = calls[0].postDataJSON();
  expect(body.receipt).toBe(receipt);
  expect(body.data.rating).toBeNull();
  expect(body.data.answers).toHaveLength(3);
  expect(body.data.answers[0]).toEqual({ key: 'power/central', reply: 'no' });
  const post = async data => (await request.post(url, { headers, data })).status();
  expect(await post(body)).toBe(204);
  expect(await post({ ...body, data: { ...body.data, draft: '草稿' } })).toBe(422);
  expect((await request.post(url, { data: body })).status()).toBe(403);
  await click(page, '关闭自愿贡献研究答卷');
  await click(page, '本地数据');
  await page.getByLabel('撤回凭证', { exact: true }).fill(receipt);
  await click(page, '确认撤回');
  await expect(page.getByText(/若凭证对应有效答卷/)).toBeVisible();
  expect(await post(body)).toBe(409);
});

test('补充说明单独授权，变更内容后重新确认，逐题核对和下载与实际提交一致', async ({ page }) => {
  const note = '这段文字需要另行授权';
  await openRole(page, '最小政府', note);
  await click(page, '自愿贡献研究答卷');
  const area = page.getByRole('dialog');
  const preview = async () => JSON.parse(await download(page, button(page, '下载提交数据')));
  await click(page, '核对内容');
  await expect(area).not.toContainText(note);
  expect((await preview()).answers[0]).not.toHaveProperty('note');
  await page.keyboard.press('Escape');
  const consent = area.getByLabel(agreement);
  await consent.check();
  await area.getByLabel('一并提交 1 条补充说明').check();
  await expect(consent).not.toBeChecked();
  await consent.check();
  await click(page, '漏了条件');
  await expect(consent).not.toBeChecked();
  await click(page, '核对内容');
  await expect(area).toContainText(note);
  const expected = await preview();
  await click(page, '返回');
  await expect(button(page, '漏了条件')).toHaveAttribute('aria-pressed', 'true');
  await consent.check();
  const pending = page.waitForRequest(req => req.url() === url && req.method() === 'POST');
  await click(page, '提交研究答卷');
  const { data, receipt } = (await pending).postDataJSON();
  expect(data).toEqual(expected);
  expect(data.rating).toBe('遗漏条件');
  expect(data.answers[0].note).toBe(note);
  await expect(area.getByText('研究答卷已提交。')).toBeVisible();
  const response = await page.request.delete(url, { headers, data: { receipt } });
  expect(response.status()).toBe(204);
});

test('断网时可保存凭证，恢复连接后用同一份答卷重试', async ({ page, context }) => {
  await openRole(page, '最小政府');
  await click(page, '自愿贡献研究答卷');
  await page.getByLabel(agreement).check();
  await context.setOffline(true);
  const attempt = () => page.waitForRequest(req => req.url() === url && req.method() === 'POST');
  const pending = attempt();
  await click(page, '提交研究答卷');
  await expect(page.getByText(/未能确认提交/)).toBeVisible();
  const first = (await pending).postDataJSON();
  expect((await download(page, button(page, '下载撤回凭证'))).toString()).toBe(first.receipt);
  await context.setOffline(false);
  const retry = attempt();
  await click(page, '重试提交');
  expect((await retry).postDataJSON()).toEqual(first);
  await expect(page.getByText('研究答卷已提交。')).toBeVisible();
  const response = await page.request.delete(url, { headers, data: { receipt: first.receipt } });
  expect(response.status()).toBe(204);
});

test('研究授权单屏显示，逐题核对只需一处滚动，返回后保留选择', async ({ page }) => {
  const adaptive = await openRole(page, '最小政府', '补充说明'.repeat(90));
  const area = page.getByRole('dialog');
  const scrolling = () => area.evaluate(dialog => [dialog, ...dialog.querySelectorAll('*')].filter(node =>
    ['auto', 'scroll'].includes(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight)
    .map(node => node.tagName));
  for (const [width, height] of [[2000, 955], [1280, 720], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await click(page, '自愿贡献研究答卷');
    await expect(area.locator('details, pre, code, select, ol')).toHaveCount(0);
    await expect(area).not.toContainText(/Cloudflare|IP 地址|版本/);
    await expect(area).toContainText('90 天');
    await expect(button(page, '提交研究答卷')).toBeInViewport({ ratio: 1 });
    expect(await scrolling()).toEqual([]);
    await click(page, '隐私说明');
    await expect(area).toContainText('IP 地址');
    await expect(area).toContainText('如何撤回');
    await click(page, '返回');
    await area.getByLabel('一并提交 1 条补充说明').check();
    await click(page, '核对内容');
    await expect(area).not.toContainText(/Cloudflare|IP 地址|版本/);
    await expect(area.locator('li')).toHaveCount(Object.keys(adaptive.answers).length);
    expect(await scrolling()).toEqual(['OL']);
    await area.locator('li').last().scrollIntoViewIfNeeded();
    await expect(button(page, '返回')).toBeInViewport();
    await expect(button(page, '下载撤回凭证')).toBeInViewport();
    expect(await area.evaluate(dialog => dialog.scrollWidth - dialog.clientWidth)).toBe(0);
    await click(page, '返回');
    await expect(area.getByLabel('一并提交 1 条补充说明')).toBeChecked();
    await expect(area.getByLabel(agreement)).not.toBeChecked();
    await area.getByLabel(agreement).check();
    await page.keyboard.press('Escape');
    await expect(button(page, '自愿贡献研究答卷')).toBeFocused();
  }
});
