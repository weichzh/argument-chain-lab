import { expect, test } from 'playwright/test';
import { button, click, progress } from './fixtures/surveyPage.js';

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('多选追问切换单选，恢复草稿并撤销时保留上次提交', async ({ page }) => {
  await page.goto('/');
  await click(page, '开始测试');
  await page.getByRole('radio').first().check();
  await click(page, '提交并继续');
  for (const section of await page.locator('.branch-question').all()) await section.getByRole('radio').first().check();
  const service = page.locator('[aria-labelledby="service"]');
  await service.getByRole('radio', { name: /其他主张/ }).check();
  await click(page, '提交并继续');
  const boxes = service.getByRole('checkbox');
  await boxes.first().check();
  await boxes.nth(1).check();
  await service.getByRole('radio').first().check();
  await expect(service.locator('input[type=checkbox]:checked')).toHaveCount(0);
  await boxes.nth(1).check();
  await boxes.first().check();
  await expect(service.locator('input[type=radio]:checked')).toHaveCount(0);
  await service.locator('textarea').fill('两种情况都应保留');
  await page.reload();
  await expect(boxes.first()).toBeChecked();
  await expect(boxes.nth(1)).toBeChecked();
  for (const section of await page.locator('.branch-question:not([aria-labelledby="service"])').all()) {
    await section.getByRole('radio').first().check();
  }
  await click(page, '提交并继续');
  expect((await progress(page)).adaptive.answers.service[1].parts).toEqual(['A', 'B']);
  await page.locator('textarea').first().fill('下一组说明');
  page.once('dialog', action => action.dismiss());
  await click(page, '撤销提交');
  await expect(page.locator('textarea').first()).toHaveValue('下一组说明');
  page.once('dialog', action => action.accept());
  await click(page, '撤销提交');
  await expect(service.locator('textarea')).toHaveValue('两种情况都应保留');
  await expect(boxes.nth(1)).toBeChecked();
});

test('取消改答保留草稿和原答，确认改答才替换失效的问题', async ({ page }) => {
  await page.goto('/');
  await click(page, '开始测试');
  await page.getByLabel('不设常设全国政府', { exact: true }).check();
  await click(page, '提交并继续');
  await page.locator('textarea').fill('待补充');
  const before = (await progress(page)).adaptive;
  await click(page, '答题卡');
  await click(page, '修改回答');
  await page.getByRole('radio').first().check();
  await click(page, '取消修改');
  await click(page, '继续答题');
  await expect(page.locator('textarea')).toHaveValue('待补充');
  expect((await progress(page)).adaptive).toEqual(before);
  await click(page, '答题卡');
  await click(page, '修改回答');
  await page.getByRole('radio').first().check();
  await click(page, '保存修改');
  await expect(page.locator('.branch-question')).toHaveCount(5);
  expect((await progress(page)).adaptive.drafts).toEqual({});
  await expect(button(page, '提交并继续')).toBeDisabled();
});
