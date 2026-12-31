import { expect, test } from 'playwright/test';
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };
import { replayAdaptive } from './fixtures/replayAdaptive.js';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';

const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const progress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('分支问卷按制度切换，草稿与原测试分别保存，改答后移除失效追问', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await click(page, '开始测试');
  await click(page, '回到首页');
  const original = (await progress(page)).survey;
  await click(page, '分支问卷');
  await page.getByLabel('不设常设全国政府', { exact: true }).check();
  await page.locator('textarea').fill('各地区协商');
  await page.reload();
  await expect(page.locator('textarea')).toHaveValue('各地区协商');
  await click(page, '提交并继续');
  await expect(page.locator('h2')).toHaveText('不设常设全国政府时，各地怎样处理公共事务？');
  await click(page, '撤销提交');
  await expect(page.locator('textarea')).toHaveValue('各地区协商');
  await click(page, '提交并继续');
  await page.getByRole('radio').first().check();
  await click(page, '提交并继续');
  await click(page, '答题卡');
  await expect(page.locator('.branch-record')).toHaveCount(2);
  await page.getByText('修改回答', { exact: true }).first().click();
  await page.getByLabel('全国政府常设，可以不经定期选举留任').check();
  await page.getByRole('checkbox', { name: /由谁决定政府留任/ }).check();
  await click(page, '保存修改');
  await expect(page.locator('h2').first()).toHaveText('不要求定期选举时，全国政府能否继续执政，通常由谁决定？');
  await page.reload();
  const saved = await progress(page);
  expect(saved.survey).toEqual(original);
  expect(saved.adaptive.answers.power).toHaveLength(1);
  expect(saved.adaptive.notes).toEqual({ 'power:0': '各地区协商' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await click(page, '回到首页');
  await click(page, '回到分支问卷');
  await click(page, '本地数据');
  await click(page, '清除本地数据');
  await click(page, '确认清除本地数据');
  await expect(page.getByRole('button', { name: '分支问卷', exact: true })).toBeVisible();
  expect((await progress(page)).adaptive).toBeUndefined();
});

test('逐批完成分支问卷，刷新后可下载和重新开始', async ({ page }) => {
  await page.goto('/');
  await click(page, '分支问卷');
  for (let i = 0; i < 100; i++) {
    const sections = page.locator('.branch-question');
    if (!await sections.count()) break;
    await sections.evaluateAll(items => items.forEach(el => el.querySelector('input[type=radio]').click()));
    await click(page, '提交并继续');
  }
  await expect(page.locator('h1')).toHaveText('我的答卷');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('我的答卷');
  const download = page.waitForEvent('download');
  await click(page, '下载答卷');
  const file = await download;
  const stream = await file.createReadStream();
  const data = JSON.parse(Buffer.concat(await stream.toArray()).toString());
  expect(data.answers.length).toBe(await page.locator('.branch-record').count());
  expect(data.score.sources.length).toBeGreaterThan(0);
  expect(data.score.fields).toHaveLength(6);
  expect(data.answers[0].question).toBe('你主张怎样安排全国政府？');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新开始分支问卷');
  await expect(page.locator('h2')).toHaveText('你主张怎样安排全国政府？');
});

test('答题卡核对真实选择，刷新保留依据，改答撤销旧评分', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await click(page, '分支问卷');
  await page.getByRole('radio').first().check();
  await click(page, '提交并继续');
  await click(page, '答题卡');
  const result = page.getByRole('region', { name: '意识形态匹配' });
  await expect(result).toContainText('1 个可比较');
  await result.getByText('政治制度 · 1 项').click();
  await result.getByLabel('必须定期由选民投票决定', { exact: true }).check();
  await expect(result).toContainText('1 个通过情境核对');
  await page.reload();
  await click(page, '答题卡');
  await expect(result).toContainText('1 个通过情境核对');
  await result.getByText('政治制度 · 1 项').click();
  await result.getByLabel('可以不经定期选举留任', { exact: true }).check();
  await expect(result).toContainText('分情形');
  await click(page, '修改回答');
  await page.getByLabel('不设常设全国政府', { exact: true }).check();
  await click(page, '保存修改');
  await click(page, '答题卡');
  await expect(result).toContainText('0 个可比较');
  await expect(result).not.toContainText('定期举行选举');
  expect((await progress(page)).adaptive.checks.power).toBeUndefined();
});

test('自愿结社追问随改答更新匹配，刷新后仅保留有效回答', async ({ page }) => {
  await page.goto('/');
  await click(page, '分支问卷');
  await page.getByLabel('不设常设全国政府', { exact: true }).check();
  await click(page, '提交并继续');
  await click(page, '答题卡');
  const group = page.locator('.branch-special summary').first();
  await group.click();
  const choices = index => page.locator('input[name="special-selfRule-' + index + '"]');
  for (const index of [0, 1, 2, 3]) await choices(index).first().check();
  const result = page.locator('.branch-result');
  await expect(result).toContainText('无政府共产主义');
  await choices(3).nth(1).check();
  await expect(result).toContainText('无政府资本主义');
  await page.reload();
  await click(page, '答题卡');
  await expect(result).toContainText('无政府资本主义');
  await group.click();
  await choices(0).nth(1).check();
  await expect(choices(1)).toHaveCount(0);
  await expect(result).not.toContainText('无政府资本主义');
  expect((await progress(page)).adaptive.special.selfRule).toHaveLength(1);
});

async function openRole(page, name) {
  await page.goto('/');
  const adaptive = replayAdaptive(roles.find(role => role.name === name));
  await page.evaluate(({ key, adaptive }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'adaptive', survey: null, adaptive }));
  }, { key: STORAGE_KEY, adaptive });
  await page.reload();
  await expect(page.locator('h1')).toHaveText('我的答卷');
}

test('混合立场保留不同领域的核对依据，公交和一般市场分别判断', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openRole(page, '支持传统家庭与普遍福利的乡镇医生');
  const result = page.locator('.branch-result');
  await expect(result.locator('h2')).toHaveText('暂未确定整体流派');
  const summary = result.locator('.branch-references summary').first();
  for (const name of ['社会保守主义', '自由民主主义', '普惠型福利']) await expect(summary).toContainText(name);
  await summary.click();
  await expect(result.locator('.branch-references')).toContainText('存在分歧');
  await result.locator('summary').filter({ hasText: /^经济制度/ }).click();
  const policy = result.locator('input[name="verify-market:policy"]');
  await expect(policy.nth(1)).toBeChecked();
  await expect(result.getByText('以公共机构经营为主', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('修改一般市场主张立即撤回对应确认和失效的税收追问', async ({ page }) => {
  await openRole(page, '最小政府');
  const result = page.locator('.branch-result');
  await expect(result.locator('h2')).toHaveText('自由意志主义');
  await result.locator('summary').filter({ hasText: /^经济制度/ }).click();
  await result.locator('input[name="verify-market:policy"]').first().check();
  await expect(result.locator('input[name="verify-market:context"]:checked')).toHaveCount(0);
  await expect(result).not.toContainText('自由意志主义');
  await page.reload();
  const saved = (await progress(page)).adaptive;
  expect(saved.checks['market:policy']).toBe('a');
  expect(saved.checks['market:context']).toBeUndefined();
  expect(saved.special.minimum).toBeUndefined();
  await expect(result).not.toContainText('自由意志主义');
});
