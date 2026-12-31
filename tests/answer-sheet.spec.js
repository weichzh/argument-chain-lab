import { expect, test } from 'playwright/test';
import { domainOf } from '../src/data/reportDomains.js';
import { replies, schedule } from '../src/lib/adaptive/engine.js';
import { byTopic } from '../src/lib/surveyBank.js';
import { button, click, download, openRole, progress } from './fixtures/surveyPage.js';
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

for (const [i, role] of roles.entries()) {
  test(role.name + '的完整答卷、核对依据和检索结果一致', async ({ page }) => {
    const width = [320, 390, 1280][i % 3];
    await page.setViewportSize({ width, height: 740 });
    const note = '仅用于本人核对' + role.name;
    const session = await openRole(page, role.name, note);
    const { rows, skipped } = schedule(session.answers);
    await page.locator('.answer-records > summary').click();
    const records = page.locator('.branch-record');
    await expect(records.locator('h3')).toHaveText(rows.map(row => row.statement));
    await expect(page.locator('.field-positions button')).toHaveCount(6);
    await expect(page.locator('.branch-result h2')).toHaveText(role.overall || role.match);
    await expect(page.locator('#overall')).toHaveCount(Number(Boolean(role.overall)));
    if (role.overall) {
      await page.locator('#overall').click();
      await expect(page.locator('#match-details')).toBeFocused();
      await expect(page.locator('#overall')).toHaveText('跨领域参照');
    }
    const fields = page.getByLabel('筛选领域');
    await fields.selectOption('economy');
    await expect(records).toHaveCount(rows.filter(row => domainOf.get(row.id) === 'economy').length);
    const search = page.getByRole('searchbox', { name: '搜索原答' });
    await search.fill(note);
    await expect(records).toHaveCount(0);
    await expect(page.getByText('没有符合条件的回答。')).toBeVisible();
    await fields.selectOption('government');
    await expect(records).toHaveCount(1);
    await expect(records).toContainText(replies[rows[0].reply]);
    const topic = JSON.parse(await download(page, button(page, '下载单题记录')));
    expect(topic.schema).toBe('stance-interview-topic');
    expect(topic.version).toBe(4);
    expect(topic.answers.every(answer => answer.topic === byTopic.get(rows[0].id).title)).toBe(true);
    expect(topic.answers[0]).toMatchObject({ note, question: rows[0].statement, choice: rows[0].reply });
    const data = JSON.parse(await download(page, button(page, '下载答卷')));
    expect(data.answers.map(item => item.question)).toEqual(rows.map(item => item.statement));
    expect(data.score.overall).toBe(role.overall);
    expect(data.skipped.map(item => item.id)).toEqual(skipped.map(row => row.id));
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
  await page.locator('.answer-records > summary').click();
  await page.getByRole('searchbox').fill('不存在的关键词');
  await page.getByLabel('筛选领域').selectOption('international');
  await page.locator('.wheel-label').first().press('Enter');
  await page.locator('[data-subject="power"]').click();
  await page.locator('#wheel-evidence').click();
  await expect(page.locator('#record-0')).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByLabel('筛选领域')).toHaveValue('');
});
