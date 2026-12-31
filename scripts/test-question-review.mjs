import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { edition, questionAt, topics } from '../src/lib/adaptive/engine.js';
import { examples } from './review/contexts.js';

const file = pathToFileURL('.tmp/question-review-' + edition + '.html').href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 320, height: 710 }, reducedMotion: 'reduce', offline: true });
const requests = [];
page.on('request', request => requests.push(request.url()));
page.setDefaultTimeout(5000);
const click = label => page.getByRole('button', { name: label, exact: true }).click();
const question = page.locator('.branch-question h2');
const topicList = page.locator('#review-topic');
const routeList = page.locator('#review-route');

try {
  await page.goto(file);
  await question.waitFor();
  const ids = await topicList.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(ids, topics.map(topic => topic.id));
  await page.getByLabel('不设常设全国政府', { exact: true }).check();
  await page.locator('textarea').fill('保留各地协商的空间');
  await click('提交并继续');
  assert.equal(await question.textContent(), '不设常设全国政府时，各地怎样处理公共事务？');
  await click('上一步');
  assert.equal(await page.locator('textarea').inputValue(), '保留各地协商的空间');
  await page.getByLabel('全国政府常设，可以不经定期选举留任').check();
  await page.getByRole('checkbox', { name: /由谁决定政府留任/ }).check();
  await click('提交并继续');
  assert.equal(await question.textContent(), '不要求定期选举时，全国政府能否继续执政，通常由谁决定？');
  await page.getByRole('radio', { name: /略过|停止追问/ }).first().check();
  await click('提交并继续');
  assert.match(await page.locator('.review-result').textContent(), /保留各地协商的空间/);
  await click('重新试答');
  assert.equal(await page.locator('textarea').inputValue(), '');
  await click('下一议题');
  await click('上一议题');
  assert.equal(await topicList.inputValue(), 'power');
  let openings = 0;
  for (const id of ids) {
    await topicList.selectOption(id);
    const variants = examples.get(id);
    assert.equal(await routeList.locator('option').count(), variants.length);
    for (const [index, history] of variants.entries()) {
      if (index) await routeList.selectOption(String(index));
      const { card } = questionAt(history, id, 0);
      assert.equal(await question.textContent(), card.q);
      const expected = Object.entries(card.choices).map(([key, option]) =>
        option.text + (key === 'M' && card.comboHint ? '（' + card.comboHint + '）' : ''));
      assert.deepEqual((await page.locator('.branch-choice span').allTextContents()).sort(), expected.sort());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
      openings++;
    }
  }
  assert.equal(openings, 253);
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.deepEqual(await page.pageErrors(), []);
  assert.deepEqual(requests, [file]);
  console.log('离线审阅页通过，共 ' + ids.length + ' 个议题、' + openings + ' 组初答及其前置条件。');
} finally {
  await browser.close();
}
