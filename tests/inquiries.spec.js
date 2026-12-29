import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { inquiryState, submitInquiry } from '../scripts/lib/survey/inquiry-states.mjs';
import { byCase, topics } from '../src/lib/surveyBank.js';
import { inquiries, inquiryKey } from '../src/lib/surveyInquiries.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { emptyProgress, STORAGE_KEY } from '../src/lib/surveyStorage.js';
import { surveyExcerpt } from '../src/lib/surveyReport.js';

const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const step = (survey, choice) => submitInquiry(survey, choice, '');
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).survey, STORAGE_KEY);

function opening(choose) {
  let survey = newSurvey('proposition');
  while (survey.phase === 'opening') survey = step(survey, choose(byCase.get(currentPrompt(survey).id)));
  return survey;
}

async function open(page, survey, width) {
  await page.setViewportSize({ width, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('main').waitFor();
  const data = { ...emptyProgress(), view: 'survey', survey };
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), { key: STORAGE_KEY, data });
  await page.reload();
  await page.locator('main').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function fits(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function checkScene(page, situation) {
  await expect(page.locator('#survey-scene')).toHaveText(situation.scene);
  await expect(page.locator('#survey-prompt')).toHaveText(situation.question);
  await expect(page.locator('.survey-recall')).toHaveCount(0);
  await expect(page.locator('.survey-count')).toContainText('情境判断');
  await expect(page.locator('.survey-options button > span:nth-child(2)')).toHaveText(['支持', '不支持', '我拿不准', '我不接受这个前提']);
  await fits(page);
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('旧存档的题干在续答、改答和检索时与作答当天一致', async ({ page }) => {
  const item = byCase.get('tuition.2');
  let old = { ...newSurvey('proposition'), version: '2.2.0' };
  while (currentPrompt(old).id !== item.id) old = step(old, 'unsure');
  await open(page, old, 360);
  await expect(page.locator('#survey-scene')).toHaveText(item.previousStatement);
  await click(page, '支持');
  await click(page, '先看结果');
  await page.locator('#mark-tuition').click();
  const original = page.locator('[id="answer-tuition.2"]');
  await expect(original).toContainText(item.previousStatement);
  await original.getByRole('button', { name: '修改回答' }).click();
  await expect(page.locator('#survey-scene')).toHaveText(item.previousStatement);
  await click(page, '不支持');
  await page.reload();
  await click(page, '全部议题');
  const search = page.getByRole('searchbox', { name: '检索当前报告' });
  await search.fill(item.statement);
  await expect(page.locator('#search-tuition')).toHaveCount(0);
  await search.fill(item.previousStatement);
  await page.locator('#search-tuition').click();
  await expect(original).toContainText('不支持');
  expect((await saved(page)).version).toBe('2.2.0');
});

test('独立情境不泄露初答，交叉核对后由本人确认，并能检索、下载和改答', async ({ page }) => {
  const id = 'education';
  const key = inquiryKey(id);
  const start = inquiryState(id, 'grid');
  const initial = reduceSurvey({ ...start, rounds: {}, run: null, phase: 'result' }, { type: 'initial' });
  const { grid, assumption } = inquiries.get(id);
  await open(page, initial, 320);
  await page.locator('#mark-education').click();
  await click(page, '换个情境');
  for (const [scene, choice] of [['first', '支持'], ['second', '不支持'], ['cross', '不支持'], ['control', '支持']]) {
    await checkScene(page, grid[scene]);
    await expect(page.locator('.survey-count')).not.toContainText('教育');
    await click(page, choice);
  }
  await expect(page.locator('#survey-scene')).toHaveText(byCase.get(assumption.ref).statement);
  await expect(page.locator('.survey-recall')).toContainText('初答时你选了「支持」');
  await click(page, '当时没有作这个假设');
  await page.reload();
  await expect(page.locator('.inquiry-recall summary b')).toHaveText(['支持', '不支持', '不支持', '支持']);
  await page.locator('.inquiry-recall summary').first().click();
  await expect(page.locator('.inquiry-recall p').first()).toHaveText(grid.first.scene);
  await expect(page.locator('#survey-scene')).toHaveText(grid.condition.yes + '。');
  const note = '公交和通信都关系到基本服务。';
  await click(page, '自己说');
  await page.getByRole('textbox', { name: '用自己的话回答' }).fill(note);
  await click(page, '能，我也会用它判断类似的事');
  await expect(page.locator('.final-report')).toBeVisible();
  const answer = await saved(page);
  expect(answer.rounds[key].trail.at(-1).choice).toBe('applies');
  await click(page, '依据与原答');
  await page.getByRole('searchbox', { name: '检索当前报告' }).fill(note);
  await page.locator('#search-education').click();
  await expect(page.locator('.topic-conclusion')).toContainText(grid.condition.yes);
  await expect(page.locator('[data-found] q')).toContainText(note);
  const received = page.waitForEvent('download');
  await click(page, '下载单题记录');
  const file = await received;
  expect(file.suggestedFilename()).toBe('stance-education-inquiry.json');
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(surveyExcerpt(answer, key));
  await fits(page);
  await page.getByRole('button', { name: '修改这一步' }).last().click();
  await click(page, '我的理由和这条解释不同');
  await click(page, '依据与原答');
  await page.locator('#entry-education').click();
  await expect(page.locator('.topic-conclusion')).toContainText('我的理由和这条解释不同');
  await expect(page.locator('.topic-conclusion')).not.toContainText(grid.condition.yes);
  await fits(page);
});

test('反转假设时原答始终可见，新结论和事实条件分别保留', async ({ page }) => {
  const initial = inquiryState('patents', 'a');
  const { assumption, a } = inquiries.get('patents');
  await open(page, initial, 360);
  await checkScene(page, a);
  await click(page, '不支持');
  await checkScene(page, a.no);
  await click(page, '支持');
  await expect(page.locator('.survey-recall')).toContainText('初答时你选了「支持」');
  await click(page, assumption.assumeB);
  await page.reload();
  await expect(page.locator('.survey-recall')).toContainText('初答时你选了「支持」');
  await expect(page.locator('.survey-recall')).toContainText(assumption.assumeB);
  await expect(page.locator('#survey-scene')).toContainText(assumption.assumeA);
  await click(page, '不支持');
  await expect(page.locator('#survey-scene')).toHaveText(a.no.yes + '。');
  await expect(page.locator('.inquiry-recall summary b')).toHaveText(['不支持', '支持']);
  await click(page, '只适用于刚才这几件事');
  await click(page, '依据与原答');
  await expect(page.locator('#entry-patents .topic-direction')).toHaveText('分情形');
  await page.locator('#entry-patents').click();
  await expect(page.locator('.topic-conclusion')).toContainText(assumption.assumeA + '，我不支持');
  await expect(page.locator('.topic-conclusion')).toContainText('仅适用于这几件事');
  await expect(page.locator('.topic-conclusion')).not.toContainText('已确认');
  await fits(page);
});

test('支持两种主张时分别核对两侧，个人补充说明与明确认可的依据各自保留', async ({ page }) => {
  const { a, b, mixed, assumption } = inquiries.get('privacy');
  const note = '还要看被误认后有没有机会说明。';
  await open(page, inquiryState('privacy', 'mixed'), 320);
  await checkScene(page, a);
  await click(page, '支持');
  await checkScene(page, b);
  await click(page, '支持');
  await click(page, assumption.assumeA);
  await click(page, '自己说');
  await page.getByRole('textbox', { name: '用自己的话回答' }).fill(note);
  await click(page, '只记录这段话');
  await page.reload();
  await expect(page.locator('#survey-scene')).toHaveText(mixed.yes.yes + '。');
  await expect(page.locator('.inquiry-recall summary b')).toHaveText(['支持', '支持']);
  await click(page, '能，我也会用它判断类似的事');
  await click(page, '依据与原答');
  await expect(page.locator('#entry-privacy .topic-direction')).toHaveText('分情形');
  await page.locator('#entry-privacy').click();
  const summary = page.locator('.topic-conclusion');
  for (const text of [assumption.assumeB, note, mixed.yes.yes]) await expect(summary).toContainText(text);
  await fits(page);
});

test('拒绝新增假设或不认同解释都不会抹去原来的分情形判断', async ({ page }) => {
  const started = inquiryState('patents', 'grid');
  const check = ['yes', 'no', 'no', 'yes', 'assumeA'].reduce(step, started);
  await open(page, check, 360);
  await click(page, '我不接受这个前提');
  await click(page, '我的理由和这条解释不同');
  await click(page, '依据与原答');
  await expect(page.locator('#entry-patents .topic-direction')).toHaveText('分情形');
  await page.locator('#entry-patents').click();
  await expect(page.locator('.topic-conclusion')).toContainText('我不接受这个补充假设');
  await expect(page.locator('.topic-conclusion')).toContainText('我的理由和这条解释不同');
  await fits(page);
});

test('从拿不准改为明确支持后，旧单侧追问只保存在历史里，当前可以重新核对两侧', async ({ page }) => {
  const key = inquiryKey('housing');
  const { b, grid, assumption } = inquiries.get('housing');
  const initial = opening(item => ({ 'housing.4': 'yes', 'housing.5': 'no' })[item.id] || 'unsure');
  const started = reduceSurvey(initial, { type: 'pressure', topic: 'housing', inquiry: true });
  const old = ['yes', 'yes', 'applies'].reduce(step, started);
  await open(page, old, 360);
  await click(page, '依据与原答');
  await page.locator('#entry-housing').click();
  await expect(page.locator('.topic-conclusion')).toContainText(b.yes.yes);
  await page.locator('[id="answer-housing.1"]').getByRole('button', { name: '修改回答' }).click();
  const confirmation = page.waitForEvent('dialog');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '支持');
  expect((await confirmation).message()).toContain('修改前的追问');
  await page.reload();
  await click(page, '依据与原答');
  await click(page, '修改前的追问');
  await expect(page.locator('.previous-rounds')).toContainText(b.yes.yes);
  await click(page, '返回依据与原答');
  await expect(page.locator('#entry-housing .topic-direction')).toHaveText('分情形');
  await page.locator('#entry-housing').click();
  await expect(page.locator('.survey-evidence')).not.toContainText(b.yes.yes);
  await click(page, '换个情境');
  await checkScene(page, grid.first);
  for (const answer of ['支持', '支持', '不支持']) await click(page, answer);
  await expect(page.locator('#survey-prompt')).toHaveText(assumption.question);
  const state = await saved(page);
  expect(state.history[0].round).toEqual(old.rounds[key]);
  expect(state.rounds[key].refs).toContain('housing.1');
  await fits(page);
});

test('填写其他理解后跳过解释，原题和本人说明仍保留在同一条结论中', async ({ page }) => {
  const pending = ['yes', 'no'].reduce(step, inquiryState('privacy', 'a'));
  await open(page, pending, 320);
  const note = '我当时以为站里只会比对某一列车的乘客。';
  await click(page, '自己说');
  await page.getByRole('textbox', { name: '用自己的话回答' }).fill(note);
  await click(page, '我有其他理解');
  await click(page, '先到这里');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-privacy').click();
  await expect(page.locator('.topic-conclusion')).toContainText(byCase.get('privacy.1').short);
  await expect(page.locator('.topic-conclusion')).toContainText(note);
  await expect(page.locator('.topic-conclusion')).not.toContainText('确认的依据');
  await fits(page);
});

test('直接选择其他理解时保留原来的异议，允许另外确认新情境中的理由', async ({ page }) => {
  const pending = ['yes', 'yes'].reduce(step, inquiryState('speech', 'a'));
  await open(page, pending, 360);
  await page.keyboard.press('5');
  await expect(page.locator('#survey-prompt')).toHaveText('这能解释你在新情境中的选择吗？');
  await click(page, '能，我也会用它判断类似的事');
  await page.reload();
  await click(page, '依据与原答');
  await page.locator('#entry-speech').click();
  const conclusion = page.locator('.topic-conclusion');
  await expect(conclusion).toContainText('当时对「' + byCase.get('speech.1').short + '」有其他理解');
  await expect(conclusion).toContainText(inquiries.get('speech').a.yes.yes);
  await expect(conclusion).not.toContainText('“”');
  await fits(page);
});

test('在报告答题卡改第一步后可以接着答，刷新后只补受影响的部分', async ({ page }) => {
  const key = inquiryKey('market');
  const { a, b, mixed } = inquiries.get('market');
  const start = reduceSurvey(opening(() => 'yes'), { type: 'pressure', topic: 'market', inquiry: true });
  const result = ['yes', 'yes', 'applies'].reduce(step, start);
  await open(page, result, 320);
  await click(page, '答题卡');
  const dialog = page.getByRole('dialog', { name: '答题卡' });
  await dialog.getByRole('searchbox').fill(a.scene);
  await expect(dialog.locator('#review-scene')).toHaveText(a.scene);
  page.once('dialog', confirm => confirm.accept());
  await dialog.getByRole('button', { name: '不支持', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await click(page, '继续压力测试');
  await checkScene(page, b);
  await click(page, '支持');
  await expect(page.locator('#survey-scene')).toHaveText(mixed.no.yes + '。');
  await click(page, '能，我也会用它判断类似的事');
  await expect(page.locator('.final-report')).toBeVisible();
  const revised = await saved(page);
  expect(revised.rounds[key].trail.map(row => row.choice)).toEqual(['no', 'yes', 'applies']);
  expect(revised.history.at(-1).round).toEqual(result.rounds[key]);
  expect(revised.run).toBeNull();
  await fits(page);
});

test('交错作答后上一题、暂停恢复与答题卡都遵循实际顺序', async ({ page }) => {
  const start = reduceSurvey(opening(() => 'yes'), { type: 'pressure' });
  const one = currentPrompt(start);
  const second = step(start, 'yes');
  const two = currentPrompt(second);
  expect(one.topic).not.toBe(two.topic);
  await open(page, start, 390);
  await checkScene(page, one);
  await click(page, '支持');
  await checkScene(page, two);
  await page.reload();
  await click(page, '上一题');
  await expect(page.locator('#survey-scene')).toHaveText(one.scene);
  await click(page, '不支持');
  await checkScene(page, two);
  await click(page, '支持');
  const third = currentPrompt(await saved(page));
  await click(page, '答题卡');
  await expect(page.locator('#review-scene')).toHaveText(two.scene);
  await click(page, '查看上一题');
  await expect(page.locator('#review-scene')).toHaveText(one.scene);
  await expect(page.locator('.answer-preview .chosen')).toContainText('不支持');
  await click(page, '关闭答题卡');
  await click(page, '先看结果');
  await page.reload();
  await expect(page.locator('.final-report')).toBeVisible();
  await page.getByRole('button', { name: /继续压力测试/ }).click();
  await checkScene(page, third);
  await fits(page);
});

test('常见手机宽度可查看全部议题，长倾向在目录和终报圆心内完整显示', async ({ page }) => {
  test.setTimeout(60000);
  for (const [width, side] of [[320, 'a'], [390, 'b']]) {
    const initial = opening(item => item.side === side ? 'yes' : 'no');
    const result = reduceSurvey(initial, { type: 'report' });
    await open(page, result, width);
    await expect(page.locator('.final-report')).toBeVisible();
    await fits(page);
    const dimensions = await page.evaluate(async () => {
      const measured = [];
      const next = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const label of document.querySelectorAll('button.wheel-label')) {
        label.click();
        await next();
        for (const node of document.querySelectorAll('.wheel-topics [data-subject]')) {
          node.click();
          await next();
          const center = document.querySelector('.wheel-center');
          const title = center.querySelector('strong');
          const caption = document.querySelector('.wheel-topics .topic-poles');
          const bounds = center.getBoundingClientRect();
          const fits = center.scrollWidth <= center.clientWidth + 1 && center.scrollHeight <= center.clientHeight + 1
            && title.getBoundingClientRect().width <= bounds.width + 1 && caption.scrollWidth <= caption.clientWidth + 1;
          measured.push({ id: node.dataset.subject, text: title.textContent, fits });
        }
      }
      return measured;
    });
    expect(dimensions.map(row => row.id).sort()).toEqual(topics.map(row => row.id).sort());
    expect(dimensions.filter(row => !row.fits)).toEqual([]);
    for (const row of dimensions) expect(row.text).toBe(inquiries.get(row.id).directions[side]);
    await click(page, '依据与原答');
    const directory = page.locator('.topic-directory .topic-entry');
    await expect(directory).toHaveCount(topics.length);
    expect(await directory.evaluateAll(nodes => nodes.filter(node => {
      const label = node.querySelector('.topic-name').getBoundingClientRect();
      const text = node.querySelector('.topic-direction').getBoundingClientRect();
      return node.scrollWidth > node.clientWidth + 1 || label.right > text.left || text.right > innerWidth;
    }).map(node => node.id))).toEqual([]);
    await fits(page);
    await page.keyboard.press('Escape');
    await click(page, '回看初答');
    await expect(page.locator('.topic-map .topic-select')).toHaveCount(topics.length);
    await fits(page);
  }
});
