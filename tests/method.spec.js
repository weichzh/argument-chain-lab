import { test, expect } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { byCase, byTopic } from '../src/lib/surveyBank.js';
import { schedule } from '../src/lib/adaptive/engine.js';
import { schools, referenceKinds } from '../src/data/surveySchools.js';
import { fieldReferences } from '../src/data/fieldReferences.js';
import { referenceReadings } from '../src/data/referenceReadings.js';
import { newStanceTest, readStanceTest, answerStance } from '../src/lib/stanceTest.js';
import { STORAGE_KEY } from '../src/lib/surveyStorage.js';
import { recordedInitial } from '../scripts/lib/survey/report-fixtures.mjs';
import openings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };
import roles from './fixtures/adaptive-roles.json' with { type: 'json' };
import { replayAdaptive } from './fixtures/replayAdaptive.js';

const initial = recordedInitial(openings.criticism, '2.1.0');
const firstQuestion = schedule({}).current.statement;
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
  await expect(page.locator('body')).not.toContainText(/逐题论证|题目列表|开始立场测试|核对推测|补答|初报|终报/);
  await click(page, '本地数据');
  await expect(page.getByRole('dialog')).not.toContainText(/旧版|新版|逐题论证|归档|AI 配置/);
  await page.keyboard.press('Escape');
  await click(page, '开始测试');
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('#proposition')).toHaveText(firstQuestion);
});

test('方法论参照目录展示核心主张、区分条件和阅读资料，查阅不改变答卷', async ({ page }) => {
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

test('对照示例演示不同的解释和追问，切换示例回答不写入答卷', async ({ page }) => {
  await page.goto('/#method-contrast');
  const example = page.getByRole('figure', { name: /对照示例/ });
  const original = await progress(page);
  await expect(example).toContainText('政府仍然改善民生，但现在禁止居民公开批评政府');
  const branches = [
    ['仍然接受', '同时反对禁令', '处境相同的政府'],
    ['不再接受', '解释不了这两次回答', '禁令本身'],
    ['还没想好', '没有在新情境中作出取舍', '想知道哪些事实'],
    ['不接受题设', '指出自己不接受的条件', '无法与其他条件同时成立'],
  ];
  await expect(example.locator('button')).toHaveText(branches.map(([label]) => label));
  for (const [label, explanation, follow] of branches) {
    await click(page, label);
    await expect(example.locator('[aria-pressed=true]')).toHaveText(label);
    await expect(example.locator('[aria-live]')).toContainText(explanation);
    await expect(example.locator('.example-follow')).toContainText(follow);
    expect(await progress(page)).toEqual(original);
  }
  await page.reload();
  await expect(example.locator('[aria-pressed=true]')).toHaveText('不再接受');
  expect(await progress(page)).toEqual(original);
});

test('方法论保留演讲禁令对照，可从正文回到当前测试核对具体情境', async ({ page }) => {
  await page.goto('/#method-conflict');
  const conflict = page.locator('section[aria-labelledby="method-conflict"]');
  await expect(conflict).toContainText('广场');
  await expect(conflict).toContainText('区分决定权和具体做法');
  await expect(conflict).toContainText('开放访谈还可以交换双方的主张');
  await click(page, '开始测试');
  await click(page, '支持');
  await click(page, '回到首页');
  await click(page, '完整方法论');
  await click(page, '继续测试');
  await click(page, '支持');
  await click(page, '支持');
  await click(page, '先看结果');
  const result = page.locator('#match-details');
  await page.getByRole('button', { name: '判断依据', exact: true }).click();
  await expect(result).toContainText('1 个通过情境核对');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '查看原答', exact: true }).click();
  const search = page.getByRole('searchbox', { name: '搜索原答' });
  await search.fill('无匹配的检索词');
  await expect(page.locator('.branch-record')).toHaveCount(0);
  await search.fill('常设');
  await expect(page.locator('.branch-record h3')).toHaveText(firstQuestion);
  const topic = await download(page, '下载单题记录');
  expect(topic.schema).toBe('stance-interview-topic');
  expect(topic.answers).toEqual([
    expect.objectContaining({ kind: 'opening', question: firstQuestion }),
    expect.objectContaining({ kind: 'followup', label: '支持' }),
    expect.objectContaining({ kind: 'followup', question: expect.stringContaining('按期举行选举') }),
  ]);
  await page.keyboard.press('Escape');
  const data = await download(page, '下载答卷');
  expect(data.answers[0].question).toBe(firstQuestion);
});

test('测试完成后从方法论查看答卷，可保存报告并预览分享内容', async ({ page }) => {
  const adaptive = replayAdaptive(roles.find(role => role.name === '最小政府'));
  await page.goto('/');
  await page.locator('.survey-homepage').waitFor();
  await page.evaluate(({ key, adaptive }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 11, view: 'landing', adaptive }));
  }, { key: STORAGE_KEY, adaptive });
  await page.reload();
  await expect(page.locator('.survey-homepage').getByRole('button')).toHaveText(['查看答卷', '访谈 Skill', '完整方法论']);
  await click(page, '完整方法论');
  await click(page, '查看答卷');
  await expect(page.locator('h1')).toHaveText('我的答卷');
  await click(page, '保存报告');
  await expect(page.getByRole('button', { name: '已保存', exact: true })).toBeVisible();
  await click(page, '分享报告');
  const preview = page.getByRole('dialog', { name: /^分享报告/ });
  await expect(preview).toBeVisible();
  await expect(preview.getByRole('button', { name: '复制链接' })).toBeVisible();
  await preview.getByRole('button', { name: '关闭' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '已保存', exact: true })).toBeVisible();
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
    await expect(question.locator('p')).toContainText('原答和补充说明留在本机');
    await page.locator('footer a').click();
    await expect(page.locator('h1')).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await click(page, '回到首页');
    expect(new URL(page.url()).hash).toBe('');
    await page.reload();
    await expect(page.locator('.survey-homepage')).toBeVisible();
  });
}

test('历史问卷可下载归档，从首页只续答当前测试，确认清除只影响本应用', async ({ page }) => {
  const priorKey = 'argument-chain-lab:progress:v10';
  const historicalKey = 'argument-chain-lab:progress:v8';
  const stance = newStanceTest();
  const stanceTest = answerStance(stance, { key: readStanceTest(stance).current.key, choice: 'yes', note: '仅归档保留的回答' });
  expect(stanceTest.answers).toHaveLength(1);
  const original = { storageVersion: 10, view: 'survey', modelVersion: '1.3.0', survey: initial,
    stanceTest, policyResults: { speech_restriction: { rootAnswer: 'no' } } };
  await page.goto('/');
  await page.evaluate(({ key, historicalKey, original }) => {
    localStorage.setItem(key, JSON.stringify(original));
    localStorage.setItem(historicalKey, '保留无法解析的源记录');
    localStorage.setItem('example:progress', 'preserve');
    sessionStorage.setItem('example:draft', 'preserve');
  }, { key: priorKey, historicalKey, original });
  await page.reload();
  const home = page.locator('.survey-homepage');
  await expect(home.getByRole('button')).toHaveText(['开始测试', '访谈 Skill', '完整方法论']);
  await click(page, '开始测试');
  await expect(page.locator('#proposition')).toHaveText(firstQuestion);
  await page.locator('.question-tools summary').click();
  await page.locator('.branch-question textarea').fill('我的测试草稿');
  await click(page, '回到首页');
  await page.reload();
  await expect(home.getByRole('button')).toHaveText(['继续测试', '访谈 Skill', '完整方法论']);
  await click(page, '继续测试');
  await expect(page.locator('.branch-question textarea')).toHaveValue('我的测试草稿');
  await click(page, '本地数据');
  const current = await download(page, '下载本地进度');
  expect(current.progress.adaptive).toEqual((await progress(page)).adaptive);
  expect(current.progress.adaptive.edition).toBe(9);
  expect(current.progress.survey ?? null).toBeNull();
  expect(JSON.stringify(current)).not.toContain('仅归档保留的回答');
  const records = await download(page, '下载归档记录');
  expect(records[priorKey].stanceTest).toEqual(original.stanceTest);
  expect(records[priorKey].policyResults).toEqual(original.policyResults);
  expect(records[priorKey].survey).toEqual(initial);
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
