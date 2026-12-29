import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import {
  legacyHash, legacyReport, marketAndLabourReport, mixedEconomyReport, recordedInitial, reportFixture, submitChoice,
} from '../scripts/lib/survey/report-fixtures.mjs';
import openings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };
import originalOpenings from '../scripts/fixtures/survey-openings.json' with { type: 'json' };
import { answerLabel } from '../src/lib/surveyEvidence.js';
import { profile, reportGroups } from '../src/lib/surveyReport.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { describeSubjects, subjectSections } from '../src/lib/reportSubjects.js';
import { markers } from '../src/lib/reportArt.js';
import { directionNames } from '../src/data/reportDirections.js';
import { decodeReport, encodeReport, publicReport, shareChoices } from '../src/lib/reportSnapshot.js';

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
  const preview = name === '保存图片' && await button(page, '分享报告').isVisible();
  if (preview) {
    await click(page, '分享报告');
    await expect(page.locator('dialog img')).toBeVisible();
  }
  if (name === '下载报告' && await button(page, '更多操作').isVisible()) await click(page, '更多操作');
  const event = page.waitForEvent('download');
  await click(page, name);
  const file = await event;
  if (preview) await page.keyboard.press('Escape');
  return readFile(await file.path());
}

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map(error => error.message)).toEqual([]);
});

test('总标题保持一致，领域倾向和流派并列，跨领域参照单独显示', async ({ page }) => {
  const broad = reduceSurvey(recordedInitial(openings.workersCouncil, '2.1.0'), { type: 'report' });
  for (const answer of [conditional, broad]) {
    await openReport(page, answer);
    const position = profile(answer);
    await expect(page.locator('.school-heading h1')).toHaveText('立场');
    await expect(page.locator('.overall-school')).toHaveCount(Number(Boolean(position.overall)));
    if (position.overall) await expect(page.locator('.overall-school')).toHaveText('跨领域参照社会民主主义');
    await expect(page.locator('.overall-missing')).toHaveCount(Number(!position.overall));
    if (!position.overall) await expect(page.locator('.overall-missing')).toHaveText('暂未找到跨领域参照');
    await expect(page.locator('.match-contrast:visible, .reference-detail:visible, .field-detail:visible')).toHaveCount(0);
    await expect(page.locator('.report-hero')).not.toContainText(/分领域立场|认同|前一项|后一项|四象限/);
    for (const field of position.fields) {
      const row = page.locator('[data-domain="' + field.id + '"]');
      if (field.signals.length) {
        await expect(row.locator('.field-signals span')).toHaveText(field.signals.map(signal => signal.direction));
        const marks = await row.locator('.field-signals svg').evaluateAll(nodes => nodes.map(node => node.dataset.tone));
        const topics = describeSubjects(position.groups);
        expect(marks).toEqual(field.signals.map(signal => topics.find(item => item.id === signal.id).tone));
      } else await expect(row.locator('.field-signals, .field-unknown')).toHaveText(field.tendency);
      await expect(row.locator('.field-school')).toHaveCount(Number(Boolean(field.match)));
      if (field.match) await expect(row.locator('.field-school')).toHaveText(field.match.name);
    }
    await click(page, '依据与原答');
    await expect(page.locator('.reference-detail > h3')).toContainText(position.headline);
    await expect(page.locator('.match-contrast')).toBeVisible();
  }
});

test('议题图、初答和领域摘要共用方向符号，切换报告不改变立场', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openReport(page, conditional);
  const legend = page.locator('.report-legend span');
  const names = ['左', '右', '自由', '权威', '未定', '未答'];
  await expect(legend).toHaveText(names);
  const sections = subjectSections(profile(conditional).groups);
  const selected = { market: 'right', labour: 'left', borders: 'liberty', assembly: 'authority' };
  const locations = sections.flatMap((section, index) => section.items.flatMap((item, offset) => {
    if (!selected[item.id]) return [];
    expect(item.tone).toBe(selected[item.id]);
    const angle = (index + 0.82 * ((offset + 0.5) / section.items.length - 0.5)) * 2 * Math.PI / sections.length;
    return [{ id: item.id, x: 0.5 + 202 / 512 * Math.sin(angle), y: 0.5 - 202 / 512 * Math.cos(angle) }];
  }));
  expect(locations).toHaveLength(4);
  const colors = await page.locator('.wheel-face canvas').evaluate((element, locations) => {
    const context = element.getContext('2d');
    return locations.map(({ x, y }) => Array.from(context.getImageData(x * element.width, y * element.height, 1, 1).data));
  }, locations);
  for (const [index, { id }] of locations.entries()) {
    const expected = Buffer.from(markers[selected[id]].ink.slice(1), 'hex');
    const [r, g, b, alpha] = colors[index];
    expect(alpha, id).toBeGreaterThan(200);
    for (const [i, channel] of [r, g, b].entries()) expect(Math.abs(channel - expected[i]), id).toBeLessThan(3);
  }
  await click(page, '回看初答');
  await expect(legend).toHaveText(names);
  const first = describeSubjects(reportGroups(conditional, true));
  const tiles = page.locator('.topic-map .topic-select .direction-mark');
  const tones = await tiles.evaluateAll(nodes => nodes.map(node => node.dataset.tone));
  expect(tones).toEqual(first.map(item => item.tone));
  expect(new Set(tones)).toEqual(new Set(Object.keys(markers)));
  await click(page, '回到最终报告');
  await expect(page.locator('.field-positions #field-economy .field-signals span')).toHaveText(['市场竞争', '集体议价', '保留所得']);
  expect((await state(page)).survey).toEqual(conditional);
});

for (const initial of [false, true]) {
  test((initial ? '初报' : '终报') + '目录的 84 个议题逐项打开，方向、原答和返回焦点都对应同一项', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: initial ? 320 : 1280, height: 810 });
    await openReport(page, conditional);
    if (initial) await click(page, '回看初答');
    const before = await state(page);
    const groups = reportGroups(before.survey, initial);
    const subjects = describeSubjects(groups);
    await click(page, initial ? '全部议题' : '依据与原答');
    const entries = page.locator('.topic-directory .topic-entry');
    await expect(entries).toHaveCount(84);
    await expect(page.locator('.survey-report details, .report-sheet')).toHaveCount(0);
    if (initial) {
      await page.locator('#entry-finance').click();
      const title = page.locator('#reading-title');
      await expect(title).toHaveText('金融投资如何限制风险');
      expect(await title.evaluate(el => el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)))).toBe(true);
      await expect(page.locator('.report-start')).toBeHidden();
      await click(page, '返回全部议题');
    }
    const actual = await page.evaluate(async () => {
      const topics = [...document.querySelectorAll('.topic-directory .topic-entry')].map(node => node.id);
      const results = {};
      const next = () => new Promise(requestAnimationFrame);
      for (const id of topics) {
        const entry = document.getElementById(id);
        const kind = entry.dataset.kind;
        const tone = entry.querySelector('.direction-mark')?.dataset.tone || 'empty';
        entry.click();
        await next();
        const pane = document.querySelector('.survey-evidence');
        const topic = pane.dataset.topic;
        const title = document.getElementById('reading-title').textContent;
        const answers = [...pane.querySelectorAll('[aria-label="修改回答"]')].map(button => button.textContent);
        const fits = document.documentElement.scrollWidth <= innerWidth;
        document.querySelector('.reading-back').click();
        await next();
        results[entry.dataset.subject] = { topic, title, kind, tone, answers, fits, focused: document.activeElement.id === id };
      }
      return results;
    });
    expect(Object.keys(actual)).toHaveLength(subjects.length);
    for (const { id, title, kind, tone } of subjects) {
      const group = groups.find(row => row.topic.id === id);
      expect(actual[id], id).toEqual({ topic: id, title, kind, tone, answers: group.rows.map(answerLabel), fits: true, focused: true });
    }
    expect(await state(page)).toEqual(before);
  });
}

test('六个领域在桌面保持原位，连续翻阅只经过当前范围，返回保留来源', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 840 });
  await openReport(page, conditional);
  const fields = page.locator('.field-positions > button');
  const positions = () => fields.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  const original = await positions();
  const groups = profile(conditional).groups;
  for (const field of profile(conditional).fields) {
    await page.locator('#field-' + field.id).click();
    await expect(page.locator('#reading-title')).toHaveText(field.title);
    expect(await positions()).toEqual(original);
    const topics = subjectSections(groups).filter(section => section.domain === field.id).flatMap(row => row.items);
    const directory = page.locator('.topic-directory .topic-entry');
    const listed = await directory.evaluateAll(nodes => nodes.map(node => node.dataset.subject));
    expect(new Set(listed)).toEqual(new Set(topics.map(item => item.id)));
  }
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#reading-title')).toHaveText('政治制度');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#reading-title')).toHaveText('国际与边界');
  const last = page.locator('.topic-directory .topic-entry').last();
  await last.click();
  await button(page, '下一议题').press('Enter');
  const topic = page.locator('.survey-evidence');
  const section = subjectSections(groups).filter(section => section.domain === 'international').flatMap(row => row.items);
  const ordered = [...section.filter(item => item.kind !== 'empty'), ...section.filter(item => item.kind === 'empty')];
  await expect(topic).toHaveAttribute('data-topic', ordered[0].id);
  await page.keyboard.press('Enter');
  await expect(topic).toHaveAttribute('data-topic', ordered[1].id);
  await page.keyboard.press('ArrowLeft');
  await expect(topic).toHaveAttribute('data-topic', ordered[0].id);
  await page.keyboard.press('Escape');
  await expect(last).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(fields.last()).toBeFocused();
  await expect(page.locator('.report-wheel')).toBeVisible();
  expect(await positions()).toEqual(original);
  expect((await state(page)).survey).toEqual(conditional);
});

test('侧重其他领域的取舍归回对应的目录，读完原答回到原来的滚动位置', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 690 });
  await openReport(page, conditional);
  await click(page, '依据与原答');
  await expect(page.locator('.reference-detail')).not.toContainText('遗产税');
  const choice = page.locator('[data-area="economy"] .match-row').filter({ hasText: '大额遗产税率' });
  await choice.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => scrollY);
  expect(scroll).toBeGreaterThan(0);
  await choice.click();
  await expect(page.locator('.match-detail')).toContainText('遗产税');
  await expect(page.locator('.match-detail')).not.toContainText('公开批评');
  await click(page, '返回依据与原答');
  await expect(choice).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await click(page, '返回立场');
  await expect(button(page, '依据与原答')).toBeFocused();
});

test('跨领域参照的相关议题只取自实际依据，翻阅后关闭弹层保留原页', async ({ page }) => {
  const broad = reduceSurvey(recordedInitial(openings.workersCouncil, '2.1.0'), { type: 'report' });
  await openReport(page, broad);
  const overall = page.locator('#overall');
  await overall.click();
  const links = page.locator('.related-topics .topic-entry');
  expect(await links.evaluateAll(nodes => nodes.map(node => node.dataset.subject))).toEqual(['power', 'labour', 'income', 'welfare']);
  await links.last().click();
  await click(page, '下一议题');
  await expect(page.locator('.survey-evidence')).toHaveAttribute('data-topic', 'power');
  await click(page, '答题卡');
  await page.keyboard.press('Escape');
  await expect(page.locator('.answer-sheet')).toHaveCount(0);
  await expect(page.locator('.survey-evidence')).toHaveAttribute('data-topic', 'power');
  await page.keyboard.press('Escape');
  await expect(links.last()).toBeFocused();
  await click(page, '返回立场');
  await expect(overall).toBeFocused();
  expect((await state(page)).survey).toEqual(broad);
});

test('相同的初答和不同的量刑理由保留同一跨领域参照，各处依据与分享范围相符', async ({ page }) => {
  const initial = recordedInitial(originalOpenings.desert, '2.0.1');
  for (const [expected, path] of [['报应主义', ['principle', 'no', 'required']], ['刑罚威慑论', ['outcome', 'yes', 'condition']]]) {
    let state = reduceSurvey(initial, { type: 'pressure', topic: 'justice' });
    for (const choice of path) state = submitChoice(state, choice, '');
    const result = reduceSurvey(state, { type: 'report' });
    expect(profile(result).headline).toBe(expected);
    await openReport(page, result);
    await expect(page.locator('#field-rights')).toContainText(expected);
    await page.locator('#overall').click();
    await expect(page.locator('.reference-detail > h3')).toContainText('自由民主主义');
    await expect(page.locator('.reference-detail')).not.toContainText(expected);
    await expect(page.locator('.related-topics #entry-justice')).toHaveCount(0);
    await click(page, '返回立场');
    await click(page, '分享报告');
    const scope = page.getByRole('combobox', { name: '分享范围' });
    await expect(scope).toHaveValue('overall');
    await expect(page.locator('dialog img')).toHaveAttribute('alt', /^自由民主主义，/);
    await scope.selectOption('rights');
    await expect(page.locator('dialog img')).toHaveAttribute('alt', new RegExp('^公民权利 · ' + expected + '，'));
    await click(page, '关闭');
  }
});

test('在判断依据页通过答题卡改答后回到更新的总览，旧判断不留在页面上', async ({ page }) => {
  await openReport(page, conditional);
  await page.locator('#field-government').click();
  await page.locator('.match-row').filter({ hasText: '禁止公开批评' }).click();
  await expect(page.locator('.match-detail')).toBeVisible();
  await click(page, '答题卡');
  await page.locator('.answer-sheet .survey-options button').first().click();
  await expect(page.locator('.report-reader, .match-detail')).toHaveCount(0);
  await expect(page.locator('#field-government')).toContainText('技术官僚主义');
  await page.locator('#field-government').click();
  await expect(page.locator('.reference-detail > h3')).toContainText('技术官僚主义');
  await expect(page.locator('.reference-detail')).not.toContainText('我就不支持它免于定期改选');
});

test('删除权与知情权按记录处置权区分，单题、领域筛选和初答共用这一解释', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const survey = reduceSurvey(recordedInitial(openings.hearingResident, '2.1.0'), { type: 'report' });
  await openReport(page, survey);
  await page.locator('[data-section="expression"]').click();
  await page.locator('[data-subject="records"]').click();
  const question = '公开记录上是否留名，由本人还是公共机构决定？';
  await expect(page.locator('.wheel-topics .topic-question')).toHaveText(question);
  await expect(page.locator('.wheel-topics .topic-poles small')).toHaveText(['自由', '权威']);
  await expect(page.locator('.wheel-topics [data-subject="records"] .direction-mark')).toHaveAttribute('data-tone', 'authority');
  await click(page, '看原答');
  const sheet = page.locator('.report-reader');
  await expect(sheet).toHaveAccessibleName('个人记录能否删除');
  await expect(sheet.locator('[data-topic]')).toHaveCount(1);
  await expect(sheet.locator('.topic-question')).toHaveText(question);
  await expect(sheet.getByRole('button', { name: '修改回答' })).toHaveCount(2);
  await expect(sheet.locator('.topic-poles')).toHaveClass(/\bb\b/);
  await page.keyboard.press('Escape');
  await expect(button(page, '看原答')).toBeFocused();
  await click(page, '依据与原答');
  const filter = sheet.getByRole('combobox', { name: '选择领域' });
  await expect(filter).toHaveValue('');
  await expect(sheet.locator('[data-area]')).toHaveCount(6);
  await filter.selectOption('rights');
  await expect(sheet.locator('[data-area]')).toHaveCount(1);
  await expect(sheet.locator('[data-area]')).toHaveAttribute('data-area', 'rights');
  await expect(sheet.locator('#reading-title')).toHaveText('公民权利');
  await expect(sheet.locator('.reference-detail > h3')).toHaveText('公民自由主义');
  await sheet.locator('#entry-records').click();
  await expect(sheet.locator('.topic-question')).toHaveText(question);
  await click(page, '返回公民权利');
  await click(page, '返回依据与原答');
  await expect(filter).toBeFocused();
  await filter.selectOption('society');
  await expect(sheet.locator('[data-topic="records"]')).toHaveCount(0);
  await expect(sheet.locator('.reference-detail > h3')).toContainText('多元文化主义');
  await expect(sheet.locator('[data-area]')).toHaveAttribute('data-area', 'society');
  await click(page, '返回依据与原答');
  await filter.selectOption('future');
  await expect(sheet.locator('[data-topic="records"], .reference-detail')).toHaveCount(0);
  await expect(sheet.locator('[data-area]')).toHaveAttribute('data-area', 'future');
  await click(page, '返回依据与原答');
  await click(page, '返回立场');
  await expect(button(page, '依据与原答')).toBeFocused();
  await click(page, '回看初答');
  const record = page.locator('.survey-evidence[data-topic="records"]');
  await page.locator('#mark-records').click();
  await expect(record.locator('.topic-question')).toHaveText(question);
  await expect(record.locator('.topic-poles small')).toHaveText(['自由', '权威']);
  expect((await state(page)).survey.answers).toEqual(survey.answers);
});

test('报告底栏可用键盘操作，关掉菜单和面板后保留位置与答卷', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReport(page, conditional);
  const more = button(page, '更多操作');
  const footer = page.locator('.report-footer');
  await footer.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => scrollY);
  await more.press('Enter');
  const actions = footer.locator('.report-more');
  await expect(actions).toBeInViewport({ ratio: 1 });
  await expect(actions.getByRole('button')).toHaveText(['下载报告', '完整方法论', '访谈 Skill', '重新测试']);
  await page.keyboard.press('Escape');
  await expect(actions).toBeHidden();
  await expect(more).toBeFocused();
  for (const label of ['依据与原答', '核对与补答']) {
    await button(page, label).press('Enter');
    const header = label === '依据与原答' ? page.locator('.reading-header') : page.getByRole('dialog', { name: label });
    await expect(header.locator('h2').first()).toBeFocused();
    await expect(header).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(button(page, label)).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
  }
  expect((await state(page)).survey).toEqual(conditional);
});

test('核对中途查看立场，保留继续核对和返回原压力测试的路径', async ({ page }) => {
  const pending = reduceSurvey(conditional, { type: 'verify', mode: 'blind' });
  const paused = reduceSurvey(pending, { type: 'report' });
  await openReport(page, paused);
  await click(page, '继续核对');
  expect((await state(page)).survey.check).toEqual(pending.check);
  await click(page, '先看结果');
  await click(page, '依据与原答');
  await click(page, '继续压力测试');
  const resumed = (await state(page)).survey;
  expect(resumed.phase).toBe('pressure');
  expect(resumed.run).toEqual(conditional.run);
  expect(resumed.answers).toEqual(conditional.answers);
});

test('点选议题、切换全部方向、定位原答都保留答卷', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReport(page, conditional);
  await expect(page.locator('.school-heading h1')).toHaveText('立场');
  await expect(page.locator('.field-positions button')).toHaveCount(6);
  await expect(page.locator('[data-domain="government"]')).toContainText('开明专制');
  await expect(page.locator('[data-domain="government"] .field-signals')).toContainText('精英治理');
  await expect(page.locator('[data-domain="international"]')).toContainText('世界主义');
  await page.locator('#field-government').click();
  await expect(page.locator('.match-row').filter({ hasText: '条件' })).toContainText('禁止公开批评');
  await click(page, '返回立场');
  const topics = describeSubjects(profile(conditional).groups);
  await expect(page.locator('.wheel-center strong')).toHaveText(topics.filter(item => item.kind !== 'empty').length + ' / ' + topics.length);
  await expect(page.locator('.report-sheet[open], .report-more:popover-open, .final-report > details')).toHaveCount(0);
  await expect(button(page, '保存图片')).toHaveCount(0);
  const labels = page.locator('.wheel-label');
  const sections = subjectSections(profile(conditional).groups);
  const counts = sections.map(({ items }) => items.filter(row => row.kind !== 'empty').length + '/' + items.length);
  await expect(labels).toHaveText(sections.map(row => row.label));
  await click(page, '看覆盖');
  await expect(labels).toHaveText(counts);
  await click(page, '看分组');
  const covered = [];
  for (let index = 0; index < sections.length; index++) {
    await labels.nth(index).press('Enter');
    await expect(labels.nth(index)).toHaveAttribute('aria-pressed', 'true');
    const { domain, items } = sections[index];
    await expect(page.locator('.field-positions button[aria-pressed="true"]')).toHaveAttribute('data-domain', domain);
    const topics = page.locator('.wheel-topics [data-subject]');
    await expect(topics).toHaveCount(items.length);
    for (const [i, item] of items.entries()) {
      await topics.nth(i).press('Enter');
      await expect(topics.nth(i)).toHaveAttribute('data-subject', item.id);
      await expect(topics.nth(i).locator('.topic-mark')).toHaveClass('topic-mark ' + item.kind);
      await expect(topics.nth(i).locator('.direction-mark')).toHaveAttribute('data-tone', item.tone);
      await expect(page.locator('.wheel-topics .topic-poles .direction-mark')).toHaveCount(2);
      expect(await page.locator('.wheel-topics .topic-poles .direction-mark').evaluateAll(marks => marks.map(m => m.dataset.tone))).toEqual(item.tones);
      await expect(page.locator('.wheel-topics .topic-question')).toHaveText(item.question);
      await expect(page.locator('.wheel-topics .topic-poles small')).toHaveText(item.tones.map(tone => directionNames[tone]));
      await expect(page.locator('.wheel-center strong')).toHaveText(item.direction);
      await expect(page.locator('.wheel-topics .topic-poles')).toContainText(item.poles[0]);
      await expect(page.locator('.wheel-topics .topic-poles')).toContainText(item.poles[1]);
      await expect(button(page, '看原答')).toHaveCount(item.kind === 'empty' ? 0 : 1);
      covered.push(item.id);
    }
    await page.keyboard.press('Escape');
    await expect(labels.nth(index)).toHaveAttribute('aria-pressed', 'false');
  }
  expect(new Set(covered).size).toBe(84);
  const canvas = await page.locator('.wheel-face canvas').boundingBox();
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.18);
  await expect(labels.first()).toHaveAttribute('aria-pressed', 'true');
  await click(page, '看原答');
  await expect(page.getByRole('region', { name: '谁决定执政者的去留' }).locator('h2')).toBeFocused();
  await expect(page.locator('.report-reader [data-topic]')).toHaveCount(1);
  await expect(page.locator('.survey-evidence[data-topic="power"]')).toContainText('我的私人理由');
  expect((await state(page)).survey).toEqual(conditional);
  await checkWidth(page);
});

for (const width of [320, 1280]) {
  test.describe(width + 'px · 终报外圈', () => {
    test.use({ viewport: { width, height: 840 }, hasTouch: width === 320, reducedMotion: 'reduce' });

    test('84 个标记逐一选中对应的原议题', async ({ page }) => {
      await openReport(page, conditional);
      const canvas = page.locator('.wheel-face canvas');
      await canvas.scrollIntoViewIfNeeded();
      const sections = subjectSections(profile(conditional).groups);
      for (const [index, section] of sections.entries()) {
        for (const [offset, item] of section.items.entries()) {
          const box = await canvas.boundingBox();
          const angle = (index + 0.82 * ((offset + 0.5) / section.items.length - 0.5)) * 2 * Math.PI / sections.length;
          const x = box.x + box.width * (0.5 + 202 / 512 * Math.sin(angle));
          const y = box.y + box.height * (0.5 - 202 / 512 * Math.cos(angle));
          if (width === 320) await page.touchscreen.tap(x, y);
          else {
            await page.mouse.move(x, y);
            await expect(page.locator('.wheel-center > span')).toHaveText(item.label);
            await page.mouse.click(x, y);
          }
          await expect(page.locator('.wheel-topics [aria-pressed="true"]')).toHaveAttribute('data-subject', item.id);
        }
      }
      expect((await state(page)).survey).toEqual(conditional);
    });
  });
}

test('选择领域后分享对应立场，改答更新图片并保留原存档', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openReport(page, conditional);
  await click(page, '保存报告');
  await expect(button(page, '已保存')).toBeVisible();
  const original = await download(page, '保存图片');
  const field = page.locator('[data-domain="international"]');
  await field.hover();
  await expect(page.locator('.wheel-label[data-current="true"]')).toHaveCount(2);
  await field.click();
  await expect(page.locator('.report-wheel')).toBeHidden();
  await expect(field).toHaveAttribute('aria-pressed', 'true');
  await expect(field).toContainText('世界主义');
  await expect(page.locator('.report-reader .reference-detail > p')).toHaveText(profile(conditional).fields.find(row => row.id === 'international').match.idea);
  await expect(page.locator('.report-hero > .reference-detail')).toHaveCount(0);
  await expect(button(page, '已保存')).toBeVisible();
  await click(page, '分享报告');
  await expect(page.locator('#share-title')).toHaveText('分享报告 · 国际与边界');
  await click(page, '复制链接');
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('已复制分享链接');
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  const excerpt = decodeReport(url.hash);
  expect(excerpt).toEqual(shareChoices(conditional).fields.get('international'));
  expect(excerpt.headline).toBe('国际与边界 · 世界主义');
  expect(excerpt.agreement).not.toContain('私人理由');
  await page.keyboard.press('Escape');
  expect((await download(page, '保存图片')).equals(original)).toBe(false);
  await field.click();
  expect((await download(page, '保存图片')).equals(original)).toBe(true);
  await click(page, '答题卡');
  await page.locator('.answer-sheet .survey-options button').first().click();
  await expect(page.locator('[data-domain="government"]')).toContainText('技术官僚主义');
  await expect(button(page, '保存报告')).toBeVisible();
  expect((await download(page, '保存图片')).equals(original)).toBe(false);
  expect(await savedCount(page)).toBe(1);
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('[data-domain="government"]')).toContainText('开明专制');
  expect((await download(page, '保存图片')).equals(original)).toBe(true);
});

test('保存的完整报告可在重测后只读查看，删除和清空互不混淆', async ({ page }) => {
  await openReport(page, personal);
  await click(page, '保存报告');
  await expect(page.getByText(/已保存完整答卷/)).toBeVisible();
  await page.reload();
  await expect(button(page, '已保存')).toBeVisible();
  expect(await savedCount(page)).toBe(1);
  page.once('dialog', dialog => dialog.accept());
  await click(page, '更多操作');
  await click(page, '重新测试');
  await click(page, currentPrompt(newSurvey()).options.a);
  const current = (await state(page)).survey;
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(button(page, '重新测试')).toHaveCount(0);
  await expect(button(page, '更多操作')).toHaveCount(0);
  await expect(button(page, '下载报告')).toBeVisible();
  await click(page, '依据与原答');
  await expect(page.locator('.match-row').filter({ hasText: privateText })).toHaveCount(1);
  await page.locator('#entry-power').click();
  await expect(page.locator('.survey-evidence')).toContainText(privateText);
  await expect(button(page, '修改回答')).toHaveCount(0);
  await expect(button(page, '修改这一步')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await click(page, '返回立场');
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
  await expect(dialog).toContainText('链接和图片只展示制度安排和一条认同');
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
  await click(page, '更多操作');
  await click(page, '重新测试');
  await click(page, currentPrompt(newSurvey()).options.b);
  const before = await storage(page);
  const active = (await state(page)).survey;
  await page.goto(url);
  await expect(page.locator('.shared-report')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(privateText);
  await expect(page.locator('.report-reader, .survey-data, .survey-checks, .report-wheel, .match-row, details')).toHaveCount(0);
  await expect(page.locator('.shared-report h1')).toHaveAccessibleName(card.headline);
  await expect(page.locator('.shared-domain')).toHaveText('政治制度');
  await expect(page.locator('.shared-agreement h2')).toHaveText('认同');
  await expect(page.locator('.shared-agreement p')).toHaveText(card.agreement);
  expect(await storage(page)).toEqual(before);
  await page.reload();
  await expect(page.locator('.shared-report h1')).toHaveAccessibleName(card.headline);
  expect(await storage(page)).toEqual(before);
  await click(page, '我也来测');
  await expect(page.locator('.survey-question')).toBeVisible();
  expect((await state(page)).survey).toEqual(active);
});

test('旧链接在原历史记录中换为精简地址，旧存档仍能查看个人报告并分享精简图片', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReport(page, conditional);
  const publicUrl = new URL(encodeReport(decodeReport(legacyHash)), page.url()).href;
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
  await expect(page.locator('.shared-domain')).toHaveCount(0);
  await checkWidth(page);
  expect((await download(page, '保存图片')).equals(original)).toBe(false);
  expect(await storage(page)).toEqual(before);
  await page.goBack();
  await expect(page).toHaveURL(publicUrl);
  await page.goBack();
  await expect(page.locator('.final-report')).toBeVisible();
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.report-wheel')).toBeVisible();
  await click(page, '依据与原答');
  await expect(page.locator('.match-contrast')).toContainText(legacyReport.limit);
  await click(page, '返回立场');
  expect((await download(page, '保存图片')).equals(original)).toBe(true);
  await click(page, '分享报告');
  await expect(page.locator('dialog img')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('只展示制度安排和一条认同');
  expect(await savedCount(page)).toBe(1);
});

test('同一流派和认同下，私人取舍及议题图变化不影响链接与图片', async ({ page }) => {
  const confirmed = reportFixture('yes', '');
  expect(describeSubjects(profile(confirmed).groups)).not.toEqual(describeSubjects(profile(personal).groups));
  expect(encodeReport(publicReport(confirmed))).toBe(encodeReport(publicReport(personal)));
  await openReport(page, confirmed);
  await click(page, '依据与原答');
  await expect(page.locator('.match-row').filter({ hasText: '禁止公开批评' })).toHaveCount(1);
  await click(page, '返回立场');
  const first = await download(page, '保存图片');
  await openReport(page, personal);
  await click(page, '依据与原答');
  await expect(page.locator('.match-row').filter({ hasText: privateText })).toHaveCount(1);
  await click(page, '返回立场');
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
  const image = await download(page, '保存图片');
  expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 1500]);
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
  await click(page, '依据与原答');
  const row = page.locator('.match-row').filter({ hasText: '原话' });
  for (const width of [320, 390, 768, 890, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row.locator('span')).toContainText(note);
    expect((await row.boundingBox()).height).toBeLessThan(190);
    await checkWidth(page);
  }
  await page.keyboard.press('Escape');
  const first = await download(page, '保存图片');
  expect(first.readUInt32BE(16)).toBe(1200);
  await openReport(page, personal);
  const second = await download(page, '保存图片');
  expect(first.equals(second)).toBe(true);
  await click(page, '分享报告');
  await expect(page.locator('dialog img')).toBeVisible();
  await checkWidth(page);
  await click(page, '关闭');
  await click(page, '依据与原答');
  await row.click();
  await expect(page.locator('.match-detail')).toContainText(privateText);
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
  test('小屏追问保留上次选择，展开前文可读完整题干', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openReport(page, conditional);
    await click(page, '继续压力测试');
    const options = page.locator('.survey-options button');
    await expect(options).toHaveCount(6);
    await expect(options.last()).toBeInViewport({ ratio: 1 });
    await expect(button(page, '先到这里')).toBeInViewport({ ratio: 1 });
    const recall = page.locator('.survey-recall');
    await expect(recall.getByText('你选了「不支持」')).toBeVisible();
    const scene = recall.locator('.recall-question').last();
    await expect(scene).toBeHidden();
    await recall.locator('.survey-recall-history > summary').tap();
    await expect(scene).toBeVisible();
    await expect(scene).toContainText('不经定期选举长期执政');
    await checkWidth(page);
  });

  test('初报一屏列出所有议题，从末项查看原答后回到原位置', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openReport(page, conditional);
    await click(page, '回看初答');
    const map = page.locator('.topic-map');
    await expect(map.locator('.topic-select:visible')).toHaveCount(84);
    await expect(map).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.report-start .survey-main')).toBeInViewport({ ratio: 1 });
    const domain = map.locator('.topic-domain').last();
    const topic = domain.locator('.topic-select:not([data-kind="empty"])').last();
    const id = await topic.getAttribute('data-topic');
    const pos = await topic.boundingBox();
    await topic.tap();
    await expect(page.locator('.survey-evidence')).toHaveAttribute('data-topic', id);
    await expect(page.locator('.survey-evidence h3')).toBeInViewport({ ratio: 1 });
    await button(page, '返回初步倾向').tap();
    await expect(topic).toBeFocused();
    expect(await topic.boundingBox()).toEqual(pos);
    await expect(map.locator('details')).toHaveCount(0);
    await checkWidth(page);
  });

  test('领域单独阅读，连续切换后可从分享预览返回原答卷', async ({ page }) => {
    await openReport(page, conditional);
    const field = page.locator('[data-domain="government"]');
    await field.tap();
    await expect(field).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.report-reader .match-row')).toHaveCount(2);
    await expect(page.locator('.report-reader .match-row').last()).toBeInViewport({ ratio: 1 });
    await button(page, '下一领域').tap();
    await expect(page.locator('#reading-title')).toHaveText('公民权利');
    await button(page, '下一领域').tap();
    await expect(field).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#field-economy')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.report-reader .field-detail')).toBeVisible();
    await button(page, '分享报告').tap();
    await expect(page.getByRole('dialog')).toContainText('倾向和一条认同');
    await click(page, '关闭');
    await page.keyboard.press('Escape');
    await expect(field).toBeFocused();
    await expect(page.locator('.report-reader')).toHaveCount(0);
    await expect(page.locator('.reference-detail:visible, .match-row:visible')).toHaveCount(0);
    expect((await state(page)).survey).toEqual(conditional);
    await checkWidth(page);
  });

  test('轻触图心和议题无需悬停，关闭预览后保留选择', async ({ page }) => {
    await openReport(page, conditional);
    await page.locator('.wheel-center').tap();
    const power = page.locator('.wheel-label').first();
    await expect(power).toHaveText('2/7');
    await power.tap();
    await expect(page.locator('.wheel-center strong')).toHaveText('精英治理');
    await expect(button(page, '看原答')).toBeVisible();
    await button(page, '分享报告').tap();
    await expect(page.locator('dialog img')).toBeVisible();
    const bounds = await page.getByRole('dialog').evaluate(el => ({
      width: el.clientWidth, content: el.scrollWidth, bottom: el.getBoundingClientRect().bottom,
    }));
    expect(bounds.content).toBeLessThanOrEqual(bounds.width);
    expect(bounds.bottom).toBeLessThanOrEqual(640);
    await button(page, '关闭').tap();
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await checkWidth(page);
  });
});

for (const width of [320, 1280]) {
  test(width + 'px · 检索当前报告里的题目和原话，返回后保留检索词和焦点', async ({ page }) => {
    await page.setViewportSize({ width, height: 680 });
    const note = '只有错过灌溉季才考虑有偿强制许可。';
    const { result } = mixedEconomyReport(note);
    await openReport(page, result);
    const original = await state(page);
    await expect(page.locator('#field-economy')).toContainText('混合经济');
    await expect(page.locator('#field-society')).toContainText('福利国家');
    await expect(page.locator('.overall-missing')).toBeVisible();
    await click(page, '依据与原答');
    const input = page.getByRole('searchbox', { name: '检索当前报告' });
    for (const [query, topic, text] of [
      ['遗产税', 'income', '当地对大额遗产按一成征税'],
      ['企业的所有权', 'labour', '低息贷款'],
      ['有偿强制许可', 'patents', note],
    ]) {
      await input.fill(query);
      const hit = page.locator('#search-' + topic);
      await expect(hit.locator('mark')).toHaveText(query);
      await expect(page.locator('.topic-directory, .tested-topics')).toHaveCount(0);
      await hit.click();
      const target = page.locator('.survey-evidence[data-topic="' + topic + '"] [data-found]');
      await expect(target).toContainText(text);
      await expect(target).toBeInViewport();
      await checkWidth(page);
      await click(page, '返回依据与原答');
      await expect(input).toHaveValue(query);
      await expect(hit).toBeFocused();
    }
    await input.fill('混合经济');
    await page.locator('#search-economy').click();
    await expect(page.locator('.reference-detail')).toContainText('集体议价与税收再分配');
    await click(page, '返回依据与原答');
    await input.fill('不支持政府为这次职工收购');
    await page.locator('.search-results button').filter({ hasText: '经济制度 · 保留' }).click();
    await expect(page.locator('.match-detail h3')).toContainText('不支持政府为这次职工收购提供低息贷款');
    await expect(page.locator('.match-detail')).toContainText('职工合作社');
    await click(page, '返回依据与原答');
    await input.fill('找不到这个查询条件');
    await expect(page.locator('.search-results')).toContainText('当前报告中没有找到');
    await input.press('Escape');
    await expect(input).toHaveValue('');
    await expect(page.locator('.topic-entry')).toHaveCount(84);
    await checkWidth(page);
    await click(page, '返回立场');
    expect(await state(page)).toEqual(original);
    await click(page, '回看初答');
    await click(page, '全部议题');
    await input.fill('有偿强制许可');
    await expect(page.locator('.search-results button')).toHaveCount(0);
    await input.fill('遗产税');
    await expect(page.locator('#search-income')).toBeVisible();
    await click(page, '清除搜索');
    await expect(input).toBeFocused();
  });
}

test('全量补答后，经济立场同时呈现市场、劳动与税收，其他参照和独立细节可检索', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const result = marketAndLabourReport();
  await openReport(page, result);
  const economy = page.locator('#field-economy');
  await expect(economy.locator('.field-school')).toHaveText('混合经济');
  await expect(economy.locator('.field-signals span')).toHaveText(['让企业竞标经营权', '集体协商待遇', '实行累进税率']);
  await expect(page.locator('.overall-missing')).toBeVisible();
  await checkWidth(page);
  await click(page, '依据与原答');
  const input = page.getByRole('searchbox', { name: '检索当前报告' });
  await input.fill('累进税制');
  await page.locator('.search-results button').filter({ hasText: '经济制度 · 参照' }).click();
  const source = page.locator('.match-detail');
  await expect(source.locator('h3')).toContainText('累进税制');
  await expect(source).toContainText(/遗产.*累进/);
  await expect(source).not.toContainText('每位继承人');
  await click(page, '返回依据与原答');
  await input.fill('免税额按人');
  await page.locator('#search-inheritance').click();
  const detail = page.locator('[id="answer-inheritance.4"][data-found]');
  await expect(detail).toContainText('单独记录');
  await expect(detail).toContainText('每位继承人');
  await expect(detail).toBeInViewport();
  await click(page, '返回依据与原答');
  await click(page, '返回立场');
  await click(page, '分享报告');
  const image = page.locator('dialog img');
  await expect(image).toHaveAttribute('alt', /^经济制度 · 混合经济，支持市场竞争.*集体议价、最低工资与累进税率$/);
  await expect(image).toBeVisible();
  expect(await image.evaluate(node => [node.naturalWidth, node.naturalHeight])).toEqual([1200, 1500]);
  expect((await state(page)).survey).toEqual(result);
});

test('改答前的原话仅在历史中保留，存档检索仍指向存档时的回答', async ({ page }) => {
  await openReport(page, personal);
  await click(page, '保存报告');
  const edit = reduceSurvey(personal, { type: 'editRound', key: 'power', index: 0 });
  const changed = reduceSurvey(submitChoice(edit, 'no', '新回答中的条件'), { type: 'report' });
  expect(JSON.stringify(changed.history)).toContain(privateText);
  await openReport(page, changed);
  await click(page, '依据与原答');
  const input = page.getByRole('searchbox', { name: '检索当前报告' });
  await input.fill(privateText);
  await expect(page.locator('.search-results button')).toHaveCount(0);
  await input.fill('新回答中的条件');
  await expect(page.locator('#search-power')).toBeVisible();
  await click(page, '返回立场');
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await click(page, '依据与原答');
  await input.fill(privateText);
  await page.locator('#search-power').click();
  await expect(page.locator('.survey-evidence [data-found]')).toContainText(privateText);
  await expect(button(page, '修改这一步')).toHaveCount(0);
  expect((await state(page)).survey).toEqual(changed);
});

test('分享范围和预览同步，所有下载图片尺寸一致，切换不附加答卷或检索内容', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 320, height: 610 });
  const { result } = mixedEconomyReport(privateText);
  const cards = shareChoices(result);
  await openReport(page, result);
  await click(page, '分享报告');
  const scope = page.getByRole('combobox', { name: '分享范围' });
  await expect(scope).toHaveValue('government');
  for (const id of ['international', 'government', 'economy']) await scope.selectOption(id);
  const card = cards.fields.get('economy');
  const image = page.locator('dialog img');
  await expect(image).toHaveAttribute('alt', card.headline + '，' + card.agreement);
  await expect(image).toBeVisible();
  expect(await image.evaluate(e => [e.naturalWidth, e.naturalHeight])).toEqual([1200, 1500]);
  await click(page, '复制链接');
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('已复制分享链接');
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(decodeReport(url.hash)).toEqual(card);
  await page.goto(url.href);
  await expect(page.locator('.shared-domain')).toHaveText('经济制度');
  await expect(page.locator('.shared-report h1')).toHaveText('混合经济');
  await expect(page.locator('main')).not.toContainText(privateText);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await checkWidth(page);
  for (const card of [
    { headline: '自由民主主义', agreement: '保障表达自由' },
    { headline: '名'.repeat(24), agreement: '乙'.repeat(120) },
    { headline: '社会生活 · 社会保险', agreement: '共同缴费'.repeat(30) },
  ]) {
    await page.goto('/' + encodeReport(card));
    await expect(page.locator('.shared-report h1')).toHaveAccessibleName(card.headline);
    const image = await download(page, '保存图片');
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 1500]);
    await checkWidth(page);
  }
});
