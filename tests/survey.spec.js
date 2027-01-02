import { expect, test } from 'playwright/test';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';
import { emptySession, submit } from '../src/lib/adaptive/session.js';
import { replies, schedule } from '../src/lib/adaptive/engine.js';
import { button, click, download, progress, restore } from './fixtures/surveyPage.js';

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

const opening = schedule({}).current;
for (const [reply, answer] of Object.entries(replies)) {
  test('首题选择「' + answer + '」后自动进入并恢复对应问题', async ({ page }) => {
    await page.goto('/');
    await click(page, '开始测试');
    await expect(page.locator('#proposition')).toHaveText(opening.statement);
    await expect(page.locator('.branch-question')).toHaveCount(1);
    await expect(page.locator('.vote-options button')).toHaveCount(3);
    await expect(page.locator('input[type=checkbox], input[type=radio], [aria-pressed=true]')).toHaveCount(0);
    for (const label of Object.values(replies)) await expect(button(page, label)).toBeVisible();
    const bar = page.getByRole('progressbar', { name: '本轮预计进度' });
    await expect(bar).toHaveJSProperty('value', 0);
    const next = submit(emptySession(), reply);
    const expected = schedule(next.answers).current.statement;
    await click(page, answer);
    await expect(page.locator('#proposition')).toHaveText(expected);
    await page.reload();
    await expect(page.locator('#proposition')).toHaveText(expected);
    await expect(bar).toHaveJSProperty('value', 1);
    expect((await progress(page)).adaptive).toEqual(next);
    await click(page, '答题卡');
    const sheet = page.getByRole('dialog', { name: '答题卡' });
    await expect(sheet.locator('.chosen')).toHaveText(answer);
    await expect(sheet.locator('#review-scene')).toHaveText(opening.statement);
    await click(page, '关闭答题卡');
    await expect(page.locator('#proposition')).toHaveText(expected);
    await click(page, '先看结果');
    await expect(page.locator('.branch-record strong')).toBeHidden();
    await expect(page.locator('#match-details')).toBeHidden();
    await page.getByRole('button', { name: '查看原答', exact: true }).click();
    await expect(page.locator('.branch-record strong')).toHaveText(answer);
    await page.keyboard.press('Escape');
    await click(page, '继续答题');
    await expect(page.locator('#proposition')).toHaveText(expected);
  });
}

test('访谈页继续当前测试，单独下载过往记录', async ({ page }) => {
  const adaptive = submit({ ...emptySession(), draft: '协商分工' }, 'no');
  const past = { storageVersion: 10, view: 'survey', survey: { phase: 'initial', answers: { power: { choice: 'b', note: '单独归档' } } } };
  const pastKey = 'argument-chain-lab:progress:v10';
  await page.goto('/');
  await page.evaluate(({ past, pastKey }) => localStorage.setItem(pastKey, JSON.stringify(past)), { past, pastKey });
  await restore(page, { storageVersion: 11, view: 'landing', adaptive });
  await expect(page.locator('main button')).toHaveText(['继续测试', '访谈 Skill', '完整方法论']);
  await click(page, '访谈 Skill');
  await click(page, '继续测试');
  await expect(page.locator('#proposition')).toHaveText(schedule(adaptive.answers).current.statement);
  await page.reload();
  expect((await progress(page)).adaptive).toEqual(adaptive);
  await click(page, '本地数据');
  const current = JSON.parse(await download(page, button(page, '下载本地进度')));
  expect(current.progress).toEqual({ storageVersion: 11, view: 'adaptive', adaptive });
  const history = JSON.parse(await download(page, button(page, '下载归档记录')));
  expect(history).toEqual({ [pastKey]: past });
});

for (const record of ['数据截断{', { storageVersion: 11, view: 'adaptive', adaptive: { ...emptySession(), answers: { broken: [] } } }]) {
  test('无法续答时保留归档并允许重新开始 · ' + typeof record, async ({ page }) => {
    await restore(page, record);
    await click(page, '开始测试');
    await expect(page.locator('#proposition')).toHaveText(opening.statement);
    await click(page, '本地数据');
    await expect(button(page, '下载本地进度')).toBeDisabled();
    const archive = JSON.parse(await download(page, button(page, '下载归档记录')));
    expect(archive[STORAGE_KEY]).toEqual(record);
  });
}
