import { expect, test } from 'playwright/test';
import { button, click, openRole, restore } from './fixtures/surveyPage.js';
import { replayAdaptive } from './fixtures/replayAdaptive.js';
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };

async function expectSingleScreen(page) {
  const layout = await page.evaluate(() => {
    const rect = node => node.getBoundingClientRect();
    const fields = [...document.querySelectorAll('.field-positions > button')];
    const wheel = rect(document.querySelector('.wheel-face'));
    return {
      overflow: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
      wheel: Math.round(wheel.width - wheel.height),
      columns: new Set(fields.map(node => Math.round(rect(node.querySelector('.field-signals, .field-unknown')).left))).size,
      misaligned: fields.filter(node => node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight).map(node => node.id),
      outside: [...document.querySelectorAll('.result-tools button, .report-wheel, .survey-header button')]
        .filter(node => rect(node).bottom > innerHeight + 1 || rect(node).top < -1).map(node => node.textContent),
    };
  });
  expect(layout).toEqual({ overflow: [0, 0], wheel: 0, columns: 1, misaligned: [], outside: [] });
}

test('桌面结果在同一屏内展示六个领域、议题图与操作，选择分组和保存后仍可见', async ({ page }) => {
  await openRole(page, '最小政府');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.field-positions > button')).toHaveCount(6);
  for (const [width, height] of [[2000, 955], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [900, 720]]) {
    await page.setViewportSize({ width, height });
    await expectSingleScreen(page);
    await page.locator('.wheel-label').first().press('Enter');
    await expect(page.locator('.wheel-topics')).toBeVisible();
    await expectSingleScreen(page);
    await page.locator('.wheel-center').press('Enter');
  }
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await expectSingleScreen(page);
});

test('可继续细分的答卷保持操作可见，手机窄屏标题和操作不溢出', async ({ page }) => {
  const adaptive = replayAdaptive(roles[0], { first: true });
  await restore(page, { storageVersion: 11, view: 'adaptive', adaptive });
  await expect(button(page, '继续细分')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectSingleScreen(page);
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await expectSingleScreen(page);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(button(page, '答题卡')).toBeInViewport();
    await expect(button(page, '重新测试')).toBeInViewport();
    await click(page, '查看原答');
    await expect(page.getByRole('dialog', { name: '查看原答' })).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await click(page, '继续细分');
  await expect(page.locator('#proposition')).toBeVisible();
});
