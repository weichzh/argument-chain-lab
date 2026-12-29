import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { byTopic, directFormat, mainQuestions } from '../src/lib/surveyBank.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';

const key = 'argument-chain-lab:progress:v10';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).survey, key);
const labels = page => page.locator('.survey-options button > span:nth-child(2)');

async function start(page) {
  await page.goto('/');
  await click(page, '开始测试');
  await expect(page.locator('.survey-question')).toBeFocused();
  const first = byTopic.get('power').main;
  await expect(page.locator('#survey-prompt')).toHaveText(first.statement);
  await expect(labels(page)).toHaveText(Object.values(first.options));
  await expect(page.locator('.direct-hint')).toContainText('其他情况都选“我拿不准”');
  await expect(page.locator('#survey-scene, .survey-extras, textarea')).toHaveCount(0);
}

async function openRecord(page, topic) {
  await click(page, '依据与原答');
  await page.locator('#entry-' + topic).click();
  return page.locator('.survey-evidence[data-topic="' + topic + '"]');
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('窄屏初答每题只有两个明确选项和拿不准，追问优先说明企业所有权', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page);
  let survey = newSurvey();
  let position;
  for (let index = 0; index < mainQuestions.length; index++) {
    const prompt = currentPrompt(survey);
    const screen = await page.locator('.survey-direct').evaluate(element => ({
      question: element.querySelector('#survey-prompt').textContent,
      labels: [...element.querySelectorAll('.survey-options button span:nth-child(2)')].map(node => node.textContent),
      top: element.querySelector('.survey-options').getBoundingClientRect().top,
      bottom: element.querySelector('.direct-hint').getBoundingClientRect().bottom,
      progress: element.querySelector('progress').value,
      width: document.documentElement.scrollWidth,
    }));
    expect(screen.question).toBe(prompt.question);
    expect(screen.labels).toEqual(Object.values(prompt.options));
    expect(screen.labels).toHaveLength(3);
    expect(screen.progress).toBe(index);
    position ??= screen.top;
    expect(screen.top).toBe(position);
    expect(screen.bottom).toBeLessThanOrEqual(568);
    expect(screen.width).toBeLessThanOrEqual(320);
    const choice = prompt.topic === 'ownership' ? 'unsure' : index % 3 ? 'a' : 'b';
    await page.keyboard.press(String(Object.keys(prompt.options).indexOf(choice) + 1));
    survey = reduceSurvey(survey, { type: 'submit', id: prompt.id, choice, note: '' });
    if (index === 11) await page.reload();
  }
  await expect(page.locator('h1')).toHaveText('初步倾向');
  expect(await saved(page)).toEqual(survey);
  await expect(page.locator('.pending-hint')).toContainText('有 1 题');
  await click(page, '开始追问');
  const item = byTopic.get('ownership').main;
  await expect(page.locator('.survey-recall')).toContainText(item.statement);
  await expect(page.locator('.survey-recall')).toContainText('初答 · 我拿不准');
  await click(page, '要分情况决定');
  await click(page, '企业经营什么业务');
  await page.reload();
  await expect(page.locator('#survey-prompt')).toHaveText('城市供水企业应当归谁所有？');
  expect((await labels(page).allTextContents()).slice(0, 2)).toEqual([item.options.b, item.options.a]);
  await click(page, '由社会共同所有');
  await click(page, '先看结果');
  const record = await openRecord(page, 'ownership');
  await expect(record.locator('.topic-question')).toHaveText(item.statement);
  await expect(record.locator('.topic-conclusion')).toContainText('城市供水企业应当归谁所有？ 由社会共同所有');
  await expect(button(record, '修改回答')).toHaveText('我拿不准');
  const download = page.waitForEvent('download');
  await click(page, '下载单题记录');
  const excerpt = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(excerpt.answers[0]).toMatchObject({ question: item.statement, options: item.options, label: '我拿不准' });
  expect(excerpt.answers.map(row => row.choice)).toEqual(['unsure', 'depends', 'factor1', 'a']);
  await page.keyboard.press('Escape');
  await click(page, '回看初答');
  await page.locator('#mark-ownership').click();
  await expect(record.locator('.topic-conclusion')).toHaveCount(0);
  await expect(button(record, '修改回答')).toHaveText('我拿不准');
  expect((await saved(page)).answers).toEqual(survey.answers);
});

test('可以提前追问、区分没有偏好和暂未决定并修改原答', async ({ page }) => {
  await start(page);
  await click(page, '我拿不准');
  await click(page, '先看结果');
  await page.locator('#mark-power').click();
  await click(page, '说明我的选择');
  await click(page, '两种都可以，我没有偏好');
  const record = await openRecord(page, 'power');
  await expect(record.locator('.topic-conclusion')).toHaveText('两种都可以，我没有偏好');
  await click(record, '修改这一步');
  await click(page, '我还没想好');
  await page.reload();
  await openRecord(page, 'power');
  await expect(record.locator('.topic-conclusion')).toHaveText('我还没想好');
  await click(record, '修改回答');
  await expect(labels(page)).toHaveCount(3);
  page.once('dialog', dialog => dialog.accept());
  await click(page, byTopic.get('power').main.options.a);
  const state = await saved(page);
  expect(state.format).toBe(directFormat);
  expect(state.answers['power.main'].choice).toBe('a');
  expect(state.history.at(-1).round.trail[0].choice).toBe('undecided');
  expect(state.rounds['power/clarify']).toBeUndefined();
  expect(restoreSurvey(state)).toEqual(state);
  await click(page, '继续初答');
  await expect(page.locator('.survey-count')).toContainText('第 2 / 84 题');
});

test('明确选择后可以保留例外，初答和自己的话分别保存', async ({ page }) => {
  await start(page);
  const item = byTopic.get('power').main;
  await click(page, item.options.a);
  await click(page, '先看结果');
  await click(page, '开始追问');
  await expect(page.locator('#survey-prompt')).toHaveText(item.conditions[0].question);
  await click(page, item.options.b);
  const note = '只针对刚才提出的条件。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(note);
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue(note);
  await click(page, '通常按初答，这次是例外');
  const record = await openRecord(page, 'power');
  await expect(record.locator('.topic-conclusion')).toContainText(note);
  await expect(button(record, '修改回答')).toHaveText(item.options.a);
  expect((await saved(page)).rounds['power/clarify'].trail.map(row => row.choice)).toEqual(['b', 'exception']);
});
