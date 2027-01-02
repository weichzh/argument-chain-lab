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
    await expect(page.getByRole('searchbox')).toBeVisible();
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
    await expect(records).toHaveCount(rows.filter(row => domainOf.get(row.id) === 'economy' || row.type === 'production').length);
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
  const belowHeader = locator => locator.evaluate(target =>
    target.getBoundingClientRect().top >= document.querySelector('.survey-header').getBoundingClientRect().bottom);
  await page.locator('#field-economy').click();
  await expect(page.locator('#evidence-economy')).toHaveAttribute('open', '');
  await expect(page.locator('#evidence-economy summary')).toBeFocused();
  expect(await belowHeader(page.locator('#evidence-economy summary'))).toBe(true);
  const scroll = await page.evaluate(() => scrollY);
  await click(page, '答题卡');
  await click(page, '关闭答题卡');
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.getByRole('searchbox').fill('不存在的关键词');
  await page.getByLabel('筛选领域').selectOption('international');
  await page.locator('.wheel-label').first().press('Enter');
  await page.locator('[data-subject="power"]').click();
  await page.locator('#wheel-evidence').click();
  await expect(page.locator('#record-0')).toBeFocused();
  expect(await belowHeader(page.locator('#record-0'))).toBe(true);
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(page.getByLabel('筛选领域')).toHaveValue('');
});

async function openPreview(page, choices) {
  await page.goto('/');
  await click(page, '开始测试');
  for (const choice of choices) await click(page, replies[choice]);
  await click(page, '先看结果');
  await expect(page.locator('h1')).toHaveText('当前结果');
  await expect(page.locator('.field-positions button')).toHaveCount(6);
  await expect(page.locator('.report-wheel')).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await expect(page.getByLabel('筛选领域')).toBeVisible();
}

const check = (page, key) => page.locator('[data-question="' + key + '"]');
const choose = (item, name) => item.getByRole('radio', { name, exact: true }).check();

test('结果页直接核对与撤销，初步匹配和正式结果分开，草稿始终归属原题', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await openPreview(page, Array(5).fill('yes'));
  const pending = page.locator('.preliminary-references');
  const verified = page.locator('.branch-references');
  await expect(pending.locator('summary')).toContainText('自由主义');
  await expect(verified).toHaveCount(0);
  await click(page, '继续答题');
  const question = await page.locator('#proposition').innerText();
  await page.locator('.question-tools summary').click();
  const note = '公众可以批评，公职处分另议';
  await page.getByLabel('补充说明').fill(note);
  await click(page, '先看结果');
  await page.locator('#field-rights').click();
  const item = check(page, 'speech/check/a');
  await expect(item).toContainText(question);
  await expect(item.getByRole('radio')).toHaveCount(3);
  await choose(item, '支持');
  await expect(pending).toHaveCount(0);
  await expect(verified.locator('summary')).toContainText('自由主义');
  await expect(page.locator('#match-details')).toContainText('2 个通过情境核对');
  const first = (await progress(page)).adaptive;
  expect(first.answers['speech/check/a']).toEqual({ reply: 'yes', note });
  expect(first.draft).toBe('');
  await page.reload();
  await click(page, '先看结果');
  await page.locator('#field-rights').click();
  await expect(item.getByRole('radio', { name: '支持', exact: true })).toBeChecked();
  await choose(item, '不支持');
  await expect(page.locator('#evidence-rights')).toContainText('分情形');
  await expect(verified).toHaveCount(0);
  await expect(pending).toHaveCount(0);
  await item.getByRole('button', { name: '撤销核对' }).click();
  await expect(pending).toContainText('自由主义');
  await expect(item.locator('input:checked')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await click(page, '继续答题');
  await expect(page.locator('#proposition')).toHaveText(question);
  await expect(page.getByLabel('补充说明')).toHaveValue(note);
  await click(page, '支持');
  expect((await progress(page)).adaptive).toEqual(first);
});

test('在结果页完成自愿结社的连续追问，改答即时重算并保护已存报告', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await openPreview(page, ['no', 'yes']);
  const special = page.locator('[data-group="selfRule"]');
  await special.locator('summary').click();
  const last = special.locator('.answer-check').last();
  for (let n = 1; n <= 4; n++) {
    await expect(special.getByRole('radiogroup')).toHaveCount(n);
    await choose(last, '支持');
  }
  await expect(page.locator('.branch-result h2')).toHaveText('无政府共产主义');
  await expect(page.locator('.report-wheel')).toBeVisible();
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await choose(last, '不支持');
  await expect(last).toContainText('私人产权');
  await choose(last, '支持');
  await expect(page.locator('.branch-result h2')).toHaveText('无政府资本主义');
  await expect(button(page, '保存报告')).toBeVisible();
  const before = await progress(page);
  await page.reload();
  await expect(page.locator('.branch-result h2')).toHaveText('无政府资本主义');
  await page.locator('#field-economy').click();
  await expect(last).toBeFocused();
  await expect(last).toContainText('私人产权');
  await page.getByLabel('筛选领域').selectOption('economy');
  await expect(page.locator('.branch-record')).toHaveCount(2);
  await page.getByLabel('筛选领域').selectOption('');
  await page.locator('#field-government').click();
  await expect(page.locator('.answer-check:focus')).toContainText('取代政府');
  const first = special.locator('.answer-check').first();
  page.once('dialog', dialog => dialog.dismiss());
  await first.getByRole('button', { name: '撤销这一步' }).click();
  expect(await progress(page)).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await first.getByRole('button', { name: '撤销这一步' }).click();
  await expect(special.getByRole('radiogroup')).toHaveCount(1);
  await expect(special.locator('input:checked')).toHaveCount(0);
  await expect(page.locator('.branch-result')).not.toContainText('无政府资本主义');
  await expect(page.locator('.branch-record')).toHaveCount(2);
  const revised = await progress(page);
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.branch-result h2')).toHaveText('无政府共产主义');
  await expect(page.locator('.field-positions button')).toHaveCount(6);
  await expect(page.locator('.report-wheel')).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.locator('#field-economy').click();
  await expect(last).toBeFocused();
  await expect(special).toContainText('生活物资按需要分配');
  await expect(page.locator('input[type=radio]')).toHaveCount(0);
  await expect(button(page, '撤销这一步')).toHaveCount(0);
  await expect(button(page, '修改回答')).toHaveCount(0);
  await click(page, '返回本地数据');
  await click(page, '关闭');
  expect(await progress(page)).toEqual(revised);
});

test('在领域中改动市场主张只撤回关联核对，保留公交选择，答卷和单题下载同步', async ({ page }) => {
  await openRole(page, '最小政府');
  await page.locator('#field-economy').click();
  const policy = check(page, 'market/position/a');
  const prior = await progress(page);
  const transit = answers => Object.entries(answers).filter(([key]) => key.startsWith('market/transit/'));
  expect(transit(prior.adaptive.answers).length).toBeGreaterThan(0);
  page.once('dialog', dialog => dialog.dismiss());
  await policy.getByRole('radio', { name: '支持', exact: true }).click();
  await expect(policy.getByRole('radio', { name: '不支持' })).toBeChecked();
  expect(await progress(page)).toEqual(prior);
  page.once('dialog', dialog => dialog.accept());
  await choose(policy, '支持');
  await expect(page.locator('[data-group="minimum"]')).toHaveCount(0);
  await expect(check(page, 'market/check/b')).toHaveCount(0);
  await expect(check(page, 'market/check/a').locator('input:checked')).toHaveCount(0);
  await expect(page.locator('.branch-result')).not.toContainText('自由意志主义');
  await choose(check(page, 'market/check/a'), '支持');
  const after = (await progress(page)).adaptive;
  expect(transit(after.answers)).toEqual(transit(prior.adaptive.answers));
  await page.getByRole('searchbox').fill('日用品');
  const topic = JSON.parse(await download(page, button(page, '下载单题记录')));
  const data = JSON.parse(await download(page, button(page, '下载答卷')));
  expect(topic.answers.map(row => [row.question, row.choice])).toEqual(data.answers
    .filter(row => row.topic === topic.topic).map(row => [row.question, row.choice]));
  expect(data.score.special.minimum).toBeUndefined();
  expect(data.score.match).not.toBe('自由意志主义');
  await page.reload();
  expect((await progress(page)).adaptive).toEqual(after);
});

test('结果页先核对地方制度，再回主问卷改变前提，只在确认后移除失效回答', async ({ page }) => {
  await openPreview(page, ['no', 'yes']);
  await page.locator('#field-government').click();
  const prefix = 'power/authority/local/';
  await choose(check(page, prefix + 'A'), '不支持');
  await choose(check(page, prefix + 'D'), '不支持');
  await choose(check(page, prefix + 'E'), '不确定');
  await click(page, '继续答题');
  await click(page, '支持');
  await expect(page.locator('#proposition')).toContainText('取代政府');
  await page.locator('.question-tools summary').click();
  const note = '由当事人自愿决定';
  await page.getByLabel('补充说明').fill(note);
  const before = await progress(page);
  let message;
  page.once('dialog', dialog => {
    message = dialog.message();
    return dialog.dismiss();
  });
  await click(page, '支持');
  expect(message).toContain('2 条回答将不再适用');
  expect(message).not.toContain('补充说明将被清除');
  expect(await progress(page)).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await click(page, '支持');
  const current = await page.locator('#proposition').innerText();
  const revised = await progress(page);
  const { answers } = revised.adaptive;
  expect(answers[prefix + 'A']).toBeUndefined();
  expect(answers[prefix + 'D']).toBeUndefined();
  expect(answers[prefix + 'E']).toEqual(before.adaptive.answers[prefix + 'E']);
  expect(schedule(answers).rows.at(-1).note).toBe(note);
  await page.reload();
  await expect(page.locator('#proposition')).toHaveText(current);
  expect(await progress(page)).toEqual(revised);
});
