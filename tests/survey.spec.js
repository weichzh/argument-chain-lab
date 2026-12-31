import { expect, test } from 'playwright/test';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';
import { emptySession, submit } from '../src/lib/adaptive/session.js';
import { allowed, preview, schedule } from '../src/lib/adaptive/engine.js';
import { button, click, download, progress, restore } from './fixtures/surveyPage.js';

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

const opening = schedule({}).batch[0];
for (const key of allowed(opening)) {
  const extra = preview({}, opening, key)?.type === 'optional';
  for (const more of extra ? [false, true] : [false]) {
    const answer = opening.choices[key].text;
    test('首题选择「' + answer + '」' + (more ? '并申请追问' : '') + '后恢复对应问题', async ({ page }) => {
      await page.goto('/');
      await click(page, '开始测试');
      await expect(button(page, '提交并继续')).toBeDisabled();
      await page.getByRole('radio', { name: answer }).check();
      await expect(page.locator('.branch-extra')).toHaveCount(Number(extra));
      if (more) await page.locator('.branch-extra input').check();
      const before = emptySession();
      before.drafts.power = { key, more, note: '' };
      const next = submit(before, [opening]);
      const questions = schedule(next.answers).batch.map(item => item.q);
      await click(page, '提交并继续');
      await expect(page.locator('.branch-question h2')).toHaveText(questions);
      await page.reload();
      await expect(page.locator('.branch-question h2')).toHaveText(questions);
      expect((await progress(page)).adaptive).toEqual(next);
      await click(page, '答题卡');
      await expect(page.locator('.branch-record')).toContainText(answer);
      await click(page, '继续答题');
      await expect(page.locator('.branch-question h2')).toHaveText(questions);
    });
  }
}

test('双入口时期的两份进度分别用于续答和归档，访谈页只续答当前测试', async ({ page }) => {
  const before = emptySession();
  before.drafts.power = { key: 'C', note: '协商分工', more: false };
  const adaptive = submit(before, [opening]);
  const survey = { phase: 'initial', answers: { power: { choice: 'b', note: '单独归档' } } };
  await restore(page, { storageVersion: 10, view: 'survey', survey, adaptive });
  await expect(page.locator('main button')).toHaveText(['继续测试', '访谈 Skill', '完整方法论']);
  await click(page, '访谈 Skill');
  await click(page, '继续测试');
  await expect(page.locator('.branch-question h2')).toHaveText('不设常设全国政府时，各地怎样处理公共事务？');
  await page.reload();
  expect((await progress(page)).adaptive).toEqual(adaptive);
  await click(page, '本地数据');
  const current = JSON.parse(await download(page, button(page, '下载本地进度')));
  expect(current.progress).toEqual({ storageVersion: 10, view: 'adaptive', adaptive });
  const history = JSON.parse(await download(page, button(page, '下载归档记录')));
  expect(history[STORAGE_KEY].survey).toEqual(survey);
  expect(history[STORAGE_KEY].adaptive).toBeUndefined();
});

for (const record of ['数据截断{', { storageVersion: 10, view: 'adaptive', adaptive: { ...emptySession(), answers: { broken: [] } } }]) {
  test('无法续答时保留归档并允许重新开始 · ' + typeof record, async ({ page }) => {
    await restore(page, record);
    await click(page, '开始测试');
    await expect(page.locator('.branch-question h2')).toHaveText(opening.q);
    await click(page, '本地数据');
    await expect(button(page, '下载本地进度')).toBeDisabled();
    const archive = JSON.parse(await download(page, button(page, '下载归档记录')));
    expect(archive[STORAGE_KEY]).toEqual(record);
  });
}
