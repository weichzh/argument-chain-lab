import { expect, test } from 'playwright/test';
import { replies, schedule } from '../src/lib/adaptive/engine.js';
import { change } from '../src/lib/adaptive/session.js';
import { button, click, download, openRole, progress } from './fixtures/surveyPage.js';

const sheet = page => page.getByRole('dialog', { name: '答题卡' });
const grid = page => sheet(page).locator('.answer-grid button');
const search = page => sheet(page).getByRole('searchbox', { name: '搜索已答题目' });

async function answer(page, choices) {
  await page.goto('/');
  await click(page, '开始测试');
  for (const choice of choices) await click(page, replies[choice]);
}

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

for (const [width, height] of [[1280, 820], [390, 844], [320, 640]]) {
  test(width + 'px 答题卡直接展示题号和单题预览，关闭后原题和草稿保持不变', async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answer(page, Array(12).fill('yes'));
    await page.locator('.question-tools summary').click();
    await page.getByLabel('补充说明').fill('尚未回答的草稿');
    const original = await progress(page);
    const { rows, current } = schedule(original.adaptive.answers);
    await click(page, '答题卡');
    const card = sheet(page);
    await expect(card).toBeVisible();
    await expect(page.locator('#proposition')).toHaveText(current.statement);
    await expect(page.locator('.report-wheel, .branch-record')).toHaveCount(0);
    await expect(grid(page)).toHaveCount(rows.length);
    await expect(grid(page).last()).toHaveAttribute('aria-pressed', 'true');
    await expect(card.locator('.survey-options button')).toHaveText(Object.values(replies));
    await expect(card.locator('.chosen')).toHaveText('支持');
    await expect(card.locator('#review-scene')).toHaveText(rows.at(-1).statement);
    const layout = await card.evaluate(dialog => {
      const rect = selector => dialog.querySelector(selector).getBoundingClientRect();
      const index = rect('.answer-index');
      const preview = rect('.answer-preview');
      return {
        modal: dialog.matches(':modal'),
        sideBySide: index.right <= preview.left && index.top === preview.top,
        stacked: index.bottom <= preview.top && index.left === preview.left,
        bottom: Math.round(dialog.getBoundingClientRect().bottom),
        width: dialog.clientWidth,
        overflow: [...dialog.querySelectorAll('.answer-layout,.answer-index,.answer-grid,.answer-preview,.survey-options')]
          .some(node => node.scrollWidth > node.clientWidth),
      };
    });
    expect(layout.modal).toBe(true);
    expect(layout.overflow).toBe(false);
    if (width > 760) expect(layout).toMatchObject({ sideBySide: true, width: 960 });
    else expect(layout).toMatchObject({ stacked: true, width, bottom: height });
    await grid(page).last().press('Home');
    await expect(grid(page).first()).toBeFocused();
    await expect(card.locator('#review-scene')).toHaveText(rows[0].statement);
    await page.keyboard.press('ArrowRight');
    await expect(grid(page).nth(1)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const columns = await card.locator('.answer-grid').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length);
    await expect(grid(page).nth(columns + 1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowLeft');
    await expect(grid(page).first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(grid(page).last()).toBeFocused();
    await page.keyboard.press('2');
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(button(page, '答题卡')).toBeFocused();
    await expect(page.getByLabel('补充说明')).toHaveValue(original.adaptive.draft);
    expect(await progress(page)).toEqual(original);
    await click(page, '先看结果');
    await expect(page.locator('.report-wheel')).toBeVisible();
    await expect(sheet(page)).toHaveCount(0);
    await click(page, '答题卡');
    await expect(grid(page)).toHaveCount(rows.length);
    await click(page, '关闭答题卡');
    await expect(page.locator('.report-wheel')).toBeVisible();
    await click(page, '继续答题');
    await expect(page.locator('#proposition')).toHaveText(current.statement);
    expect(await progress(page)).toEqual(original);
  });
}

test('筛选阶段、搜索题号和原话、翻阅和下载均使用当前答卷里的题号', async ({ page }) => {
  await answer(page, Array(5).fill('yes'));
  await page.locator('.question-tools summary').click();
  const note = '在公职以外发言';
  await page.getByLabel('补充说明').fill(note);
  await click(page, '不确定');
  const before = await progress(page);
  const { rows } = schedule(before.adaptive.answers);
  await click(page, '答题卡');
  const card = sheet(page);
  await card.getByRole('button', { name: /^核对/ }).click();
  await expect(grid(page).locator('span')).toHaveText(['3', '6']);
  await expect(button(card, '查看上一题')).toBeDisabled();
  await click(card, '查看下一题');
  await expect(button(card, '查看下一题')).toBeDisabled();
  await expect(card.locator('.review-context')).toHaveText(rows[5].scene);
  await expect(card.locator('#review-scene')).toHaveText(rows[5].statement);
  await expect(card.locator('.chosen')).toHaveText('不确定');
  await click(card, '查看上一题');
  await expect(card.locator('#review-scene')).toHaveText(rows[2].statement);
  await search(page).fill('找不到这段文字');
  await expect(card.getByRole('status')).toContainText('没有找到');
  await expect(grid(page)).toHaveCount(0);
  await search(page).fill('第 4 题');
  await expect(grid(page)).toHaveCount(1);
  await expect(card.locator('#review-scene')).toHaveText(rows[3].statement);
  await search(page).fill('5');
  await expect(card.locator('#review-scene')).toHaveText(rows[4].statement);
  await search(page).fill('公民权利');
  await expect(grid(page).locator('span')).toHaveText(['5', '6']);
  await search(page).fill(note);
  await expect(card.getByRole('textbox')).toHaveValue(note);
  const data = JSON.parse(await download(page, button(card, '下载单题记录')));
  expect(data.answers.map(r => r.question)).toEqual(rows.slice(4).map(row => row.statement));
  expect(data.answers.at(-1).note).toBe(note);
  await click(card, '关闭答题卡');
  expect(await progress(page)).toEqual(before);
});

test('从答题卡直接改答时，取消保留当前卡片和原草稿，确认后按新的前提继续', async ({ page }) => {
  await answer(page, ['no', 'yes']);
  await page.locator('.question-tools summary').click();
  await page.getByLabel('补充说明').fill('未提交的解释');
  const before = await progress(page);
  await click(page, '答题卡');
  await grid(page).first().click();
  const card = sheet(page);
  await expect(button(card, '不支持')).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', dialog => dialog.dismiss());
  await click(card, '支持');
  await expect(card).toBeVisible();
  await expect(button(card, '不支持')).toHaveAttribute('aria-pressed', 'true');
  expect(await progress(page)).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await click(card, '支持');
  await expect(card).toHaveCount(0);
  const revised = change(before.adaptive, 'power/central', 'yes', '');
  expect((await progress(page)).adaptive).toEqual(revised);
  await page.reload();
  await expect(page.locator('#proposition')).toHaveText(schedule(revised.answers).current.statement);
  await click(page, '答题卡');
  await expect(grid(page)).toHaveCount(1);
});

test('完整报告仍有独立答题卡，百题以后定位、改说明、刷新均保留原答和评分', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const session = await openRole(page, '最小政府');
  const { rows } = schedule(session.answers);
  const result = await page.locator('.branch-result h2').innerText();
  await click(page, '答题卡');
  await expect(grid(page)).toHaveCount(rows.length);
  await expect(grid(page).last()).toBeInViewport();
  await search(page).fill('101');
  await expect(grid(page)).toHaveCount(1);
  await expect(sheet(page).locator('#review-scene')).toHaveText(rows[100].statement);
  const note = '这段说明仅用于第一百零一题';
  await click(sheet(page), '补充说明');
  await sheet(page).getByRole('textbox').fill(note);
  await search(page).fill('2');
  await expect(sheet(page).getByRole('textbox')).toHaveCount(0);
  await search(page).fill('101');
  await expect(sheet(page).getByRole('textbox')).toHaveValue(note);
  await click(sheet(page), '保存说明');
  await expect(sheet(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.branch-result h2')).toHaveText(result);
  expect((await progress(page)).adaptive).toEqual(change(session, rows[100].key, rows[100].reply, note));
  await click(page, '答题卡');
  await search(page).fill(note);
  await expect(grid(page).locator('span')).toHaveText(['101']);
  await click(sheet(page), '关闭答题卡');
  await expect(page.locator('.branch-result h2')).toHaveText(result);
});

test('未保存的改答说明留在原题，关闭时可以取消，不影响正在答题的草稿', async ({ page }) => {
  await answer(page, ['yes', 'yes']);
  await page.locator('.question-tools summary').click();
  await page.getByLabel('补充说明').fill('当前第三题的草稿');
  const initial = await progress(page);
  await click(page, '答题卡');
  const card = sheet(page);
  await click(card, '补充说明');
  await card.getByRole('textbox').fill('正在补充第二题');
  await click(card, '查看上一题');
  page.once('dialog', dialog => dialog.dismiss());
  await click(card, '支持');
  await expect(card).toBeVisible();
  await click(card, '查看下一题');
  await expect(card.getByRole('textbox')).toHaveValue('正在补充第二题');
  page.once('dialog', dialog => dialog.dismiss());
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await click(card, '关闭答题卡');
  await expect(card).toHaveCount(0);
  expect(await progress(page)).toEqual(initial);
  await expect(page.getByLabel('补充说明')).toHaveValue(initial.adaptive.draft);
});

test('在首次报告和继续细分时都能按题号改答，相关追问重新计算', async ({ page }) => {
  await answer(page, ['no', 'yes', 'yes', 'yes', 'yes', 'yes']);
  await expect(page.locator('.branch-result h2')).toHaveText('无政府共产主义');
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await click(page, '答题卡');
  const card = sheet(page);
  await expect(card.locator('.answer-preview-head')).toContainText('生产资料与分配方式');
  await click(card, '不支持');
  await expect(page.locator('#proposition')).toContainText('私人产权');
  await click(page, '支持');
  await expect(page.locator('.branch-result h2')).toHaveText('无政府资本主义');
  await click(page, '继续细分');
  const question = await page.locator('#proposition').innerText();
  await click(page, '答题卡');
  await expect(grid(page)).toHaveCount(7);
  await expect(card.locator('#review-scene')).toContainText('私人产权');
  await click(card, '关闭答题卡');
  await expect(page.locator('#proposition')).toHaveText(question);
  await click(page, '查看答卷');
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.branch-result h2')).toHaveText('无政府共产主义');
  await expect(button(page, '答题卡')).toHaveCount(0);
  await expect(button(page, '修改回答')).toHaveCount(0);
});
