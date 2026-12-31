import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import {
  legacyHash, legacyReport, marketAndLabourReport, mixedEconomyReport, recordedInitial, reportFixture, submitChoice,
} from '../scripts/lib/survey/report-fixtures.mjs';
import openings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };
import originalOpenings from '../scripts/fixtures/survey-openings.json' with { type: 'json' };
import { profile } from '../src/lib/surveyReport.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { describeSubjects, subjectSections } from '../src/lib/reportSubjects.js';
import { directionNames } from '../src/data/reportDirections.js';
import { decodeReport, encodeReport, publicReport, shareChoices } from '../src/lib/reportSnapshot.js';

const privateText = '这条说明只保留在我的答卷中。';
const personal = reportFixture('own', privateText);
const conditional = reportFixture('no', '我的私人理由不能写入分享链接');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const storage = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const savedCount = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('argument-chain-lab:report:')).length);
const checkWidth = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

const savedKey = 'argument-chain-lab:report:v1:sample';
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).survey, savedKey);

async function openReport(page, survey) {
  await page.goto('/');
  await page.locator('main').waitFor();
  await page.evaluate(({ key, survey, card }) => {
    localStorage.setItem(key, JSON.stringify({ savedAt: 1750080000000, survey, card }));
  }, { key: savedKey, survey, card: publicReport(survey) });
  await page.reload();
  await page.locator('main').waitFor();
  if (await page.locator('.survey-homepage').isVisible()) await click(page, '开始测试');
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.final-report')).toBeVisible();
  await expect(button(page, '修改回答')).toHaveCount(0);
  await expect(button(page, '重新测试')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function download(page, name) {
  const preview = name === '保存图片' && await button(page, '分享报告').isVisible();
  if (preview) {
    await click(page, '分享报告');
    await expect(page.locator('dialog img')).toBeVisible();
  }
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
  expect(await saved(page)).toEqual(conditional);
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

test('跨领域参照的相关议题只取自实际依据，翻阅后返回原页', async ({ page }) => {
  const broad = reduceSurvey(recordedInitial(openings.workersCouncil, '2.1.0'), { type: 'report' });
  await openReport(page, broad);
  const overall = page.locator('#overall');
  await overall.click();
  const links = page.locator('.related-topics .topic-entry');
  expect(await links.evaluateAll(nodes => nodes.map(node => node.dataset.subject))).toEqual(['power', 'labour', 'income', 'welfare']);
  await links.last().click();
  await click(page, '下一议题');
  await expect(page.locator('.survey-evidence')).toHaveAttribute('data-topic', 'power');
  await page.keyboard.press('Escape');
  await expect(links.last()).toBeFocused();
  await click(page, '返回立场');
  await expect(overall).toBeFocused();
  expect(await saved(page)).toEqual(broad);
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
  expect(await saved(page)).toEqual(conditional);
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
      expect(await saved(page)).toEqual(conditional);
    });
  });
}

test('旧链接在原历史记录中换为精简地址，旧存档仍能查看个人报告并分享精简图片', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReport(page, conditional);
  const publicUrl = new URL(encodeReport(decodeReport(legacyHash)), page.url()).href;
  const original = await download(page, '保存图片');
  await page.evaluate(({ survey, card }) => {
    const savedAt = 1750080000000;
    localStorage.setItem('argument-chain-lab:report:v1:sample', JSON.stringify({ savedAt, survey, card }));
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
  await expect(page.locator('.branch-question')).toBeVisible();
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
  expect(await saved(page)).toEqual(result);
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
