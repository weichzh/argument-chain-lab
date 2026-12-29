import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { cases, surveyVersion, topics } from '../src/lib/surveyBank.js';
import { inquiries } from '../src/lib/surveyInquiries.js';
import { currentPrompt } from '../src/lib/surveyState.js';
import { inquiryExample } from './lib/survey/inquiry-example.mjs';

const file = pathToFileURL('.tmp/question-review-' + surveyVersion + '.html').href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 320, height: 710 }, reducedMotion: 'reduce' });
const errors = [];
const requests = [];
page.on('request', request => requests.push(request.url()));
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(5000);
const click = label => page.getByRole('button', { name: label, exact: true }).click();
const question = page.locator('#survey-prompt');
const topicList = page.locator('#review-topic');
const routeList = page.locator('#review-route');
const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

try {
  await page.goto(file);
  await question.waitFor();
  const ids = await topicList.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(ids.toSorted(), topics.map(topic => topic.id).sort());
  assert.equal(await topicList.inputValue(), 'ownership');
  assert.equal(await routeList.inputValue(), 'main');
  await click('我拿不准');
  await click('要分情况决定');
  await click('企业经营什么业务');
  assert.equal(await question.textContent(), '城市供水企业应当归谁所有？');
  await click('由社会共同所有');
  assert.match(await page.locator('.review-result').textContent(), /初答 · 我拿不准.*城市供水企业应当归谁所有？ 由社会共同所有/s);
  await click('上一步');
  await click('由私人所有');
  assert.match(await page.locator('.review-result').textContent(), /城市供水企业应当归谁所有？ 由私人所有/);
  await click('上一步');
  await click('自己说');
  await page.getByRole('textbox').fill('由本市居民组成合作社持有。');
  await click('只记录这段话');
  assert.match(await page.locator('.review-result > p').last().textContent(), /城市供水企业应当归谁所有？ “由本市居民组成合作社持有。”/);
  await click('重新试答');
  await click('我拿不准');
  await click('要分情况决定');
  await click('两种所有制下的经济效益');
  await click('我有其他想法');
  await click('由私人和社会共同持股');
  assert.match(await page.locator('.review-result').textContent(), /经济效益相同.*由私人和社会共同持股/s);
  await click('重新试答');
  await topicList.selectOption('education');
  await routeList.selectOption('grid');
  const { grid, assumption } = inquiries.get('education');
  for (const [row, answer] of [[grid.first, '支持'], [grid.second, '不支持'], [grid.cross, '不支持'], [grid.control, '支持']]) {
    assert.equal(await question.textContent(), row.question);
    await click(answer);
  }
  assert.equal(await question.textContent(), assumption.question);
  await click('我有其他理解');
  assert.equal(await page.locator('#survey-scene').textContent(), grid.condition.yes + '。');
  await click('能，我也会用它判断类似的事');
  const result = page.locator('.review-result > p');
  assert((await result.textContent()).includes(grid.condition.yes));
  assert((await result.textContent()).includes('有其他理解'));
  await click('上一步');
  await click('这些情境不适合类比');
  assert(!(await result.textContent()).includes(grid.condition.yes));
  await click('重新试答');
  assert.equal(await question.textContent(), grid.first.question);
  const note = '这段话只用于本次试答。';
  await click('自己说');
  await page.getByRole('textbox').fill(note);
  await click('只记录这段话');
  assert((await result.textContent()).includes(note));
  await click('下一议题');
  await click('上一议题');
  assert.equal(await topicList.inputValue(), 'education');
  assert(!(await page.locator('body').textContent()).includes(note));
  let entrances = 0;
  let items = 0;
  for (const id of ids) {
    await topicList.selectOption(id);
    const topic = topics.find(topic => topic.id === id);
    await routeList.selectOption('main');
    const buttons = page.locator('.survey-options button > span:nth-child(2)');
    assert.equal(await question.textContent(), topic.main.statement);
    assert.deepEqual(await buttons.allTextContents(), Object.values(topic.main.options));
    await fits();
    await click('我拿不准');
    const labels = await buttons.allTextContents();
    assert(topic.main.alternatives.every(label => labels.includes(label)));
    assert((await page.locator('.survey-recall').textContent()).includes(topic.main.options.a));
    assert((await page.locator('.survey-recall').textContent()).includes(topic.main.options.b));
    await fits();
    await page.locator('.review-originals summary').click();
    const original = await page.locator('.review-originals').textContent();
    for (const item of topic.cases) {
      assert(original.includes(item.statement), item.id);
      items++;
    }
    await page.locator('.review-originals summary').click();
    for (const route of [inquiries.get(id).grid ? 'grid' : 'mixed', 'a', 'b']) {
      await routeList.selectOption(route);
      const expected = currentPrompt(inquiryExample(id, route));
      assert.equal(await question.textContent(), expected.question, id);
      assert.equal(await page.locator('#survey-scene').textContent(), expected.scene, id);
      await fits();
      entrances++;
    }
  }
  assert.equal(items, cases.length);
  await page.setViewportSize({ width: 1200, height: 800 });
  await topicList.selectOption('automation');
  await routeList.selectOption('a');
  await click('支持');
  await click('不支持');
  await click('只适用于刚才这几件事');
  assert((await result.textContent()).includes('失去全部收入'));
  await fits();
  assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]), [[], []]);
  assert.deepEqual(requests, [file]);
  assert.deepEqual(errors, []);
  console.log('本地审阅页验证通过。' + ids.length + ' 道初答，' + items + ' 道补答，' + entrances + ' 个情境入口，试答没有写入浏览器存储。');
} finally {
  await browser.close();
}
