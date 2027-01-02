import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { legacyHash, legacyReport } from './lib/survey/report-fixtures.mjs';
import { decodeReport, encodeReport, publicReport } from '../src/lib/reportSnapshot.js';
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import roles from '../tests/fixtures/adaptive-roles.json' with { type: 'json' };
import { surveyVersion } from '../src/lib/surveyBank.js';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = unzipSync(await readFile('.tmp/argument-chain-lab-' + version + '-pages.zip'));
assert(files['.nojekyll']);
assert(files['skills/stance-interview.zip']);
const release = JSON.parse(strFromU8(files['release.json']));
assert.equal(release.applicationVersion, version);
assert.equal(release.modelSha256, createHash('sha256').update(files[release.modelFile]).digest('hex'));
assert.equal(release.adaptiveEdition, 9);
assert.match(release.adaptiveFile, /^assets\/adaptive-[\w-]+\.js$/);
assert.equal(release.adaptiveSha256, createHash('sha256').update(files[release.adaptiveFile]).digest('hex'));

assert(!Object.keys(files).some(name => name.includes('server/') || /\.env|\.map$|\.tmp|\.git\//.test(name)));
const archivedText = /分支问卷|旧版|新版|旧题|逐题论证|题目列表|查看立场测试结果|AI 配置|legacy-tools|runtime-config|argument-chain-bank/;
assert(!Object.keys(files).some(name => /(^|\/)(bank|archive|tests)\/|runtime-config/.test(name)));
for (const [name, data] of Object.entries({ ...files, ...unzipSync(files['skills/stance-interview.zip']) })) {
  if (/\.(html|js|css|md|py|json)$/.test(name)) assert(!archivedText.test(strFromU8(data)), name);
}
const html = strFromU8(files['index.html']);
assert(!html.includes('chatgpt.site') && !html.includes('#report='));
const types = {
  '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.zip': 'application/zip',
};
const base = '/argument-chain-lab/';
const requests = [];
const server = createServer((req, res) => {
  requests.push(req.url);
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/favicon.ico') return res.writeHead(204).end();
  const key = path.slice(base.length) || 'index.html';
  if (!path.startsWith(base) || !Object.hasOwn(files, key)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(key)] || 'application/octet-stream' });
  res.end(files[key]);
});

const privateText = '只应出现在本机原答中的个人补充';
const survey = replayAdaptive(roles.find(role => role.name === '主张专家考核的工程师'), { note: privateText });
assert.equal(release.modelVersion, surveyVersion);
const key = 'argument-chain-lab:progress:v11';
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const errors = [];
function watch(page, site) {
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', res => {
    if (res.status() >= 400) errors.push(res.url());
  });
  page.on('request', req => {
    if (req.url().startsWith('http') && !req.url().startsWith(site)) errors.push(req.url());
  });
}

async function checkPoster(page, site) {
  const image = page.locator('dialog img');
  await image.waitFor();
  const { width, height, crops } = await image.evaluate(async img => {
    await img.decode();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const crops = [1200, 600, 390, 320].map(target => {
      const size = Math.round(target * 0.3);
      const height = Math.round(img.naturalHeight * target / img.naturalWidth);
      canvas.width = canvas.height = size;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, size - target, size - height, target, height);
      return { target, size, data: [...ctx.getImageData(0, 0, size, size).data] };
    });
    return { width: img.naturalWidth, height: img.naturalHeight, crops };
  });
  assert.equal(width, 1200);
  assert.equal(height, 1500);
  for (const { data, size, target } of crops) {
    assert.equal(jsQR(new Uint8ClampedArray(data), size, size)?.data, site, '缩放至 ' + target + ' 像素后扫码');
  }
  const downloaded = page.waitForEvent('download');
  await page.getByRole('dialog').getByRole('button', { name: '保存图片' }).click();
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), '政见图谱.png');
  const png = await readFile(await file.path());
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
  assert(!png.includes(Buffer.from(privateText)));
  return height;
}

async function verifyBrand(page) {
  assert.equal(await page.title(), '政见图谱 · 政治立场测试');
  assert.equal(await page.locator('.survey-homepage h1').innerText(), '政见图谱');
  assert.equal(await page.locator('.home-center p').innerText(), '政治立场测试');
}

async function verifyPages(browser, site) {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] });
  watch(page, site);
  await page.goto(site + 'index.html?ref=private');
  await verifyBrand(page);
  for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
    assert.equal(await page.locator(selector).getAttribute('content'), await page.title());
  }
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 11, view: 'adaptive', adaptive: survey }));
  }, { key, survey });
  await page.reload();
  await click(page, '分享报告');
  const height = await checkPoster(page, site);
  await click(page, '复制链接');
  await page.getByText('已复制分享链接').waitFor();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  assert(url.startsWith(site + '#report=3.'));
  const card = decodeReport(new URL(url).hash);
  assert.deepEqual(card, publicReport(survey));
  assert.equal(card.headline, '政治制度 · 技术官僚主义');
  const fields = JSON.parse(Buffer.from(new URL(url).hash.split('.')[1], 'base64url').toString());
  assert.deepEqual(fields, [card.headline, card.idea, card.fields, card.chart]);
  assert(!JSON.stringify(card).includes(privateText));
  const friend = await browser.newPage({ viewport: { width: 390, height: 844 } });
  watch(friend, site);
  await friend.goto(url);
  await friend.locator('.shared-report').waitFor();
  await friend.reload();
  assert.equal(await friend.locator('.shared-domain').textContent(), '政治制度');
  assert.equal(await friend.locator('h1').textContent(), '技术官僚主义');
  assert.equal(await friend.locator('h1').getAttribute('aria-label'), card.headline);
  assert.equal(await friend.locator('.shared-idea').textContent(), card.idea);
  assert.deepEqual(await friend.locator('.shared-claims dd').allTextContents(), card.fields.map(row => row.map(item => item.text).join('')));
  assert.equal(await friend.locator('.shared-chart canvas').count(), 1);
  assert.equal(await friend.locator('.report-wheel, details, .report-evidence, .survey-data').count(), 0);
  await friend.goto(site + legacyHash);
  await friend.waitForURL(site + encodeReport(decodeReport(legacyHash)));
  assert.equal(await friend.locator('.shared-domain').count(), 0);
  const text = await friend.locator('main').innerText();
  assert(!text.includes(legacyReport.limit) && !text.includes(legacyReport.idea));
  assert.equal(await friend.evaluate(() => localStorage.length), 0);
  await click(friend, '我也来测');
  await friend.locator('.branch-question').waitFor();
  assert.equal(friend.url(), site);
  await verifyReading(friend, site);
  assert(!requests.some(path => path.startsWith(base + 'bank/')));
  assert(!requests.some(req => req.includes('#report=') || req.includes(privateText)));
  assert.deepEqual(errors, []);
  console.log('已验证项目子目录内的分享、刷新、独立答题、方法论与 Skill 下载，海报 1200 × ' + height + '，二维码指向测试首页。');
}

async function verifyReading(page, site) {
  assert.equal(await page.locator('#proposition').innerText(), '你支持设立常设的全国政府吗？');
  await click(page, '不支持');
  await click(page, '回到首页');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).adaptive, key);
  assert.equal(saved.edition, release.adaptiveEdition);
  assert.equal(saved.answers['power/central'].reply, 'no');
  await click(page, '访谈 Skill');
  const zip = page.waitForEvent('download');
  await page.getByRole('link', { name: '下载访谈 Skill' }).click();
  assert.deepEqual(await readFile(await (await zip).path()), Buffer.from(files['skills/stance-interview.zip']));
  await click(page, '回到首页');
  await click(page, '完整方法论');
  await page.locator('.method-page').waitFor();
  assert.equal(page.url(), site + '#method');
  await click(page, '仍然接受');
  assert.match(await page.locator('.example-follow').innerText(), /处境相同的政府/);
  await page.goto(site + '#method-comparison');
  await page.reload();
  await page.locator('#method-comparison').waitFor();
  assert.match(await page.locator('h2#method-comparison').innerText(), /两种理由/);
  await click(page, '回到首页');
  await click(page, '继续测试');
  assert.equal(await page.locator('#proposition').innerText(), '公共事务由各地自行处理，跨地区的事由各地协商。');
  assert.equal(page.url(), site);
}

async function verifyAdaptive(page) {
  await click(page, '开始测试');
  assert.equal(await page.locator('[data-vote]').count(), 3);
  await click(page, '支持');
  await click(page, '不支持');
  assert.match(await page.locator('#proposition').innerText(), /允许全国政府不经定期选举/);
  await click(page, '上一题');
  await page.locator('.question-tools summary').click();
  await page.getByLabel('补充说明').fill(privateText);
  await page.reload();
  assert.equal(await page.getByLabel('补充说明').inputValue(), privateText);
  await click(page, '支持');
  await click(page, '答题卡');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).adaptive, key);
  assert.deepEqual(stored.answers['power/position/a'], { reply: 'yes', note: privateText });
  assert.equal(stored.answers['power/position/b'], undefined);
  const sheet = page.getByRole('dialog', { name: '答题卡' });
  assert.equal(await sheet.locator('.answer-grid button').count(), 2);
  assert.equal(await sheet.getByRole('textbox').inputValue(), privateText);
  await sheet.getByRole('searchbox').fill('1');
  assert.equal(await sheet.locator('#review-scene').innerText(), '你支持设立常设的全国政府吗？');
  await click(page, '关闭答题卡');
  await click(page, '先看结果');
  assert.equal(await page.locator('.branch-record, .branch-evidence').count(), 0);
  await click(page, '查看原答');
  const records = page.getByRole('dialog', { name: '查看原答' });
  assert.equal(await records.locator('.branch-record').count(), 2);
  assert(await records.evaluate(node => node.scrollWidth <= node.clientWidth));
  await click(page, '关闭查看原答');
  await records.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await click(page, '回到首页');
}

async function verifyOffline(browser) {
  const file = resolve('.tmp/argument-chain-lab-' + version + '.html');
  const site = pathToFileURL(file).href;
  assert(!archivedText.test(await readFile(file, 'utf8')), '离线版含已移除的内容');
  const page = await browser.newPage({ offline: true, viewport: { width: 320, height: 660 } });
  watch(page, site);
  await page.goto(site);
  await verifyBrand(page);
  await verifyAdaptive(page);
  await click(page, '继续测试');
  await click(page, '先看结果');
  page.once('dialog', dialog => dialog.accept());
  await click(page, '重新测试');
  await verifyReading(page, site);
  await page.evaluate(({ key, survey }) => {
    localStorage.setItem(key, JSON.stringify({ storageVersion: 11, view: 'adaptive', adaptive: survey }));
  }, { key, survey });
  await page.reload();
  await click(page, '分享报告');
  const dialog = page.getByRole('dialog');
  await dialog.locator('img').waitFor();
  assert.equal(await dialog.getByRole('button', { name: '复制链接' }).count(), 0);
  assert(!(await dialog.innerText()).includes(privateText));
  const received = page.waitForEvent('download');
  await click(page, '保存图片');
  const png = await readFile(await (await received).path());
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 1500);
  assert(!png.includes(Buffer.from(privateText)));
  assert.deepEqual(errors, []);
  console.log('已验证断网打开单文件网页、下载相同的访谈 Skill、阅读方法论、继续答题和保存报告图片。');
}

server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch();
  await verifyPages(browser, 'http://127.0.0.1:' + server.address().port + base);
  await verifyOffline(browser);
} finally {
  await browser?.close();
  server.close();
}
