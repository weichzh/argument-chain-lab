import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { byCase, byTopic, cases, topics, surveyVersion } from '../src/lib/surveyBank.js';
import { expectedSupplement, inferableIds } from '../scripts/lib/survey/prediction-spec.mjs';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';
import openings from '../scripts/fixtures/survey-openings.json' with { type: 'json' };
import currentOpenings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };

const key = 'argument-chain-lab:progress:v10';
const lookup = new Map(cases.map(item => [item.statement, item]));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).survey, key);
const checkWidth = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

async function download(page, action) {
  const received = page.waitForEvent('download');
  await action();
  return readFile(await (await received).path());
}

async function begin(page) {
  await page.goto('/');
  await page.locator('.survey-homepage').waitFor();
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'landing', survey }));
  }, { key, survey: newSurvey('proposition') });
  await page.reload();
  await expect(page.locator('main button')).toHaveText(['开始测试', '分支问卷', '访谈 Skill', '完整方法论']);
  await click(page, '开始测试');
  await expect(page.locator('.survey-question')).toBeFocused();
  await expect(page.locator('#survey-prompt')).toHaveText('你支持吗？');
  await expect(page.locator('#survey-scene')).toContainText('由专家推选的政府');
  await expect(page.locator('.survey-options button > span:nth-child(2)')).toHaveText(['支持', '不支持', '我拿不准']);
  await expect(page.locator('.survey-extras, textarea')).toHaveCount(0);
}

async function finishInitial(page, alternate) {
  const seen = new Set();
  const count = topics.length * 2 + Number(alternate.includes('power'));
  let top;
  let progress = -1;
  for (let i = 0; i < count; i++) {
    const step = await page.locator('.survey-proposition').evaluate(element => {
      const { top, bottom } = element.querySelector('.survey-options').getBoundingClientRect();
      return { top, bottom, height: innerHeight, value: element.querySelector('progress').value, text: element.querySelector('#survey-scene').textContent };
    });
    top ??= step.top;
    expect(step.top).toBe(top);
    expect(step.bottom).toBeLessThanOrEqual(step.height);
    expect(step.value).toBeGreaterThan(progress);
    progress = step.value;
    const item = lookup.get(step.text);
    expect(seen.has(item.id)).toBe(false);
    seen.add(item.id);
    const side = alternate.includes(item.topic) ? 'b' : 'a';
    await page.keyboard.press(item.side === side ? '1' : '2');
  }
  await expect(page.locator('h1')).toHaveText('初步倾向');
  await expect(page.locator('.topic-domain')).toHaveCount(6);
  await expect(page.locator('.topic-map .topic-strip')).toHaveCount(12);
  await expect(page.locator('.topic-map .topic-select:visible')).toHaveCount(topics.length);
  await expect(page.locator('.topic-map [data-kind]:not([data-kind="empty"])')).toHaveCount(topics.length);
  await expect(page.locator('.topic-toolbar')).toContainText(topics.length + ' / ' + topics.length);
  const ids = await page.locator('.topic-map [data-topic]').evaluateAll(nodes => nodes.map(node => node.dataset.topic));
  expect(ids.sort()).toEqual(topics.map(topic => topic.id).sort());
  await expect(page.locator('.initial-report details')).toHaveCount(0);
  await expect(page.locator('.topic-domain').first().locator('h2')).toContainText(alternate.includes('power') ? '政府可不经选举留任' : '由选民决定政府去留');
  await click(page, '全部议题');
  await expect(page.locator('.topic-directory [data-area]')).toHaveCount(6);
  await expect(page.locator('.topic-entry')).toHaveCount(topics.length);
  await expect(page.locator('#entry-power .topic-direction')).toHaveText(alternate.includes('power') ? '政府可不经选举留任' : '由选民决定政府去留');
  await expect(page.locator('#entry-power .topic-name')).toHaveText('执政');
  await click(page, '返回初步倾向');
  await expect(page.locator('.initial-report')).not.toContainText(/主义|%/);
  await expect(page.locator('.survey-evidence')).toHaveCount(0);
  expect((await saved(page)).initialIds).toEqual([...seen]);
  await checkWidth(page);
}

test('从同一题分出三条路径，改答和刷新保留个人顺序', async ({ page }) => {
  await begin(page);
  await click(page, '支持');
  await expect(page.locator('#survey-scene')).toContainText('一场演讲');
  await click(page, '上一题');
  await click(page, '不支持');
  await expect(page.locator('#survey-scene')).toContainText('公立学校');
  await click(page, '上一题');
  await click(page, '我拿不准');
  await expect(page.locator('#survey-scene')).toContainText('高收入家庭');
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('高收入家庭');
  await click(page, '先看结果');
  await click(page, '继续初答');
  await expect(page.locator('#survey-scene')).toContainText('高收入家庭');
  await click(page, '回到首页');
  await click(page, '继续测试');
  await click(page, '本地数据');
  await page.keyboard.press('1');
  const data = JSON.parse(await download(page, () => click(page, '下载本地进度')));
  expect(data.progress.survey.initialIds).toEqual(['power.1']);
  expect(data.progress.survey.answers['power.1'].choice).toBe('unsure');
  await page.keyboard.press('Escape');
  await expect(page.locator('.survey-count')).toContainText('第 2 题');
});

test('不能继续的历史答卷单独下载，重新答题和刷新均不混入当前进度', async ({ page }) => {
  await begin(page);
  await click(page, '支持');
  const previous = { ...await saved(page), version: '2.0.0' };
  await page.evaluate(({ key, previous }) => {
    const record = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...record, survey: previous }));
  }, { key, previous });
  await page.reload();
  await expect(page.locator('main button')).toHaveText(['开始测试', '分支问卷', '访谈 Skill', '完整方法论']);
  expect(await saved(page)).toBeNull();
  await click(page, '完整方法论');
  await click(page, '本地数据');
  await expect(button(page, '下载本地进度')).toBeDisabled();
  const archived = JSON.parse(await download(page, () => click(page, '下载归档记录')));
  expect(archived[key].survey).toEqual(previous);
  await page.keyboard.press('Escape');
  await click(page, '开始测试');
  await expect(page.locator('#survey-prompt')).toHaveText(byTopic.get('power').main.statement);
  await click(page, byTopic.get('power').main.options.b);
  await page.reload();
  await click(page, '本地数据');
  const after = JSON.parse(await download(page, () => click(page, '下载归档记录')));
  expect(after).toEqual(archived);
  const updated = JSON.parse(await download(page, () => click(page, '下载本地进度')));
  expect(Object.keys(updated.progress).sort()).toEqual(['storageVersion', 'survey', 'view']);
  expect(updated.progress.survey.version).toBe(surveyVersion);
  expect(updated.progress.survey.answers['power.main'].choice).toBe('b');
});

test('只有一道原答时允许质疑归类，追问范围按原题展示', async ({ page }) => {
  await begin(page);
  await click(page, '我拿不准');
  await click(page, '先看结果');
  const group = page.locator('.survey-evidence[data-topic="power"]');
  await page.locator('#mark-power').click();
  await group.getByRole('button', { name: '我不同意这个概括' }).click();
  await expect(page.locator('#survey-scene')).toContainText('这个回答');
  await expect(page.getByText('这些题谈的是不同的问题')).toHaveCount(0);
  await click(page, '漏掉了影响我选择的条件');
  await expect(page.locator('.survey-recall')).toContainText('你对这项概括有什么意见？');
  await click(page, '保留原来的回答，先到这里');
  await expect(page.locator('.final-report')).toBeVisible();
  expect((await saved(page)).answers['power.1'].choice).toBe('unsure');
});

test('补充事实后的判断、适用范围和最初的拿不准分别保留', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await begin(page);
  await click(page, '我拿不准');
  await click(page, '先看结果');
  const power = page.locator('.survey-evidence[data-topic="power"]');
  await page.locator('#mark-power').click();
  await power.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '还缺少关键信息，我想补充条件后再判断');
  await click(page, '改选会不会影响民生和批评自由');
  const fact = await page.locator('#survey-scene').textContent();
  await click(page, '不支持');
  await click(page, '只代表我对这件事的看法');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  await expect(power.locator('.topic-conclusion')).toContainText(fact);
  await expect(power.locator('.topic-conclusion')).toContainText('不支持「政府不经定期选举长期执政」');
  await expect(power.locator('.topic-conclusion')).toContainText('只代表我对这件事的看法');
  expect((await saved(page)).answers['power.1'].choice).toBe('unsure');
  await checkWidth(page);
});

test('追问保留完整判断对象，跨议题同时显示决定权和做法', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await begin(page);
  await finishInitial(page, []);
  const speech = page.locator('.survey-evidence[data-topic="speech"]');
  await page.locator('#mark-speech').click();
  await speech.getByRole('button', { name: '先谈这一项' }).click();
  const previousQuestion = await page.locator('#survey-prompt').innerText();
  expect(previousQuestion).toContain('市政府允许这场演讲在广场举行');
  await click(page, '支持');
  await expect(page.locator('.survey-recall')).toContainText(previousQuestion);
  await expect(page.locator('.survey-recall')).toContainText('你选了「支持」');
  await page.locator('.survey-recall-history > summary').click();
  await expect(page.locator('.survey-recall-history')).toContainText(byCase.get('speech.1').short);
  await click(page, '先到这里');
  await click(page, '回看初答');
  const power = page.locator('.survey-evidence[data-topic="power"]');
  await page.locator('#mark-power').click();
  await power.getByRole('button', { name: '先谈这一项' }).click();
  await expect(page.locator('#survey-scene')).toContainText('高票连任');
  await expect(page.locator('.survey-recall')).toHaveCount(0);
  await click(page, '由法院决定，撤销禁令');
  await expect(page.locator('.survey-recall')).toContainText('谁应有最终决定权');
  await expect(page.locator('.survey-recall')).toContainText('由法院决定，撤销禁令');
  await click(page, '两方面都影响了我的选择');
  await expect(page.locator('#survey-prompt')).toContainText('决定权和具体做法');
  await expect(page.getByText('谁有权决定和具体怎么做，对我同样重要')).toBeVisible();
  await click(page, '我想试着找一条共同的准则');
  await expect(page.locator('#survey-scene')).toContainText('法院也有权审查');
  await checkWidth(page);
  await click(page, '能，我也愿意用它判断其他情形');
  await expect(page.locator('.final-report')).toBeVisible();
});

async function recordedOpening(page, sequence, version = '2.0.1', additional = {}) {
  await begin(page);
  let prior = restoreSurvey({ ...newSurvey('proposition'), version });
  for (const code of sequence) {
    const { id } = currentPrompt(prior);
    prior = reduceSurvey(prior, { type: 'submit', id, choice: { Y: 'yes', N: 'no', '?': 'unsure' }[code], note: '' });
  }
  const answered = new Set();
  while (await page.locator('.survey-proposition').count()) {
    const { id } = lookup.get(await page.locator('#survey-scene').textContent());
    expect(answered.has(id)).toBe(false);
    answered.add(id);
    const choice = prior.answers[id]?.choice || additional[id] || 'unsure';
    await page.keyboard.press({ yes: '1', no: '2', unsure: '3' }[choice]);
  }
  await expect(page.locator('h1')).toHaveText('初步倾向');
  const current = await saved(page);
  expect(current.initialIds).toEqual([...answered]);
  expect(new Set(current.initialIds.slice(0, topics.length).map(id => byCase.get(id).topic)).size).toBe(topics.length);
  for (const item of topics.flatMap(topic => topic.openingCases.slice(0, 2))) {
    expect(current.answers[item.id].choice).toBe(prior.answers[item.id]?.choice || additional[item.id] || 'unsure');
  }
  for (const id of current.initialIds) {
    expect(current.answers[id]).toEqual(prior.answers[id] || { choice: additional[id] || 'unsure', note: '' });
  }
  for (const [id, choice] of Object.entries(additional)) expect(current.answers[id].choice).toBe(choice);
}

test('在代价追问前停止，报告和下载保留原来的选择与两个理由', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.waterEngineer, '2.1.0');
  const group = page.locator('.survey-evidence[data-topic="climate"]');
  await page.locator('#mark-climate').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '这两个理由都重要');
  await click(page, '先到这里');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-climate').click();
  const result = group.locator('.topic-conclusion');
  await expect(result).toContainText('初答支持');
  await expect(result).toContainText('越早减排越能降低未来损失');
  await expect(result).toContainText('有义务尽早停止污染');
  await expect(result).toContainText('已停止追问');
  await expect(result).not.toContainText('付不起房租');
  const record = JSON.parse(await download(page, () => group.getByRole('button', { name: '下载单题记录' }).click()));
  expect(record.answers.at(-1).choice).toBe('skip');
  expect(record.answers.at(-2).label).toMatch(/越早减排.*义务尽早停止污染/);
  await checkWidth(page);
});

test('第四步选择寻找共同准则后仍可判断准则并单独改答', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.civilDefense, '2.1.0');
  const group = page.locator('.survey-evidence[data-topic="climate"]');
  await page.locator('#mark-climate').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '这两个理由都重要');
  await click(page, '我拿不准');
  await click(page, '两边的理由我都不愿放弃');
  await click(page, '我想试着找一条共同的准则');
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('环境损失一旦不可逆');
  await click(page, '能，我也愿意用它判断其他情形');
  await click(page, '依据与原答');
  await page.locator('#entry-climate').click();
  await expect(group.locator('.topic-conclusion')).toContainText('湿地将永久消失');
  await expect(group.locator('.topic-conclusion')).toContainText('转型的代价由更多人分担');
  await group.getByRole('button', { name: '修改这一步' }).last().click();
  await click(page, '两种理由各自成立，无须统一');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-climate').click();
  await expect(group.locator('.topic-conclusion')).toContainText('两种理由各自成立，无须统一');
  await expect(group.locator('.topic-conclusion')).not.toContainText('愿意用');
  const record = JSON.parse(await download(page, () => group.getByRole('button', { name: '下载单题记录' }).click()));
  expect(record.answers.at(-1).choice).toBe('independent');
  expect(record.answers.filter(row => row.kind !== 'opening')).toHaveLength(5);
  await checkWidth(page);
});

test('写明的理由可直接保留，各项取舍按实际议题显示', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.publicSafety, '2.1.0', { 'local.3': 'no', 'federal.9': 'no' });
  await click(page, '开始压力测试');
  const note = '只有在其他渠道都不足以保障基本生活时，我才支持加税。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(note);
  await click(page, '支持');
  await expect(page.locator('.survey-recall q')).toHaveText(note);
  await click(page, '能否维持基本生活，会影响我是否支持加税');
  await click(page, '先看结果');
  await expect(page.locator('[data-domain="government"]')).toContainText('联邦主义');
  await expect(page.locator('.school-heading, .match-contrast').filter({ hasText: note })).toHaveCount(0);
  await click(page, '依据与原答');
  await page.locator('#entry-income').click();
  await expect(page.locator('.survey-evidence[data-topic="income"] .topic-conclusion')).toContainText(note);
  await click(page, '返回依据与原答');
  await page.locator('#entry-assembly').click();
  const assembly = page.locator('.survey-evidence[data-topic="assembly"]');
  await assembly.getByRole('button', { name: '先谈这一项' }).click();
  const risk = '小型集会不需要审批，人数很多且可能发生冲突时才需要。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(risk);
  await click(page, '我会根据具体条件分别判断');
  await page.reload();
  await expect(page.locator('.final-report')).toBeVisible();
  await click(page, '依据与原答');
  await page.locator('#entry-assembly').click();
  await expect(assembly.locator('.topic-conclusion')).toContainText(risk);
  const record = JSON.parse(await download(page, () => assembly.getByRole('button', { name: '下载单题记录' }).click()));
  expect(record.answers.at(-1).note).toBe(risk);
  expect(record.answers.at(-1).choice).toBe('relevant');
  await assembly.getByRole('button', { name: '修改这一步' }).last().click();
  await page.getByRole('textbox').fill('');
  await click(page, '我会根据具体条件分别判断 上次选择');
  await page.reload();
  await expect(page.locator('.survey-options')).toContainText('集会规模和现场发生冲突的风险');
  await click(page, '保留原来的回答，先到这里');
  expect((await saved(page)).history.at(-1).round.trail.at(-1).note).toBe(risk);
  await checkWidth(page);
});

test('改造方案先选择需要的事实，刷新与报告保留同一场听证', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.dataLawyer, '2.1.0');
  const group = page.locator('.survey-evidence[data-topic="referendum"]');
  await page.locator('#mark-referendum').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '还缺少关键信息，我想补充条件后再判断');
  await expect(page.locator('#survey-prompt')).toHaveText('你最想先弄清哪件事？');
  await click(page, '议会是否听取过受影响者的意见');
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('两次公开听证会');
  await click(page, '我还需要别的信息');
  await click(page, '依据与原答');
  await page.locator('#entry-referendum').click();
  await expect(group.locator('.topic-conclusion')).toContainText('两次公开听证会');
  await expect(group.locator('.topic-conclusion')).toContainText('我还需要别的信息');
  await expect(group.locator('.topic-conclusion')).not.toContainText('十分钟');
  await checkWidth(page);
});

test('拒绝候选准则仍保留自己提出的准则和异议', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.dataLawyer, '2.1.0');
  const group = page.locator('.survey-evidence[data-topic="referendum"]');
  await page.locator('#mark-referendum').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '两边的理由我都不愿放弃');
  const proposed = '先公开听证，再由议员具名表决。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(proposed);
  await click(page, '我想试着找一条共同的准则');
  await expect(button(page, '保留我的说法，先到这里')).toBeVisible();
  const objection = '这只涉及参与，没有说明怎样问责。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(objection);
  await click(page, '这条准则不足以解释我的取舍');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-referendum').click();
  const summary = group.locator('.topic-conclusion');
  await expect(summary).toContainText(proposed);
  await expect(summary).toContainText('解释不了我的取舍');
  await expect(summary).not.toContainText('不认同');
  await expect(group).toContainText(objection);
  await checkWidth(page);
});

test('用水问题的说明和自愿结社的理由分别保留', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.irrigation, '2.1.0');
  const power = page.locator('.survey-evidence[data-topic="power"]');
  await page.locator('#mark-power').click();
  await power.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '双方都无权替当事人决定');
  const association = '当事人应有退出组织的自由。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(association);
  await click(page, '用自愿加入、可以退出的自治组织取代政府');
  const water = '还需要知道下游有没有其他水源。';
  await click(page, '自己说');
  await page.getByRole('textbox').fill(water);
  await click(page, '我拿不准');
  await page.reload();
  await expect(page.locator('.survey-count')).toContainText('村庄用水与自愿协商');
  await click(page, '两边的理由我都不愿放弃');
  await click(page, '对我来说，两者无法比较');
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  const summary = power.locator('.topic-conclusion');
  await expect(summary).toContainText(water);
  await expect(summary).not.toContainText(association);
  const record = JSON.parse(await download(page, () => power.getByRole('button', { name: '下载单题记录' }).click()));
  expect(record.subject).toBe('村庄用水与自愿协商');
  expect(record.answers.map(row => row.note).filter(Boolean)).toEqual([association, water]);
  await checkWidth(page);
});

test('自愿协商只追问一次，生产和分配的判断可以单独改答', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, currentOpenings.communes, '2.1.0', { 'religion.6': 'no' });
  await click(page, '开始压力测试');
  await click(page, '我质疑的是政府有权替当事人决定这件事');
  await click(page, '用自愿加入、可以退出的自治组织取代政府');
  await expect(page.locator('#survey-scene')).toContainText('上游村庄');
  await click(page, '支持');
  await page.reload();
  await expect(page.locator('.survey-count')).toContainText('自治组织的生产与分配');
  await checkWidth(page);
  await click(page, '生产资料共有，生活物资按需要分配，取消工资制');
  await click(page, '先看结果');
  await expect(page.locator('[data-domain="government"]')).toContainText('无政府共产主义');
  await expect(page.locator('[data-domain="government"] .field-signals')).toHaveText('自愿自治');
  await expect(page.locator('[data-domain="economy"] .field-signals')).toHaveText('生产资料共有 · 按需分配');
  await page.locator('#field-government').click();
  await expect(page.locator('.match-row b')).toHaveText(['认同', '坚持']);
  await expect(page.locator('.match-row > span').last()).toContainText('下游可能缺水');
  await click(page, '返回立场');
  await click(page, '更多操作');
  const report = String(await download(page, () => click(page, '下载报告')));
  expect(report).toContain('坚持\n即使下游可能缺水');
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  const power = page.locator('.survey-evidence[data-topic="power"]');
  const record = JSON.parse(await download(page, () => power.getByRole('button', { name: '下载单题记录' }).click()));
  expect(record.subject).toBe('自治组织的生产与分配');
  expect(record.answers.at(-1).choice).toBe('commons');
  const religious = page.locator('.survey-evidence[data-topic="religion"]');
  await click(page, '返回依据与原答');
  await page.locator('#entry-religion').click();
  await religious.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '双方都无权替当事人决定');
  await expect(page.locator('[data-domain="government"]')).toContainText('无政府共产主义');
  expect((await saved(page)).rounds.religion.trail).toHaveLength(1);
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  await power.getByRole('button', { name: '修改这一步' }).last().click();
  await click(page, '各个组织自行决定，我没有统一的偏好');
  await expect(page.locator('[data-domain="government"]')).toContainText('无政府主义');
  await page.locator('#field-government').click();
  await expect(page.locator('.match-row').first()).not.toContainText('按需要分配');
  await checkWidth(page);
});

test('同样坚持非暴力手段，个人顾虑和一般原则分别处理', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await recordedOpening(page, currentOpenings.civilResistance, '2.1.0', { 'punishment.9': 'no' });
  await click(page, '开始压力测试');
  await expect(page.locator('#survey-prompt')).toContainText('非暴力手段');
  await click(page, '支持');
  await page.getByRole('button', { name: /担心.*报复/ }).click();
  await click(page, '先看结果');
  await expect(page.locator('.school-heading')).not.toContainText('非暴力主义');
  await click(page, '依据与原答');
  await page.locator('#entry-disobedience').click();
  const group = page.locator('.survey-evidence[data-topic="disobedience"]');
  await group.getByRole('button', { name: '修改这一步' }).last().click();
  await page.getByRole('button', { name: /必须坚持非暴力/ }).click();
  await page.reload();
  await click(page, '依据与原答');
  await expect(page.locator('.reference-detail > h3')).toHaveText('公民抵抗非暴力主义');
  await expect(page.locator('.match-row').last()).toContainText('坚持');
  await checkWidth(page);
});

test('共同情境的不可比理由保留原问题、具体决定和两份初答', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await recordedOpening(page, openings.incomparable);
  const group = page.locator('.survey-evidence[data-topic="power"]');
  await page.locator('#mark-power').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await expect(page.locator('.survey-count')).toContainText('市长的演讲禁令');
  await click(page, '由法院决定，撤销禁令');
  await click(page, '两方面都影响了我的选择');
  await click(page, '我无法比较两者的重要性');
  await page.reload();
  await click(page, '依据与原答');
  await expect(page.locator('.match-row')).toHaveCount(2);
  const second = page.locator('.match-row').last();
  await expect(second.locator('span')).toContainText('市长的演讲禁令，由法院决定，撤销禁令。无法比较决定权和结果的重要性');
  await expect(second.locator('span')).not.toContainText('执政者的去留');
  await second.click();
  const details = page.locator('.match-detail');
  for (const id of ['power.2', 'speech.1']) await expect(details).toContainText(byCase.get(id).statement);
  await expect(details).toContainText('高票连任');
  await expect(details).toContainText('由法院决定，撤销禁令');
  await checkWidth(page);
});

test('修改同一议题的其他回答后可以解释新分歧，也可以调出原追问', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await recordedOpening(page, openings.elected);
  const group = page.locator('.survey-evidence[data-topic="justice"]');
  await page.locator('#mark-justice').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '两边的理由我都不愿放弃');
  await click(page, '我想试着找一条共同的准则');
  await click(page, '能，我也愿意用它判断其他情形');
  await click(page, '依据与原答');
  await page.locator('#entry-justice').click();
  await group.locator('> div').filter({ hasText: byCase.get('justice.6').statement })
    .getByRole('button', { name: '修改回答' }).click();
  page.once('dialog', dialog => dialog.accept());
  await click(page, '支持');
  await page.reload();
  await click(page, '依据与原答');
  const history = page.locator('.previous-rounds');
  await click(page, '修改前的追问');
  await expect(history).toContainText(byCase.get('justice.2').statement);
  await expect(history).toContainText('能，我也愿意用它判断其他情形');
  await click(page, '返回依据与原答');
  await page.locator('#entry-justice').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await expect(page.locator('#survey-prompt')).toHaveText('你怎么看这两项判断的关系？');
  await expect(page.locator('.survey-recall')).toContainText(byCase.get('justice.6').short);
  expect((await saved(page)).rounds.justice.refs).toEqual(['justice.1', 'justice.6']);
  await click(page, '我愿意保留这里的例外');
  await page.reload();
  await expect(page.locator('.final-report')).toBeVisible();
  const state = await saved(page);
  expect(state.history).toHaveLength(1);
  expect(state.rounds.justice.trail[0].choice).toBe('exception');
  await checkWidth(page);
});

test('缺少事实时先选具体条件，只补充选中的情况', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await recordedOpening(page, openings.custom);
  const group = page.locator('.survey-evidence[data-topic="trial"]');
  await page.locator('#mark-trial').click();
  await group.getByRole('button', { name: '先谈这一项' }).click();
  await click(page, '还缺少关键信息，我想补充条件后再判断');
  await click(page, '当事人为什么逾期');
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('洪水');
  await expect(page.locator('#survey-scene')).not.toContainText('独立记录');
  await expect(page.locator('#survey-prompt')).toContainText('收据');
  await click(page, '我还需要别的信息');
  await expect(page.locator('.final-report')).toBeVisible();
  await checkWidth(page);
});

test('方法论示例离线切换不影响本人的答题顺序，也不加载其他问卷', async ({ page, context }) => {
  const bank = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/bank/')) bank.push(path);
  });
  await begin(page);
  await click(page, '支持');
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('一场演讲');
  const before = await saved(page);
  await click(page, '回到首页');
  await click(page, '访谈 Skill');
  await click(page, '回到首页');
  await context.setOffline(true);
  await click(page, '完整方法论');
  await click(page, '我拿不准');
  await expect(page.locator('.example-follow')).toContainText('哪一点让你犹豫');
  await click(page, '我不接受这个前提');
  await expect(page.locator('.example-follow')).toContainText('结束这组追问');
  await click(page, '回到首页');
  await click(page, '继续测试');
  expect(await saved(page)).toEqual(before);
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator('#survey-scene')).toContainText('一场演讲');
  expect(await saved(page)).toEqual(before);
  expect(bank).toEqual([]);
});

test('390px · 开明专制的条件、原话、保留例外与单题接续', async ({ page }, testInfo) => {
  const external = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.method() !== 'GET' || new URL(request.url()).hostname !== '127.0.0.1') external.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await begin(page);
  await finishInitial(page, ['power']);
  await expect(page.locator('#mark-power')).toHaveAccessibleName(/政府可不经选举留任/);
  await expect(page.locator('#mark-speech')).toHaveAccessibleName(/保障公开表达/);
  await page.screenshot({ path: testInfo.outputPath('initial.png') });
  await click(page, '开始压力测试');
  await expect(page.locator('#survey-scene')).toContainText('禁止居民公开批评');
  await expect(page.locator('.survey-recall')).toHaveCount(0);
  await expect(page.locator('#survey-prompt')).toHaveText('你支持让现政府长期执政，免于定期改选吗？');
  await click(page, '自己说');
  const text = '政府也应该容许别人指出它的错误。';
  await page.getByRole('textbox').fill(text);
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue(text);
  await click(page, '不支持');
  await expect(page.locator('.survey-recall')).toContainText('你支持让现政府长期执政，免于定期改选吗？');
  await expect(page.locator('.survey-options')).toContainText('能公开批评政府，是我接受它免于改选的前提');
  await click(page, '我愿意分别判断，保留这里的例外');
  await click(page, '先看结果');
  await expect(page.locator('[data-domain="government"]')).toContainText('开明专制');
  await expect(page.locator('.school-heading')).not.toContainText(text);
  await expect(page.locator('.match-row:visible')).toHaveCount(0);
  await page.locator('[data-domain="government"]').click();
  await expect(page.locator('.report-reader .reference-detail > p')).toHaveText('政府可以长期执政，条件是改善民生并允许公众批评。');
  await expect(page.locator('.report-reader .match-row b')).toHaveText(['认同', '条件', '保留', '参照', '参照', '参照']);
  await expect(page.locator('.report-reader .match-row').filter({ hasText: '参照' }).locator('span'))
    .toHaveText(['开放政府 · 政府公开与公众参与', '联邦主义 · 中央与地方的分权', '宪政主义']);
  const limits = page.locator('.report-reader .match-row').filter({ hasText: '条件' });
  await expect(limits.locator('span')).toHaveText('政府若禁止公开批评，我就不支持它免于定期改选');
  await expect(page.locator('.match-detail:visible')).toHaveCount(0);
  await expect(page.locator('.final-report details, .report-sheet[open]')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('position.png') });
  await limits.click();
  await expect(page.locator('.match-detail')).toContainText(text);
  await expect(page.locator('.match-detail')).not.toContainText('大额遗产税率');
  await checkWidth(page);
  await click(page, '返回政治制度');
  await click(page, '返回立场');
  await click(page, '更多操作');
  const report = String(await download(page, () => click(page, '下载报告')));
  expect(report).toContain('政治制度参照 · 开明专制');
  expect(report).toContain('政府若禁止公开批评，我就不支持它免于定期改选');
  expect(report).toContain(text);
  expect(report).toContain('我愿意分别判断，保留这里的例外');
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  const group = page.locator('.survey-evidence[data-topic="power"]');
  const bytes = await download(page, () => group.getByRole('button', { name: '下载单题记录' }).click());
  const record = JSON.parse(bytes);
  expect(record.answers.map(row => row.choice)).toEqual(['yes', 'no', 'no', 'exception']);
  expect(record.answers[2].note).toBe(text);
  expect(String(bytes)).not.toContain('开明专制');
  const check = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `
import sys,json
sys.path.insert(0,'public/skills/stance-interview/scripts')
from web_record import from_web
from routing import current
print(current(from_web('check',json.load(sys.stdin)))['status'])
`], { input: bytes, encoding: 'utf8' });
  expect(check.stdout.trim(), check.stderr).toBe('complete');
  await click(page, '返回依据与原答');
  await click(page, '返回立场');
  await click(page, '回到首页');
  await click(page, '访谈 Skill');
  const zip = await download(page, () => page.getByRole('link', { name: '下载访谈 Skill' }).click());
  const skills = unzipSync(zip);
  expect(Buffer.from(skills['stance-interview/scripts/web_record.py'])).toEqual(await readFile('public/skills/stance-interview/scripts/web_record.py'));
  expect(Object.keys(skills).filter(name => name.endsWith('.json'))).toEqual(['stance-interview/assets/protocol.json']);
  expect(Object.values(skills).some(bytes => Buffer.from(bytes).toString().includes(text))).toBe(false);
  await click(page, '回到首页');
  await click(page, '查看报告');
  await expect(page.locator('[data-domain="government"]')).toContainText('开明专制');
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('320px · 职工收购的个案判断保留原意，改答后再区分流派、认同和保留', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await begin(page);
  await finishInitial(page, []);
  await click(page, '开始压力测试');
  await expect(page.locator('h1')).toHaveText('你支持政府提供低息贷款，帮助职工合作社取得控股权吗？');
  await click(page, '支持');
  await click(page, '只要条件相同，就应按同一原则处理');
  const nextGroup = await page.locator('h1').textContent();
  await click(page, '上一题');
  await click(page, '只代表我对这件事的看法');
  await expect(page.locator('h1')).toHaveText(nextGroup);
  await expect(page.locator('.survey-count')).toContainText('第 2 / 6 组');
  await click(page, '先看结果');
  await expect(page.locator('.overall-missing')).toHaveText('暂未找到跨领域参照');
  await click(page, '依据与原答');
  await expect(page.locator('.reference-detail > h3')).toHaveCount(0);
  await expect(page.locator('.match-row > span')).toHaveText(['劳资关系 · 只代表我对这件事的看法']);
  const labour = page.locator('.survey-evidence[data-topic="labour"]');
  await page.locator('#entry-labour').click();
  await labour.getByRole('button', { name: '修改这一步' }).first().click();
  page.once('dialog', dialog => dialog.accept());
  await click(page, '不支持');
  await click(page, '条件相同时，我也能接受其他做法');
  await expect(page.locator('.overall-missing')).toHaveText('暂未找到跨领域参照');
  await click(page, '依据与原答');
  await expect(page.locator('.reference-detail > h3')).toContainText('社会民主主义');
  await expect(page.locator('.match-row > span').first()).toContainText('工人集体谈待遇');
  await expect(page.locator('.match-row > span').last()).toContainText('不支持政府为这次职工收购提供低息贷款');
  await expect(page.locator('.match-row').last()).toBeInViewport();
  await page.reload();
  await click(page, '依据与原答');
  await expect(page.locator('.reference-detail > h3')).toContainText('社会民主主义');
  expect((await saved(page)).rounds.labour.trail.map(r => r.choice)).toEqual(['no', 'permission']);
  await click(page, '返回立场');
  await click(page, '继续压力测试');
  await expect(page.locator('h1')).toHaveText(nextGroup);
  await expect(page.locator('.survey-count')).toContainText('第 2 / 6 组');
  await checkWidth(page);
});

test('核对先锁定推测、答后揭示，真实改选使同题组停止推测', async ({ page }) => {
  await begin(page);
  await finishInitial(page, []);
  await click(page, '先看结果');
  const candidates = inferableIds((await saved(page)).answers);
  await button(page, '核对与补答').click();
  await expect(button(page, '核对推测').locator('small')).toHaveText('从 ' + candidates.length + ' 题中选 3 题');
  await click(page, '核对推测');
  const { check } = await saved(page);
  expect(check.ids).toHaveLength(3);
  expect(check.lock.basis).toHaveLength(2);
  await expect(page.locator('#survey-scene')).toHaveText(byCase.get(check.lock.id).statement);
  await expect(page.locator('.survey-pair')).toHaveCount(0);
  await page.reload();
  expect((await saved(page)).check).toEqual(check);
  await click(page, check.lock.expected === 'yes' ? '不支持' : '支持');
  await expect(page.locator('h1')).toHaveText('这次猜错了');
  await expect(page.locator('.survey-pair dd')).toHaveText(check.lock.expected === 'yes' ? ['支持', '不支持'] : ['不支持', '支持']);
  await page.reload();
  await page.locator('.survey-correction > summary').click();
  await click(page, '这几题不该归在一起');
  await page.getByRole('textbox').fill('我同意按需求分配，但作决定的人也很重要。');
  await click(page, '到这里，查看报告');
  const remaining = candidates.filter(id => byCase.get(id).topic !== byCase.get(check.lock.id).topic);
  await button(page, '核对与补答').click();
  await expect(button(page, '核对推测').locator('small')).toHaveText('从 ' + remaining.length + ' 题中选 3 题');
  await page.keyboard.press('Escape');
  await click(page, '更多操作');
  const report = String(await download(page, () => click(page, '下载报告')));
  expect(report).toContain('这几题不该归在一起');
  expect(report).toContain('作决定的人也很重要');
  await click(page, '核对与补答');
  await page.locator('.survey-history > button').first().click();
  await expect(page.locator('.survey-history .survey-basis')).toContainText(byCase.get(check.lock.basis[0].id).statement);
  await expect(page.locator('.survey-history .survey-pair')).toBeVisible();
  await click(page, '核对记录');
  await click(page, '核对推测');
  const next = (await saved(page)).check.lock;
  expect(byCase.get(next.id).topic).not.toBe(byCase.get(check.lock.id).topic);
  await click(page, '先看结果');
  await click(page, '继续核对');
  expect((await saved(page)).check.lock).toEqual(next);
});

test('320px · 全程拿不准可以停下，也可以连续补答全部题目', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await begin(page);
  const seen = new Set();
  const readQuestion = async () => {
    const row = await page.locator('.survey-proposition').evaluate(element => ({
      statement: element.querySelector('#survey-scene').textContent,
      bottom: element.querySelector('.survey-options').getBoundingClientRect().bottom,
      height: innerHeight, width: document.documentElement.scrollWidth, viewport: innerWidth,
    }));
    const question = lookup.get(row.statement);
    expect(question, row.statement).toBeDefined();
    expect(seen.has(question.id), question.id).toBe(false);
    seen.add(question.id);
    expect(row.width, question.id).toBeLessThanOrEqual(row.viewport);
    expect(row.bottom, question.id).toBeLessThanOrEqual(row.height);
    return question;
  };
  for (let n = 0; n < topics.length * 2; n++) {
    await readQuestion();
    await page.keyboard.press('3');
  }
  await expect(page.locator('h1')).toHaveText('初步倾向');
  const direct = await saved(page);
  expect(direct.initialIds).toHaveLength(topics.length * 2);
  expect(new Set(direct.initialIds.map(id => byCase.get(id).topic)).size).toBe(topics.length);
  await expect(page.locator('.topic-map [data-kind="open"]')).toHaveCount(topics.length);
  await click(page, '先看结果');
  await expect(page.locator('.school-heading h1')).toHaveText('立场');
  await expect(page.locator('.overall-school, .field-school, .field-signals')).toHaveCount(0);
  await expect(page.locator('.overall-missing')).toHaveText('暂未找到跨领域参照');
  await expect(page.locator('.field-unknown')).toHaveCount(6);
  await expect(page.locator('.match-row')).toHaveCount(0);
  await button(page, '核对与补答').click();
  await click(page, '补答全部');
  for (let i = 0; i < cases.length - direct.initialIds.length; i++) {
    if (i === 311) {
      const before = await saved(page);
      await page.reload();
      await expect(page.locator('#survey-scene')).toHaveText(byCase.get(before.check.ids[before.check.index]).statement);
      expect((await saved(page)).check.index).toBe(i);
    }
    const question = await readQuestion();
    await page.keyboard.press(question.side === 'a' ? '1' : '2');
  }
  const completed = '已答 ' + cases.length + ' 题';
  await expect(page.locator('.final-report footer')).toContainText(completed);
  expect(seen.size).toBe(cases.length);
  const done = await saved(page);
  expect(Object.keys(done.answers)).toHaveLength(cases.length);
  expect(done.initialIds).toEqual(direct.initialIds);
  expect(done.attempts).toEqual(expectedSupplement(direct, done));
  expect(done.attempts).toEqual([]);
  await expect(button(page, '核对记录')).toHaveCount(0);
  await expect(button(page, '核对与补答')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.final-report footer')).toContainText(completed);
  await checkWidth(page);
  await click(page, '依据与原答');
  await page.locator('#entry-power').click();
  const power = page.locator('.survey-evidence[data-topic="power"]');
  await power.getByRole('button', { name: '我不同意这个概括' }).click();
  await page.locator('.survey-recall-history > summary').click();
  const powerCases = byTopic.get('power').cases;
  await expect(page.locator('.survey-recall-history > details')).toHaveCount(powerCases.length);
  await expect(page.locator('.survey-recall-history > details').last()).toContainText(powerCases.at(-1).short);
  await click(page, '先到这里');
  await expect(page.locator('.final-report footer')).toContainText(completed);
  await click(page, '回看初答');
  await expect(page.locator('.topic-map [data-kind="open"]')).toHaveCount(topics.length);
  const income = page.locator('.survey-evidence[data-topic="income"]');
  await page.locator('#mark-income').click();
  await income.getByRole('button', { name: '我不同意这个概括' }).click();
  await expect(page.locator('.survey-recall > details')).toHaveCount(2);
  await expect(page.locator('.survey-recall-history')).toHaveCount(0);
  await page.reload();
  expect((await saved(page)).rounds['income/critique'].refs).toEqual(['income.1', 'income.2']);
});

test('有依据的推测在补答后可逐条回看，返回同一滚动位置', async ({ page }) => {
  let state = newSurvey('proposition');
  const submit = () => {
    const { id } = currentPrompt(state);
    const choice = byCase.get(id).side === 'a' ? 'yes' : 'no';
    state = reduceSurvey(state, { type: 'submit', id, choice, note: '' });
  };
  while (state.phase === 'opening') submit();
  const direct = state;
  state = reduceSurvey(state, { type: 'verify', mode: 'all' });
  while (state.phase === 'verify') submit();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(({ key, state }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'survey', survey: state }));
  }, { key, state });
  await page.reload();
  await expect(page.locator('.final-report')).toBeVisible();
  const done = await saved(page);
  expect(done.attempts).toEqual(expectedSupplement(direct, done));
  expect(done.attempts.length).toBeGreaterThan(30);
  expect(done.attempts.every(row => row.basis.every(basis => byCase.get(basis.id).context === byCase.get(row.id).context))).toBe(true);
  expect(done.attempts.every(row => row.answer.choice === row.expected)).toBe(true);
  await expect(button(page, '核对记录')).toHaveText('核对记录');
  await button(page, '核对记录').click();
  await expect(button(page, '补答全部')).toHaveCount(0);
  const last = page.locator('.survey-history > button').last();
  await last.scrollIntoViewIfNeeded();
  const scroll = await page.locator('.report-sheet-body').evaluate(node => node.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await last.click();
  await expect(page.locator('#back-to-checks')).toBeFocused();
  await expect(page.locator('#back-to-checks')).toBeInViewport();
  await page.locator('#back-to-checks').click();
  await expect(last).toBeFocused();
  expect(await page.locator('.report-sheet-body').evaluate(node => node.scrollTop)).toBe(scroll);
});
