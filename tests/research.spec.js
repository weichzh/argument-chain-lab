import { openRole } from './fixtures/surveyPage.js';
import { test, expect } from 'playwright/test';

test.skip(process.env.VITE_RESEARCH_ORIGIN !== 'http://127.0.0.1:8793', '需要本地研究服务');

test('明确授权后提交，重试去重，撤回后阻止重放', async ({ page, request }) => {
  const url = 'http://127.0.0.1:8793/v1/responses';
  const calls = [];
  page.on('request', req => { if (req.url() === url) calls.push(req); });
  await page.goto('/');
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await click('开始测试');
  for (let i = 0; i < 3; i++) await click('不支持');
  await page.getByText('自愿贡献研究答卷').click();
  const receipt = await page.locator('.research code').innerText();
  await expect(page.getByText('提交研究答卷', { exact: true })).toBeDisabled();
  expect(calls).toHaveLength(0);
  await page.getByLabel('我同意提交以上内容用于项目研究').check();
  await click('提交研究答卷');
  await expect(page.getByText('研究答卷已提交。')).toBeVisible();
  const body = calls[0].postDataJSON();
  expect(body.data.answers).toHaveLength(3);
  expect(body.data.answers[0]).toEqual({ key: 'power/central', reply: 'no' });
  const headers = { Origin: 'http://127.0.0.1:4173' };
  const post = async data => (await request.post(url, { headers, data })).status();
  expect(await post(body)).toBe(204);
  expect(await post({ ...body, data: { ...body.data, draft: '草稿' } })).toBe(422);
  expect((await request.post(url, { data: body })).status()).toBe(403);
  await click('关闭自愿贡献研究答卷');
  await click('本地数据');
  await page.getByText('撤回研究答卷').click();
  await page.getByLabel('撤回凭证', { exact: true }).fill(receipt);
  await click('确认撤回');
  await expect(page.getByText(/若凭证对应有效答卷/)).toBeVisible();
  expect(await post(body)).toBe(409);
});

test('补充说明单独授权，变更内容后重新确认', async ({ page }) => {
  await openRole(page, '最小政府', '这段文字需要另行授权');
  await page.getByText('自愿贡献研究答卷').click();
  const area = page.locator('.research');
  await expect(area.locator('pre')).not.toContainText('这段文字需要另行授权');
  const consent = area.getByLabel('我同意提交以上内容用于项目研究');
  await consent.check();
  await area.getByLabel('一并提交全部补充说明').check();
  await expect(consent).not.toBeChecked();
  await expect(area.locator('pre')).toContainText('这段文字需要另行授权');
  await area.locator('select').selectOption('遗漏条件');
  await consent.check();
  const pending = page.waitForRequest(req => req.method() === 'POST');
  await area.getByText('提交研究答卷').click();
  const { data, receipt } = (await pending).postDataJSON();
  expect(data.rating).toBe('遗漏条件');
  expect(data.answers[0].note).toBe('这段文字需要另行授权');
  await expect(area.getByText('研究答卷已提交。')).toBeVisible();
  const response = await page.request.delete('http://127.0.0.1:8793/v1/responses', {
    headers: { Origin: 'http://127.0.0.1:4173' }, data: { receipt },
  });
  expect(response.status()).toBe(204);
});
