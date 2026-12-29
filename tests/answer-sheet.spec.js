import { expect, test } from 'playwright/test';
import { reportFixture, submitChoice } from '../scripts/lib/survey/report-fixtures.mjs';
import { currentPrompt, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';
import { byCase } from '../src/lib/surveyBank.js';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';

const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).survey, STORAGE_KEY);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const sheet = page => page.getByRole('dialog', { name: '答题卡' });
const index = page => sheet(page).locator('.answer-grid button');
const search = page => sheet(page).getByRole('searchbox');
const choose = (page, n) => sheet(page).locator('.survey-options button').nth(n).click();

async function open(page, survey) {
  await page.goto('/');
  await page.locator('main').waitFor();
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'survey', survey }));
  }, { key: STORAGE_KEY, survey });
  await page.reload();
  await button(page, '答题卡').click();
  await expect(sheet(page)).toBeVisible();
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('已有的追问和改答草稿随答卷恢复，提交或取消后不再显示', async ({ page }) => {
  const original = reportFixture('no', '');
  const drafts = [
    [reduceSurvey(original, { type: 'pressure' }), '这次追问还没有写完'],
    [reduceSurvey(original, { type: 'editRound', key: 'power', index: 0 }), '正在修改第一次的解释'],
  ];
  await page.goto('/');
  await page.locator('main').waitFor();
  for (const [survey, note] of drafts) {
    const previous = 'argument-chain-lab:draft:v10:survey:2.1.0:' + (survey.edit ? 'edit:' : '') + currentPrompt(survey).id;
    await page.evaluate(({ key, survey, previous, note }) => {
      localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'survey', survey }));
      sessionStorage.setItem(previous, note);
    }, { key: STORAGE_KEY, survey, previous, note });
    await page.reload();
    await expect(page.getByRole('textbox')).toHaveValue(note);
    expect(await page.evaluate(key => sessionStorage.getItem(key), previous)).toBeNull();
    await page.reload();
    await expect(page.getByRole('textbox')).toHaveValue(note);
    await button(page, survey.edit ? '取消修改' : '只记录这段话').click();
    expect(await page.evaluate(() => Object.values(sessionStorage))).not.toContain(note);
  }
});

test('在初答中查找任意题号，用键盘预览并修改后按新顺序继续', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await button(page, '开始测试').click();
  for (let i = 0; i < 14; i++) await page.keyboard.press('1');
  const original = await read(page);
  await button(page, '答题卡').click();
  await expect(index(page)).toHaveCount(14);
  await index(page).last().press('Home');
  await expect(index(page).first()).toBeFocused();
  await expect(sheet(page).locator('#review-prompt')).toHaveText(byCase.get(original.initialIds[0]).statement);
  await page.keyboard.press('ArrowRight');
  await expect(index(page).nth(1)).toBeFocused();
  await page.keyboard.press('3');
  await page.keyboard.press('Escape');
  await expect(button(page, '答题卡')).toBeFocused();
  expect(await read(page)).toEqual(original);
  await button(page, '答题卡').click();
  await search(page).fill('没有匹配的关键词');
  await expect(sheet(page).getByRole('status')).toContainText('没有找到');
  await search(page).fill('3');
  await expect(index(page)).toHaveCount(1);
  const item = byCase.get(original.initialIds[2]);
  await expect(sheet(page).locator('#review-prompt')).toHaveText(item.statement);
  await expect(sheet(page).locator('.chosen')).toContainText(Object.values(item.options)[0]);
  await choose(page, 1);
  await expect(sheet(page)).toHaveCount(0);
  const revised = await read(page);
  expect(revised.initialIds).toEqual(original.initialIds);
  expect(revised.answers[revised.initialIds[2]].choice).toBe(Object.keys(item.options)[1]);
  expect(restoreSurvey(revised)).toEqual(revised);
  await page.reload();
  await expect(page.locator('#survey-prompt')).toHaveText(currentPrompt(revised).question);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('压力测试中回查原话和草稿，改动依据后只重排相关追问', async ({ page }) => {
  const note = '我接受长期授权的条件是允许公开批评';
  const state = reduceSurvey(reportFixture('no', note), { type: 'pressure' });
  await open(page, state);
  await search(page).fill('接受长期授权');
  await expect(index(page)).toHaveCount(1);
  await expect(sheet(page).getByRole('textbox')).toHaveValue(note);
  await page.keyboard.press('Escape');
  await button(page, '自己说').click();
  await page.getByRole('textbox').fill('尚未提交的解释');
  await button(page, '答题卡').click();
  await search(page).fill(byCase.get('speech.1').statement);
  await choose(page, 2);
  await expect(page.getByRole('textbox')).toHaveValue('尚未提交的解释');
  const prior = await read(page);
  expect(prior.rounds.power).toEqual(state.rounds.power);
  await button(page, '答题卡').click();
  await search(page).fill(byCase.get('power.1').statement);
  page.once('dialog', dialog => dialog.dismiss());
  await choose(page, 1);
  await expect(sheet(page)).toBeVisible();
  expect(await read(page)).toEqual(prior);
  page.once('dialog', dialog => dialog.accept());
  await choose(page, 1);
  const revised = await read(page);
  expect(revised.phase).toBe('pressure');
  expect(revised.history.at(-1).round).toEqual(state.rounds.power);
  expect(revised.rounds.power.trail).toEqual([]);
  expect(revised.answers['power.1'].choice).toBe('no');
  expect(restoreSurvey(revised)).toEqual(revised);
  await page.reload();
  await expect(page.locator('#survey-prompt')).toHaveText(currentPrompt(revised).question);
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

test('核对前改答会重算当前推测，核对后改答保留当时的对照', async ({ page }) => {
  const start = reduceSurvey(reportFixture('no', ''), { type: 'verify', mode: 'blind' });
  await open(page, start);
  const id = start.check.lock.basis[0].id;
  await search(page).fill(byCase.get(id).statement);
  await choose(page, 2);
  const revised = await read(page);
  expect(revised.check.index).toBeGreaterThan(0);
  expect(revised.phase).toBe('verify');
  await expect(page.locator('#survey-scene')).toHaveText(currentPrompt(revised).scene);
  const reveal = submitChoice(revised, 'yes', '');
  await button(page, '支持').click();
  await expect(page.locator('.survey-reveal')).toBeVisible();
  await button(page, '答题卡').click();
  await expect(index(page)).toHaveCount(1);
  await choose(page, 1);
  await expect(page.locator('.survey-reveal')).toContainText('核对后你修改了回答');
  await page.reload();
  const after = await read(page);
  expect(after.phase).toBe('reveal');
  expect(after.attempts).toEqual(reveal.attempts);
  expect(after.answers[reveal.attempts.at(-1).id].choice).toBe('no');
  await button(page, '下一题').click();
  await expect(page.locator('.survey-count')).toContainText('核对推测');
});
