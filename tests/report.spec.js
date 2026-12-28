import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { legacyHash, legacyReport, reportFixture, submitChoice } from '../scripts/lib/survey/report-fixtures.mjs';
import { profile } from '../src/lib/surveyReport.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { describeSubjects } from '../src/lib/reportSubjects.js';
import { decodeReport, encodeReport, publicReport } from '../src/lib/reportSnapshot.js';

const storageKey = 'argument-chain-lab:progress:v10';
const privateText = '这条说明只保留在我的答卷中。';
const personal = reportFixture('own', privateText);
const conditional = reportFixture('no', '我的私人理由不能写入分享链接');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const storage = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const savedCount = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('argument-chain-lab:report:')).length);
const checkWidth = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

async function openReport(page, survey) {
  await page.goto('/');
  await page.locator('main').waitFor();
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, interviewOnly: true, view: 'survey', survey }));
  }, { key: storageKey, survey });
  await page.reload();
  await expect(page.locator('.final-report')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function download(page, name) {
  const event = page.waitForEvent('download');
  await click(page, name);
  return readFile(await (await event).path());
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('点选议题、切换全部方向、定位原答都保留答卷', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, conditional);
  await expect(page.locator('.school-heading h1')).toContainText('开明专制');
  await expect(page.locator('.match-row summary').last()).toContainText('禁止公开批评');
  const labels = page.locator('.wheel-label');
  const subjects = describeSubjects(profile(conditional).groups);
  await expect(labels).toHaveText(subjects.map(row => row.label));
  await click(page, '看倾向');
  await expect(labels).toHaveText(subjects.map(row => row.direction));
  await click(page, '看议题');
  for (let index = 0; index < subjects.length; index++) {
    await labels.nth(index).press('Enter');
    await expect(page.locator('.wheel-center strong')).toHaveText(subjects[index].direction);
    await expect(labels.nth(index)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(labels.nth(index)).toHaveAttribute('aria-pressed', 'false');
  }
  const canvas = await page.locator('.wheel-face canvas').boundingBox();
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.18);
  await expect(labels.first()).toHaveAttribute('aria-pressed', 'true');
  await click(page, '看原答');
  await expect(page.locator('[data-topic="power"] > summary')).toBeFocused();
  await expect(page.locator('[data-topic="power"] .survey-evidence')).toContainText('我的私人理由');
  expect((await state(page)).survey).toEqual(conditional);
  await checkWidth(page);
});

test('保存的完整报告可在重测后只读查看，删除和清空互不混淆', async ({ page }) => {
  await openReport(page, personal);
  await click(page, '保存报告');
  await expect(page.getByText(/已保存完整答卷/)).toBeVisible();
  await page.reload();
  await expect(button(page, '已保存')).toBeVisible();
  expect(await savedCount(page)).toBe(1);
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新测试');
  await click(page, '支持');
  const current = (await state(page)).survey;
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.match-row summary').last()).toContainText(privateText);
  await expect(button(page, '重新测试')).toHaveCount(0);
  await page.locator('.report-evidence > summary').click();
  await page.locator('[data-topic="power"] > summary').click();
  await expect(button(page, '修改回答')).toHaveCount(0);
  await expect(button(page, '修改这一步')).toHaveCount(0);
  expect((await download(page, '下载报告')).toString()).toContain(privateText);
  await click(page, '返回本地数据');
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('.saved-reports .icon-button').click();
  await expect(page.locator('.saved-report')).toHaveCount(1);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.saved-reports .icon-button').click();
  expect(await savedCount(page)).toBe(0);
  await click(page, '关闭');
  await expect(page.locator('.survey-question')).toBeVisible();
  expect((await state(page)).survey).toEqual(current);
  await openReport(page, conditional);
  await click(page, '保存报告');
  await page.evaluate(() => localStorage.setItem('unrelated', 'keep'));
  await click(page, '本地数据');
  await click(page, '清除本地数据');
  await click(page, '确认清除本地数据');
  await expect(page.locator('.survey-homepage')).toBeVisible();
  expect(await savedCount(page)).toBe(0);
  expect((await storage(page)).unrelated).toBe('keep');
});

test('分享链接只含流派和一条认同，保留朋友在本机已经作答的进度', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openReport(page, personal);
  await button(page, '分享报告').press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img')).toBeVisible();
  await expect(dialog).not.toContainText(privateText);
  await expect(dialog).toContainText('链接和图片只展示流派和一条认同');
  await click(page, '复制链接');
  await expect(dialog.getByRole('status')).toHaveText('已复制分享链接');
  const url = new URL(encodeReport(publicReport(personal)), page.url()).href;
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  const card = decodeReport(new URL(url).hash);
  expect(card).toEqual(publicReport(personal));
  expect(JSON.parse(Buffer.from(new URL(url).hash.split('.')[1], 'base64url').toString())).toEqual([card.headline, card.agreement]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(page, '分享报告')).toBeFocused();
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新测试');
  await click(page, '不支持');
  const before = await storage(page);
  const active = (await state(page)).survey;
  await page.goto(url);
  await expect(page.locator('.shared-report')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(privateText);
  await expect(page.locator('.report-evidence, .survey-data, .survey-checks, .report-wheel, .match-row, details')).toHaveCount(0);
  await expect(page.locator('.shared-report h1')).toHaveText(card.headline);
  await expect(page.locator('.shared-agreement h2')).toHaveText('认同');
  await expect(page.locator('.shared-agreement p')).toHaveText(card.agreement);
  expect(await storage(page)).toEqual(before);
  await page.reload();
  await expect(page.locator('.shared-report h1')).toContainText(card.headline);
  expect(await storage(page)).toEqual(before);
  await click(page, '我也来测');
  await expect(page.locator('.survey-question')).toBeVisible();
  expect((await state(page)).survey).toEqual(active);
});

test('旧链接在原历史记录中换为精简地址，旧存档仍能查看个人报告并分享精简图片', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReport(page, conditional);
  const publicUrl = new URL(encodeReport(publicReport(conditional)), page.url()).href;
  const original = await download(page, '保存图片');
  await page.evaluate(({ survey, card }) => {
    const savedAt = 1750080000000;
    localStorage.setItem('argument-chain-lab:report:v1:' + savedAt + '-42', JSON.stringify({ savedAt, survey, card }));
  }, { survey: conditional, card: legacyReport });
  const before = await storage(page);
  await page.goto('/' + legacyHash);
  await expect(page).toHaveURL(publicUrl);
  await page.goto('/' + legacyHash);
  await expect(page).toHaveURL(publicUrl);
  await expect(page.locator('.shared-report h1')).toHaveText(legacyReport.headline);
  await expect(page.locator('.shared-agreement p')).toHaveText(legacyReport.agreement);
  await expect(page.locator('main')).not.toContainText(legacyReport.limit);
  await expect(page.locator('main')).not.toContainText(legacyReport.idea);
  await expect(page.locator('main .report-wheel, main details')).toHaveCount(0);
  await checkWidth(page);
  expect((await download(page, '保存图片')).equals(original)).toBe(true);
  expect(await storage(page)).toEqual(before);
  await page.goBack();
  await expect(page).toHaveURL(publicUrl);
  await page.goBack();
  await expect(page.locator('.final-report')).toBeVisible();
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.report-wheel')).toBeVisible();
  await expect(page.locator('.match-contrast')).toContainText(legacyReport.limit);
  expect((await download(page, '保存图片')).equals(original)).toBe(true);
  await click(page, '分享报告');
  await expect(page.locator('dialog img')).toBeVisible();
  await expect(page.locator('dialog')).toContainText('只展示流派和一条认同');
  expect(await savedCount(page)).toBe(1);
});

test('同一流派和认同下，私人取舍及议题图变化不影响链接与图片', async ({ page }) => {
  const confirmed = reportFixture('yes', '');
  expect(describeSubjects(profile(confirmed).groups)).not.toEqual(describeSubjects(profile(personal).groups));
  expect(encodeReport(publicReport(confirmed))).toBe(encodeReport(publicReport(personal)));
  await openReport(page, confirmed);
  await expect(page.locator('.match-row').last()).toContainText('禁止公开批评');
  const first = await download(page, '保存图片');
  await openReport(page, personal);
  await expect(page.locator('.match-row').last()).toContainText(privateText);
  expect((await download(page, '保存图片')).equals(first)).toBe(true);
});

test('全程拿不准只展示未明确的结果，不增加认同或开放个人报告', async ({ page }) => {
  let survey = newSurvey();
  while (currentPrompt(survey)) survey = submitChoice(survey, 'unsure', '');
  const card = publicReport(reduceSurvey(survey, { type: 'report' }));
  await page.goto('/' + encodeReport(card));
  await expect(page.locator('.shared-report h1')).toHaveText('还没有明确的流派');
  await expect(page.locator('.shared-agreement, .report-wheel, .match-row, details')).toHaveCount(0);
  await expect(button(page, '我也来测')).toBeVisible();
  expect((await download(page, '保存图片')).readUInt32BE(16)).toBe(1200);
  expect(await storage(page)).toEqual({});
});

test('无效链接和浏览器前进后退不改变当前答卷', async ({ page }) => {
  await openReport(page, conditional);
  const current = (await state(page)).survey;
  const before = await storage(page);
  await page.goto('/#report=1.abc');
  await expect(page.locator('h1')).toContainText('报告链接不完整');
  expect(await storage(page)).toEqual(before);
  await page.goto('/' + encodeReport(publicReport(personal)));
  await expect(page.locator('.shared-report h1')).toContainText('技术官僚主义');
  await page.goBack();
  await expect(page.locator('.invalid-report')).toBeVisible();
  await page.goForward();
  await expect(page.locator('.shared-report')).toBeVisible();
  await click(page, '回到首页');
  await expect(page.locator('.survey-homepage')).toBeVisible();
  await click(page, '查看报告');
  expect((await state(page)).survey).toEqual(current);
});

test('长原话保留在详情里，同一结论的两段私人文字导出相同图片', async ({ page }) => {
  const note = '仅此一次🧭'.repeat(160);
  await openReport(page, reportFixture('own', note));
  const row = page.locator('.match-row').last();
  for (const width of [320, 390, 768, 890, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row.locator('summary')).toContainText(note);
    expect((await row.boundingBox()).height).toBeLessThan(190);
    await checkWidth(page);
  }
  const first = await download(page, '保存图片');
  expect(first.readUInt32BE(16)).toBe(1200);
  await openReport(page, personal);
  const second = await download(page, '保存图片');
  expect(first.equals(second)).toBe(true);
  await click(page, '分享报告');
  await expect(page.locator('dialog img')).toBeVisible();
  await checkWidth(page);
  await click(page, '关闭');
  await row.locator('summary').click();
  await expect(row.locator('.match-detail')).toContainText(privateText);
});

test('禁用剪贴板后给出可选中的完整链接', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', '使用 Chromium 的剪贴板权限控制');
  await context.grantPermissions([]);
  await openReport(page, conditional);
  await click(page, '分享报告');
  await click(page, '复制链接');
  const manual = page.getByRole('textbox', { name: '分享链接' });
  await expect(manual).toBeFocused();
  const selected = await manual.evaluate(field => field.value.slice(field.selectionStart, field.selectionEnd));
  expect(decodeReport(new URL(selected).hash)).toEqual(publicReport(conditional));
});

test.describe('手机操作', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });
  test('轻触图心和议题无需悬停，关闭预览后保留选择', async ({ page }) => {
    await openReport(page, conditional);
    await page.locator('.wheel-center').tap();
    const power = page.locator('.wheel-label').first();
    await expect(power).toHaveText('精英治理');
    await power.tap();
    await expect(page.locator('.wheel-center strong')).toHaveText('精英治理');
    await expect(button(page, '看原答')).toBeVisible();
    await button(page, '分享报告').tap();
    await expect(page.locator('dialog img')).toBeVisible();
    const bounds = await page.locator('dialog').evaluate(el => ({
      width: el.clientWidth, content: el.scrollWidth, bottom: el.getBoundingClientRect().bottom,
    }));
    expect(bounds.content).toBeLessThanOrEqual(bounds.width);
    expect(bounds.bottom).toBeLessThanOrEqual(640);
    await button(page, '关闭').tap();
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await checkWidth(page);
  });
});
