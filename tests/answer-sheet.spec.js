import { expect, test } from 'playwright/test';
import { domainOf } from '../src/data/reportDomains.js';
import { schedule } from '../src/lib/adaptive/engine.js';
import { rowsFor } from '../src/lib/adaptive/session.js';
import { button, click, download, openRole, progress } from './fixtures/surveyPage.js';
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

for (const [i, role] of roles.entries()) {
  test(role.name + '的完整答卷、核对依据和检索结果一致', async ({ page }) => {
    const width = [320, 390, 1280][i % 3];
    await page.setViewportSize({ width, height: 740 });
    const note = '仅用于本人核对' + role.name;
    const session = await openRole(page, role.name, note);
    const rows = rowsFor(session);
    const records = page.locator('.branch-record');
    await expect(records.locator('h2')).toHaveText(rows.map(row => row.card.q));
    await expect(page.locator('.field-positions button')).toHaveCount(6);
    await expect(page.locator('.branch-result h2')).toHaveText(role.overall || '暂未确定整体流派');
    await expect(page.locator('#overall')).toHaveCount(Number(Boolean(role.overall)));
    if (role.overall) {
      await page.locator('#overall').click();
      await expect(page.locator('#match-details')).toBeFocused();
      await expect(page.locator('#overall')).toContainText(role.overall);
    }
    const fields = page.getByLabel('筛选领域');
    await fields.selectOption('economy');
    await expect(records).toHaveCount(rows.filter(row => domainOf.get(row.card.id) === 'economy').length);
    const search = page.getByRole('searchbox', { name: '搜索原答' });
    await search.fill(note);
    await expect(records).toHaveCount(0);
    await expect(page.getByText('没有符合条件的回答。')).toBeVisible();
    await fields.selectOption('government');
    await expect(records).toHaveCount(1);
    await expect(records).toContainText(rows[0].answer.text);
    const topic = JSON.parse(await download(page, button(page, '下载单题记录')));
    expect(topic.schema).toBe('stance-interview-topic');
    expect(topic.version).toBe(3);
    expect(topic.answers.every(answer => answer.topic === rows[0].card.title)).toBe(true);
    expect(topic.answers[0]).toMatchObject({ note, question: rows[0].card.q, choice: rows[0].answer.symbol });
    const data = JSON.parse(await download(page, button(page, '下载答卷')));
    expect(data.answers.map(item => item.question)).toEqual(rows.map(item => item.card.q));
    expect(data.score.overall).toBe(role.overall);
    expect(data.skipped.map(item => item.id)).toEqual(schedule(session.answers).rows.filter(row => row.state === 'skip').map(row => row.id));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await click(page, '回到首页');
    await click(page, '查看答卷');
    expect((await progress(page)).adaptive).toEqual(session);
    await expect(records).toHaveCount(rows.length);
  });
}

test('从报告按领域核对和从议题图定位原答都会找到当前内容', async ({ page }) => {
  await openRole(page, '最小政府');
  await page.locator('#field-economy').click();
  await expect(page.locator('#evidence-economy')).toHaveAttribute('open', '');
  await expect(page.locator('#evidence-economy summary')).toBeFocused();
  await page.getByRole('searchbox').fill('不存在的关键词');
  await page.getByLabel('筛选领域').selectOption('international');
  await page.locator('.wheel-label').first().press('Enter');
  await page.locator('[data-subject="power"]').click();
  await click(page, '看原答');
  await expect(page.locator('[id="record-power:0"]')).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByLabel('筛选领域')).toHaveValue('');
});
