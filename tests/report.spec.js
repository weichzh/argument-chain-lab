import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';
import { legacyHash, legacyReport, recordedInitial, reportFixture, submitChoice } from '../scripts/lib/survey/report-fixtures.mjs';
import openings from '../scripts/fixtures/survey-openings-2.1.json' with { type: 'json' };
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
    await expect(page.locator('.reference-detail > h2')).toContainText(position.headline);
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
  await expect(page.locator('.field-positions #field-economy .field-signals span')).toHaveText(['市场竞争', '集体议价']);
  expect((await state(page)).survey).toEqual(conditional);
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
  const sheet = page.getByRole('dialog');
  await expect(sheet).toHaveAccessibleName('个人记录能否删除');
  await expect(sheet.locator('[data-topic]')).toHaveCount(1);
  await expect(sheet.locator('.topic-question')).toHaveText(question);
  await expect(sheet.getByRole('button', { name: '修改回答' })).toHaveCount(2);
  await expect(sheet.locator('.topic-poles')).toHaveClass(/\bb\b/);
  await page.keyboard.press('Escape');
  await expect(button(page, '看原答')).toBeFocused();
  await click(page, '依据与原答');
  const filter = sheet.getByRole('combobox', { name: '筛选领域' });
  await expect(filter).toHaveValue('');
  await expect(sheet.locator('[data-area]')).toHaveCount(6);
  await filter.selectOption('rights');
  await expect(sheet.locator('[data-area]')).toHaveCount(1);
  await expect(sheet.locator('[data-area]')).toHaveAttribute('data-area', 'rights');
  await expect(sheet.locator('.reference-detail > h2')).toHaveText('公民权利公民自由主义');
  await sheet.locator('[data-topic="records"] > summary').click();
  await expect(sheet.locator('.topic-question')).toHaveText(question);
  await filter.selectOption('society');
  await expect(sheet.locator('[data-topic="records"], .reference-detail')).toHaveCount(0);
  await expect(sheet.locator('[data-area]')).toHaveAttribute('data-area', 'society');
  await click(page, '关闭依据与原答');
  await expect(button(page, '依据与原答')).toBeFocused();
  await click(page, '回看初答');
  const record = page.locator('[data-topic="records"]');
  await record.locator('> summary').click();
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
    const dialog = page.getByRole('dialog', { name: label });
    await expect(dialog.locator('h2').first()).toBeFocused();
    await expect(dialog).toBeInViewport({ ratio: 1 });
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
  await expect(page.locator('.match-row summary').last()).toContainText('禁止公开批评');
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
  await expect(page.getByRole('dialog', { name: '谁决定执政者的去留' }).locator('h2')).toBeFocused();
  await expect(page.locator('.report-evidence [data-topic]')).toHaveCount(1);
  await expect(page.locator('[data-topic="power"] .survey-evidence')).toContainText('我的私人理由');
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
  await field.click();
  await expect(page.locator('.wheel-label[data-current="true"]')).toHaveCount(2);
  await expect(field).toHaveAttribute('aria-expanded', 'true');
  await expect(field).toContainText('世界主义');
  await expect(page.locator('#field-reading .reference-detail > p')).toHaveText(profile(conditional).fields.find(row => row.id === 'international').match.idea);
  await expect(page.locator('.report-hero > .reference-detail')).toHaveCount(0);
  await expect(button(page, '已保存')).toBeVisible();
  await click(page, '分享报告');
  await expect(page.locator('#share-title')).toHaveText('分享报告 · 国际与边界');
  await click(page, '复制链接');
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('已复制分享链接');
  const url = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  const excerpt = decodeReport(url.hash);
  expect(excerpt).toEqual(shareChoices(conditional).fields.get('international'));
  expect(excerpt.headline).toBe('世界主义');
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
  await click(page, '支持');
  const current = (await state(page)).survey;
  await click(page, '本地数据');
  await page.locator('.saved-report').click();
  await expect(page.locator('.match-row summary').last()).toContainText(privateText);
  await expect(button(page, '重新测试')).toHaveCount(0);
  await expect(button(page, '更多操作')).toHaveCount(0);
  await expect(button(page, '下载报告')).toBeVisible();
  await click(page, '依据与原答');
  await page.locator('[data-topic="power"] > summary').click();
  await expect(button(page, '修改回答')).toHaveCount(0);
  await expect(button(page, '修改这一步')).toHaveCount(0);
  await page.keyboard.press('Escape');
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
  await click(page, '更多操作');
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
  await expect(page.getByRole('dialog')).toContainText('只展示流派和一条认同');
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
  await click(page, '依据与原答');
  const row = page.locator('.match-row').last();
  for (const width of [320, 390, 768, 890, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row.locator('summary')).toContainText(note);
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

  test('初报一屏列出所有议题，轻触末项直接展开原答', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openReport(page, conditional);
    await click(page, '回看初答');
    const map = page.locator('.topic-map');
    await expect(map.locator('.topic-select:visible')).toHaveCount(84);
    await expect(map).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.report-start .survey-main')).toBeInViewport({ ratio: 1 });
    const domain = map.locator('.topic-domain').last();
    const topic = domain.locator('.survey-finding:not([data-kind="empty"])').last();
    await topic.locator('summary').tap();
    await expect(domain.locator('h2 button')).toHaveAttribute('aria-expanded', 'true');
    await expect(topic.locator('.survey-evidence h3')).toBeInViewport({ ratio: 1 });
    await domain.locator('h2 button').tap();
    await expect(map.locator('.survey-finding[open]')).toHaveCount(0);
    await expect(map.locator('.topic-domain.expanded')).toHaveCount(0);
    await checkWidth(page);
  });

  test('领域解释紧跟所选行，切换和收起时保持原答', async ({ page }) => {
    await openReport(page, conditional);
    const field = page.locator('[data-domain="government"]');
    await field.tap();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[data-domain="government"] + #field-reading .match-row')).toHaveCount(2);
    await expect(page.locator('#field-reading .match-row').last()).toBeInViewport({ ratio: 1 });
    const economy = page.locator('[data-domain="economy"]');
    await economy.tap();
    await expect(field).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('[data-domain="economy"] + #field-reading .field-detail')).toBeVisible();
    await button(page, '分享报告').tap();
    await expect(page.getByRole('dialog')).toContainText('倾向和一条认同');
    await click(page, '关闭');
    await economy.press('Escape');
    await expect(economy).toBeFocused();
    await expect(page.locator('#field-reading')).toHaveCount(0);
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
