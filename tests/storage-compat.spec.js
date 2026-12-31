import { expect, test } from 'playwright/test';
import { readFile } from 'node:fs/promises';

const currentKey = 'argument-chain-lab:progress:v11';
const previousKey = 'argument-chain-lab:progress:v10';
const olderKey = 'argument-chain-lab:progress:v9';
const draftKeys = ['argument-chain-lab:draft:v10:power', 'argument-chain-lab:draft:v11:power'];
const reportKey = 'argument-chain-lab:report:v1:edition-8';
const note = '补充说明只随原答保留。';
const oldReport = {
  savedAt: 1750080000000,
  card: {
    headline: '自由意志主义',
    agreement: '主要由企业自主经营、相互竞争，不应为缩小收入差距征税，追捕时不得比对乘客人脸，不应禁止个人发表这类言论',
  },
  survey: {
    edition: 8,
    answers: {
      power: [
        { value: 'a', text: '全国政府常设，留任须定期获得选举授权', more: true, symbol: 'A' },
        { value: 'e1', text: '直接投票或由代表决定都可以，要看其他权力怎样受到约束', more: false, symbol: 'D' },
      ],
    },
    drafts: {},
    notes: { 'power:1': note },
    checks: { power: 'a' },
    special: { minimum: ['no', 'no', 'lower', 'no'] },
  },
};

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function seed(page, local, drafts = {}) {
  await page.addInitScript(({ local, drafts }) => {
    if (sessionStorage.getItem('storage-compat-seeded')) return;
    sessionStorage.setItem('storage-compat-seeded', '1');
    for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value);
    for (const [key, value] of Object.entries(drafts)) sessionStorage.setItem(key, value);
  }, { local, drafts });
  await page.goto('/');
}

async function openLocalData(page) {
  await button(page, '开始测试').click();
  await button(page, '本地数据').click();
}

async function downloadJson(page, name) {
  const pending = page.waitForEvent('download');
  await button(page, name).click();
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'));
}

test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]));

test('旧版和损坏进度可下载，清理仅移除本应用记录', async ({ page }) => {
  const previous = { storageVersion: 10, view: 'adaptive', adaptive: oldReport.survey };
  const corrupt = '{';
  const past = JSON.stringify(previous);
  await seed(page, {
    [currentKey]: corrupt,
    [previousKey]: past,
    [olderKey]: '旧版损坏数据',
    [reportKey]: JSON.stringify(oldReport),
    'other:progress:v10': '保留',
  }, {
    [draftKeys[0]]: '旧草稿',
    [draftKeys[1]]: '当前草稿',
    'other:draft:v11:power': '保留',
  });
  await openLocalData(page);
  expect(await downloadJson(page, '下载归档记录')).toEqual({
    [currentKey]: corrupt, [previousKey]: previous, [olderKey]: '旧版损坏数据',
  });
  const stored = () => page.evaluate(() => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    drafts: Object.fromEntries(Object.entries(sessionStorage)),
  }));
  const before = await stored();
  expect(before.local[previousKey]).toBe(past);
  expect(JSON.parse(before.local[currentKey]).adaptive.edition).toBe(9);
  expect(JSON.parse(before.local[currentKey]).adaptive.answers).toEqual({});
  await page.reload();
  await button(page, '本地数据').click();
  expect((await downloadJson(page, '下载归档记录'))[currentKey]).toBe(corrupt);
  await button(page, '清除本地数据').click();
  await button(page, '确认清除本地数据').click();
  await expect(button(page, '开始测试')).toBeVisible();
  const after = await stored();
  for (const key of [previousKey, olderKey, reportKey]) expect(after.local).not.toHaveProperty(key);
  for (const key of draftKeys) expect(after.drafts).not.toHaveProperty(key);
  expect(after.local['other:progress:v10']).toBe('保留');
  expect(after.drafts['other:draft:v11:power']).toBe('保留');
});

test('第八稿使用已存卡片，原答、备注和追问可读可下载', async ({ page }) => {
  const original = JSON.stringify(oldReport);
  await seed(page, { [reportKey]: original });
  await openLocalData(page);
  const item = page.locator('.saved-report').filter({ hasText: oldReport.card.headline });
  await item.click();
  await expect(page.getByRole('heading', { name: oldReport.card.headline })).toBeVisible();
  await expect(page.getByText(oldReport.card.agreement, { exact: true })).toBeVisible();
  await expect(page.getByText(oldReport.survey.answers.power[0].text, { exact: true })).toBeVisible();
  await expect(page.getByText(oldReport.survey.answers.power[1].text, { exact: true })).toBeVisible();
  await expect(page.getByText(note)).toBeVisible();
  await page.getByText('补充追问（选项代码）', { exact: true }).click();
  await expect(page.getByText('lower', { exact: true })).toBeVisible();
  await expect(button(page, '修改回答')).toHaveCount(0);
  expect(await downloadJson(page, '下载原始报告')).toEqual(oldReport);
  expect(await page.evaluate(key => localStorage.getItem(key), reportKey)).toBe(original);
  await button(page, '返回本地数据').click();
  const before = await page.evaluate(key => localStorage.getItem(key), currentKey);
  page.once('dialog', dialog => dialog.accept());
  await button(page, '删除' + oldReport.card.headline + '报告').click();
  await expect(item).toHaveCount(0);
  expect(await page.evaluate(key => localStorage.getItem(key), currentKey)).toBe(before);
  expect(await page.evaluate(key => localStorage.getItem(key), reportKey)).toBeNull();
});
