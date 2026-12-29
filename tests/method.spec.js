import { test, expect } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { byCase, byTopic } from '../src/lib/surveyBank.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { predict } from '../src/lib/surveyEvidence.js';
import { profile } from '../src/lib/surveyReport.js';
import { schools, referenceKinds } from '../src/data/surveySchools.js';
import { fieldReferences } from '../src/data/fieldReferences.js';
import { referenceReadings } from '../src/data/referenceReadings.js';
import { newStanceTest, readStanceTest, answerStance } from '../src/lib/stanceTest.js';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';
import { recordedInitial, submitChoice } from '../scripts/lib/survey/report-fixtures.mjs';
import openings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };

const initial = recordedInitial(openings.criticism, '2.1.0');
const progress = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function download(page, name) {
  const event = page.waitForEvent('download');
  await click(page, name);
  return JSON.parse(await readFile(await (await event).path(), 'utf8'));
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('正文先论证、再给访谈步骤与工具，问答集中在末节', async ({ page }) => {
  await page.goto('/');
  await click(page, '完整方法论');
  expect(new URL(page.url()).hash).toBe('#method');
  await expect(page.locator('h1')).toHaveText('完整方法论');
  const sections = page.locator('article > section');
  const anchors = await sections.locator('h2').evaluateAll(titles => titles.map(title => '#' + title.id));
  const links = await page.locator('.method-contents a').evaluateAll(rows => rows.map(row => row.hash));
  expect(links).toEqual(anchors);
  expect(anchors.slice(-3)).toEqual(['#method-practice', '#method-tools', '#method-questions']);
  await expect(page.locator('section:not(:last-of-type) details')).toHaveCount(0);
  await expect(sections.last().locator('details')).toHaveCount(3);
  await expect(page.locator('main')).toContainText(byCase.get('power.1').statement);
  await expect(page.locator('main')).toContainText(byCase.get('power.8').statement);
  await expect(page.locator('#method-practice + p + ol > li')).toHaveCount(5);
  await expect(page.locator('section[aria-labelledby="method-practice"] dt')).toHaveText(['原判断', '条件变化', '本人原话', '未决问题']);
  for (const href of ['https://academic.oup.com/book/3196', 'https://plato.stanford.edu/entries/reflective-equilibrium/',
    'https://voteview.com/about', 'https://manifesto-project.wzb.eu/down/papers/Manifesto_Project_Party_Family_Handbook.pdf']) {
    await expect(page.locator('.method-source[href="' + href + '"]')).toHaveCount(1);
  }
  await expect(page.locator('body')).not.toContainText(/旧版|新版|逐题论证|题目列表|开始立场测试/);
  await click(page, '本地数据');
  await expect(page.getByRole('dialog')).not.toContainText(/旧版|新版|逐题论证|归档|AI 配置/);
  await page.keyboard.press('Escape');
  await click(page, '开始测试');
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('#survey-prompt')).toHaveText(byTopic.get('power').main.statement);
});

test('方法论参照目录采用实际的核心主张、区分条件和阅读资料，查阅不改变答卷', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 610 });
  await page.goto('/#method-references');
  await expect(page.locator('#method-references')).toBeInViewport();
  const original = await progress(page);
  const guide = page.locator('.reference-guide');
  const picker = guide.getByRole('combobox', { name: '查阅参照' });
  await expect(picker).toHaveValue('混合经济');
  await expect(guide).toContainText('市场竞争 · 企业自主 · 集体议价 · 再分配');
  const catalog = [...schools, ...fieldReferences];
  await expect(picker.locator('option')).toHaveCount(catalog.length);
  for (const { name, kind, core, idea, requires } of catalog) {
    await picker.selectOption(name);
    await expect(guide).toContainText(referenceKinds[kind]);
    await expect(guide).toContainText(idea);
    await expect(guide.locator('.method-source')).toHaveAttribute('href', referenceReadings.get(name).href);
    for (const [id, side] of Object.entries(core)) {
      await expect(guide.locator('dd').first()).toContainText(byTopic.get(id).poles[side === 'a' ? 0 : 1]);
    }
    if (requires) await expect(guide).toContainText(byCase.get(requires).short);
    await expect(guide).not.toContainText(/undefined|null/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await picker.selectOption('报应主义');
  await expect(guide).toContainText('对已经造成的伤害应付出相称的代价');
  await picker.selectOption('刑罚威慑论');
  await expect(guide).toContainText('服满刑期也不会增加威慑');
  expect(await progress(page)).toEqual(original);
});

test('示例按真实初答分支追问，推测可被撤回，两个流派按区分条件产生', async ({ page }) => {
  await page.goto('/#method-contrast');
  const example = page.getByRole('figure', { name: /对照示例/ });
  const original = await progress(page);
  const pressure = reduceSurvey(initial, { type: 'pressure', topic: 'power' });
  const first = currentPrompt(pressure);
  expect(first.kind).toBe('mandate');
  await expect(example).toContainText(first.scene + first.question);
  await expect(example.locator('button')).toHaveText(Object.values(first.options));
  const target = byCase.get('power.8');
  expect(initial.answers[target.id]).toBeUndefined();
  const lock = predict(initial, target);
  expect(lock.expected).toBe('yes');
  expect(lock.basis).toEqual([
    { id: 'power.1', choice: 'yes' },
    { id: 'power.2', choice: 'no' },
    { id: 'power.3', choice: 'yes' },
  ]);
  const branches = { yes: 'scope', no: 'difference', unsure: 'unclear', reject: undefined };
  for (const [choice, label] of Object.entries(first.options)) {
    const next = submitChoice(pressure, choice, '');
    const prompt = currentPrompt(next);
    expect(prompt?.kind).toBe(branches[choice]);
    await click(page, label);
    await expect(example.locator('[aria-pressed=true]')).toHaveText(label);
    await expect(example.locator('.example-follow')).toContainText(prompt?.question || '结束这组追问');
    if (choice === 'no') {
      expect(profile(next).headline).toBe('开明专制');
      expect(next.answers).toEqual(initial.answers);
      expect(byTopic.get('power').cases.every(item => !predict(next, item))).toBeTruthy();
    }
    if (choice === 'yes') expect(profile(next).headline).toBe('技术官僚主义');
    expect(await progress(page)).toEqual(original);
  }
  await page.reload();
  expect((await progress(page)).survey).toBeNull();
});

test('原情境答卷的演讲禁令案例继续核对决定权与做法', async ({ page }) => {
  await page.goto('/');
  await page.locator('.survey-homepage').waitFor();
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 10, view: 'survey', survey }));
  }, { key: STORAGE_KEY, survey: newSurvey('proposition') });
  await page.reload();
  await click(page, '支持');
  await click(page, '支持');
  await click(page, '先看结果');
  await page.locator('#mark-power').click();
  await click(page, '先谈这一项');
  await expect(page.locator('#survey-scene')).toContainText('广场演讲');
  await click(page, '由居民投票决定，撤销禁令');
  await expect(page.locator('#survey-prompt')).toHaveText('你更看重谁有决定权，还是这次的具体做法？');
  await click(page, '回到首页');
  await click(page, '完整方法论');
  await page.locator('a[href="#method-conflict"]').click();
  await expect(page.locator('section[aria-labelledby="method-conflict"]')).toContainText('开放访谈还可以交换双方的主张');
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test('方法论在 ' + width + 'px 下可定位、刷新、阅读与返回', async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 610 : 850 });
    await page.goto('/#method-comparison');
    const contents = page.getByRole('navigation', { name: '方法论目录' });
    const toggle = contents.locator('button');
    const chapter = page.locator('#method-comparison');
    await expect(chapter).toBeInViewport();
    await expect(contents.locator('[aria-current]')).toHaveAttribute('href', '#method-comparison');
    await page.reload();
    await expect(chapter).toBeInViewport();
    if (width <= 880) {
      await toggle.click();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toBeFocused();
    }
    for (const target of ['premises', 'contrast', 'revision', 'practice', 'questions']) {
      if (width <= 880) await toggle.click();
      await contents.locator('a[href="#method-' + target + '"]').click();
      const title = page.locator('#method-' + target);
      await expect(title).toBeInViewport();
      await expect(contents.locator('[aria-current]')).toHaveAttribute('href', '#method-' + target);
      if (width <= 880) {
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect((await title.boundingBox()).y).toBeGreaterThanOrEqual((await toggle.boundingBox()).height);
      }
    }
    const question = page.locator('article details').last();
    await question.locator('summary').click();
    await expect(question.locator('p')).toContainText('原答、原话和保留条件留在本机');
    await page.locator('footer a').click();
    await expect(page.locator('h1')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await click(page, '回到首页');
    expect(new URL(page.url()).hash).toBe('');
    await page.reload();
    await expect(page.locator('.survey-homepage')).toBeVisible();
  });
}

test('混合记录只续答有效测试，归档可以单独取回，确认清除只影响本应用', async ({ page }) => {
  const historicalKey = 'argument-chain-lab:progress:v8';
  const stance = newStanceTest();
  const stanceTest = answerStance(stance, { key: readStanceTest(stance).current.key, choice: 'yes', note: '仅归档保留的回答' });
  expect(stanceTest.answers).toHaveLength(1);
  const original = { storageVersion: 10, view: 'questionnaire', modelVersion: '1.3.0', survey: initial,
    stanceTest, policyResults: { speech_restriction: { rootAnswer: 'no' } } };
  await page.goto('/');
  await page.evaluate(({ key, historicalKey, original }) => {
    localStorage.setItem(key, JSON.stringify(original));
    localStorage.setItem(historicalKey, '保留无法解析的源记录');
    localStorage.setItem('example:progress', 'preserve');
    sessionStorage.setItem('example:draft', 'preserve');
  }, { key: STORAGE_KEY, historicalKey, original });
  await page.reload();
  await expect(page.locator('.survey-homepage')).toBeVisible();
  await click(page, '查看报告');
  await expect(page.locator('h1')).toHaveText('初步倾向');
  await page.reload();
  await click(page, '本地数据');
  const current = await download(page, '下载本地进度');
  expect(current.progress.survey).toEqual(initial);
  expect(JSON.stringify(current)).not.toContain('仅归档保留的回答');
  const records = await download(page, '下载归档记录');
  expect(records[STORAGE_KEY].stanceTest).toEqual(original.stanceTest);
  expect(records[STORAGE_KEY].policyResults).toEqual(original.policyResults);
  expect(records[STORAGE_KEY].survey).toBeUndefined();
  expect(records[historicalKey]).toBe('保留无法解析的源记录');
  await click(page, '清除本地数据');
  await click(page, '取消');
  expect(await download(page, '下载归档记录')).toEqual(records);
  await click(page, '清除本地数据');
  await click(page, '确认清除本地数据');
  await expect(page.locator('.survey-homepage')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), historicalKey)).toBeNull();
  expect(await page.evaluate(() => [localStorage.getItem('example:progress'), sessionStorage.getItem('example:draft')])).toEqual(['preserve', 'preserve']);
  expect((await progress(page)).archive).toBeUndefined();
});
