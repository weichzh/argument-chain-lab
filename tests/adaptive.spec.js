import { expect, test } from 'playwright/test';
import { replies, schedule } from '../src/lib/adaptive/engine.js';
import { emptySession, resume, submit } from '../src/lib/adaptive/session.js';
import { publicReport } from '../src/lib/reportSnapshot.js';
import { replyFor } from './fixtures/replayAdaptive.js';
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };
import { button, click, download, openRole, progress } from './fixtures/surveyPage.js';

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

async function start(page) {
  await page.goto('/');
  await expect(page.locator('main button')).toHaveText(['开始测试', '访谈 Skill', '完整方法论']);
  await click(page, '开始测试');
}

async function completeRound(page, role, session) {
  const before = Object.keys(session.answers).length;
  while (!session.report) {
    const { current } = schedule(session.answers);
    await expect(page.locator('#proposition')).toHaveText(current.statement);
    await expect(page.locator('[data-vote]')).toHaveCount(3);
    await expect(page.locator('input:visible, textarea:visible')).toHaveCount(0);
    const reply = replyFor(role, current);
    await click(page, replies[reply]);
    session = submit(session, reply);
    expect(Object.keys(session.answers).length - before).toBeLessThanOrEqual(24);
  }
  await expect(page.locator('.branch-result h2')).toBeVisible();
  expect((await progress(page)).adaptive).toEqual(session);
  return session;
}

test('三个方案都反对时结束本轮，保留逐项反对和本人的说明', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page);
  const proposals = ['常设的全国政府', '由各地自行处理', '临时组建全国政府'];
  for (const text of proposals) {
    await expect(page.locator('#proposition')).toContainText(text);
    await expect(button(page, '不确定')).toBeInViewport();
    await click(page, '不支持');
  }
  await expect(page.locator('.branch-result h2')).toHaveText('所列方案都不支持');
  await expect(page.locator('.branch-result')).not.toContainText(/无政府主义|不确定/);
  await page.reload();
  const exported = JSON.parse(await download(page, button(page, '下载答卷')));
  expect(exported.answers.map(r => r.answer)).toEqual(['不支持', '不支持', '不支持']);
  expect(exported.score.match).toBeNull();
  await click(page, '分享报告');
  await expect(page.locator('dialog img')).toHaveAttribute('alt', /所列方案都不支持/);
  await click(page, '关闭');
  page.once('dialog', action => action.accept());
  await click(page, '重新测试');
  await expect(page.locator('#proposition')).toContainText(proposals[0]);
});

test('全选不确定时不计为反对，也不给出流派', async ({ page }) => {
  await start(page);
  for (let i = 0; i < 5; i++) await click(page, '不确定');
  await expect(page.locator('.branch-result h2')).toHaveText('暂时无法判断流派');
  const { adaptive } = await progress(page);
  expect(publicReport(adaptive).headline).toContain('暂时无法判断流派');
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  await click(page, '回到首页');
  await click(page, '查看答卷');
  await expect(page.locator('.branch-result')).not.toContainText('都不支持');
});

for (const name of ['最小政府', '主张专家考核的工程师', '支持传统家庭与普遍福利的乡镇医生']) {
  test(name + '逐题作答，首次结果可以停止或继续细分', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await start(page);
    const role = roles.find(item => item.name === name);
    const session = await completeRound(page, role, emptySession());
    await expect(page.locator('.branch-result h2')).toHaveText(role.match);
    await page.getByRole('button', { name: '查看原答', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '查看原答' })).toBeVisible();
    await expect(page.getByLabel('搜索原答')).toBeVisible();
    await expect(page.getByLabel('筛选领域')).toBeVisible();
    await expect(page.locator('.report-wheel')).toBeVisible();
    await expect(page.locator('.field-positions button')).toHaveCount(6);
    await page.reload();
    await expect(page.locator('.branch-result h2')).toHaveText(role.match);
    await click(page, '继续细分');
    const longer = await completeRound(page, role, resume(session));
    expect(Object.keys(longer.answers).length).toBeGreaterThan(Object.keys(session.answers).length);
    await expect(page.locator('.field-positions button')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });
}

test('重新选择政治制度，原有核对随适用条件撤回', async ({ page }) => {
  await start(page);
  for (let i = 0; i < 3; i++) await click(page, '支持');
  await click(page, '先看结果');
  await click(page, '判断依据');
  await expect(page.locator('#match-details')).toContainText('1 个通过情境核对');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await button(page, '修改回答').last().click();
  await click(page, '不支持');
  await click(page, '保存修改');
  await click(page, '先看结果');
  await page.locator('#field-government').click();
  await expect(page.locator('#evidence-government')).toContainText('分情形');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await button(page, '修改回答').first().click();
  await click(page, '不支持');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '保存修改');
  await expect(page.locator('#proposition')).toContainText('各地自行处理');
  expect(Object.keys((await progress(page)).adaptive.answers)).toEqual(['power/central']);
});

test('自愿结社追问随改答更新匹配，刷新后仅保留有效回答', async ({ page }) => {
  await start(page);
  await completeRound(page, roles.find(r => r.name === '自治公社成员'), emptySession());
  await expect(page.locator('.branch-result h2')).toHaveText('无政府共产主义');
  await click(page, '判断依据');
  await expect(page.locator('#match-details')).not.toContainText('0 个通过情境核对');
  await page.locator('.followup-evidence summary').click();
  await page.locator('.followup-evidence .evidence-row').last().getByRole('button').click();
  await expect(page.locator('.branch-record').last()).toBeFocused();
  await button(page, '修改回答').last().click();
  await click(page, '不支持');
  await click(page, '保存修改');
  await expect(page.locator('#proposition')).toContainText('私人产权');
  await click(page, '支持');
  await page.reload();
  await expect(page.locator('.branch-result h2')).toHaveText('无政府资本主义');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.locator('.branch-record').filter({ hasText: '取代政府' }).getByRole('button', { name: '修改回答' }).click();
  await click(page, '不确定');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '保存修改');
  await page.reload();
  await expect(page.locator('#proposition')).toContainText('常设地方政府');
  await click(page, '支持');
  await expect(page.locator('.branch-result h2')).toHaveText('地方政府自治');
  expect(schedule((await progress(page)).adaptive.answers).rows.some(r => r.type === 'production')).toBe(false);
});

test('混合立场保留不同领域的依据，市场与公交分别判断', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await openRole(page, '支持传统家庭与普遍福利的乡镇医生');
  const references = page.locator('.branch-references');
  await click(page, '判断依据');
  await references.locator('summary').click();
  for (const name of ['社会保守主义', '自由民主主义', '普惠型福利']) await expect(references).toContainText(name);
  await expect(references).toContainText('存在分歧');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.getByRole('searchbox').fill('日用品');
  await expect(page.locator('.branch-record strong')).toHaveText('支持');
  await page.getByRole('searchbox').fill('城市公交主要由公共机构经营');
  await expect(page.locator('.branch-record strong')).toHaveText('支持');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('修改一般市场主张撤回相关确认和税收追问', async ({ page }) => {
  await openRole(page, '最小政府');
  await expect(page.locator('.branch-result h2')).toHaveText('自由意志主义');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  await page.locator('.branch-record').filter({ hasText: '一般商品和服务主要由公共机构' }).getByRole('button', { name: '修改回答' }).click();
  await click(page, '支持');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '保存修改');
  await page.reload();
  const saved = (await progress(page)).adaptive;
  expect(saved.answers['market/position/a'].reply).toBe('yes');
  expect(saved.answers['market/check/b']).toBeUndefined();
  expect(schedule(saved.answers).special.minimum).toBeUndefined();
  await expect(page.locator('#proposition')).toContainText('日用品');
  await click(page, '支持');
  await expect(page.locator('.branch-result')).not.toContainText('自由意志主义');
});

test('细分中途可以返回答卷，再次继续保留当前问题和说明', async ({ page }) => {
  await start(page);
  for (let i = 0; i < 3; i++) await click(page, '不支持');
  await click(page, '继续细分');
  await click(page, '支持');
  const current = await page.locator('#proposition').innerText();
  await page.locator('.question-tools summary').click();
  await page.getByLabel('补充说明').fill('我想再考虑一下');
  await click(page, '查看答卷');
  await page.reload();
  await click(page, '继续细分');
  await expect(page.locator('#proposition')).toHaveText(current);
  await expect(page.getByLabel('补充说明')).toHaveValue('我想再考虑一下');
});
