import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { edition, replies, schedule } from '../src/lib/adaptive/engine.js';
import { byTopic, topics } from '../src/lib/surveyBank.js';
import { answer, contexts, pendingQuestion } from './review/contexts.js';

const cli = (...args) => execFileSync(process.execPath, ['scripts/review-questions.mjs', ...args], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const catalog = JSON.parse(cli('--all', '--json'));
assert.equal(topics.length, 84);
assert.deepEqual(catalog.map(({ id }) => id), topics.map(({ id }) => id));
assert.deepEqual(JSON.parse(cli('--json', byTopic.get('world').title)), catalog.filter(({ id }) => id === 'world'));
assert.match(cli('labour'), /支持\s+不支持\s+不确定/u);

const catalogQuestions = new Map();

function verifyTree(tree, answers, id) {
  const plan = schedule(answers);
  const question = pendingQuestion(plan, id);
  if (!question) {
    assert.equal(tree.question, undefined);
    assert.equal(tree.why, plan.skipped.find(item => item.id === id)?.why);
    return;
  }
  assert.deepEqual(tree.question, question);
  catalogQuestions.set(question.key, question);
  assert.deepEqual(tree.choices.map(({ reply, label }) => [reply, label]), Object.entries(replies));
  for (const { reply, follow } of tree.choices) verifyTree(follow, answer(answers, question, reply, ''), id);
}

for (const { id, routes } of catalog) {
  assert.equal(routes.length, contexts.get(id).length);
  for (const [index, { prior, tree }] of routes.entries()) {
    const route = contexts.get(id)[index];
    assert.deepEqual(prior, route.prior);
    let answers = {};
    for (const row of prior) {
      const pending = schedule(answers).queue.find(question => question.key === row.key);
      assert.ok(pending, row.key);
      answers = answer(answers, pending, row.reply, row.note);
    }
    assert.deepEqual(answers, route.answers);
    verifyTree(tree, answers, id);
  }
  assert.ok(routes.some(({ tree }) => tree.question), id);
}

function treeUnder(id, key, reply) {
  const route = catalog.find(topic => topic.id === id).routes.find(({ prior }) =>
    prior.some(row => row.key === key && row.reply === reply));
  assert.ok(route, id + ' ' + key + ' ' + reply);
  return route.tree;
}

assert.equal(treeUnder('federal', 'court/gate/parliament', 'yes').question.kind, 'position');
assert.ok(treeUnder('federal', 'court/gate/parliament', 'no').why);
assert.equal(treeUnder('referendum', 'election/gate/city', 'yes').question.key, 'referendum/position/a');
assert.equal(treeUnder('referendum', 'election/gate/city', 'no').question.key, 'referendum/direct/position/a');
assert.equal(treeUnder('world', 'world/gate/arbitration', 'yes').question.key, 'world/position/a');
assert.equal(treeUnder('world', 'world/gate/arbitration', 'no').question.key, 'world/independent/position/b');
assert.ok(treeUnder('world', 'world/gate/arbitration', 'unsure').why);
assert.equal(treeUnder('housing', 'power/central', 'no').question.group, 'rent');
for (const key of [
  'power/position/a', 'power/position/b', 'power/position/local', 'power/position/temporary',
  'power/authority/a/A', 'power/authority/b/G', 'power/authority/local/A', 'power/recall/G',
  'labour/position/floor', 'labour/check/floor', 'ownership/position/workers',
  'federal/alternative', 'housing/check/b',
]) assert.ok(catalogQuestions.has(key), key);
assert.ok(catalogQuestions.get('housing/check/b').scene);

const file = pathToFileURL(join(process.env.QUESTION_REVIEW_DIR || '.tmp', 'question-review-' + edition + '.html')).href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 320, height: 710 }, reducedMotion: 'reduce', offline: true });
const requests = [];
page.on('request', request => requests.push(request.url()));
page.setDefaultTimeout(5000);
const click = label => page.getByRole('button', { name: label, exact: true }).click();
const question = page.locator('.review-question');
const topicList = page.locator('#review-topic');
const routeList = page.locator('#review-route');
const note = page.getByLabel('补充说明（选填）');

async function assertQuestion(expected) {
  assert.equal(await question.getAttribute('data-question-key'), expected.key);
  assert.equal(await question.getByRole('heading').textContent(), expected.statement);
  const scenes = expected.scene ? [expected.scene] : [];
  assert.deepEqual(await question.locator('.review-scene').allTextContents(), scenes);
  assert.deepEqual(await question.getByRole('button').allTextContents(), Object.values(replies));
}

try {
  await page.goto(file);
  await question.waitFor();
  const ids = await topicList.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(ids, topics.map(({ id }) => id));

  await note.fill('保留各地协商的空间');
  await click('支持');
  await assertQuestion(catalogQuestions.get('power/position/a'));
  await click('上一步');
  assert.equal(await note.inputValue(), '保留各地协商的空间');
  await click('不支持');
  await assertQuestion(catalogQuestions.get('power/position/local'));
  await click('不支持');
  await assertQuestion(catalogQuestions.get('power/position/temporary'));
  await click('不确定');
  assert.match(await page.locator('.review-result').textContent(), /保留各地协商的空间/u);
  await click('重新试答');
  assert.equal(await note.inputValue(), '');
  await click('下一议题');
  await click('上一议题');
  assert.equal(await topicList.inputValue(), 'power');

  await click('支持');
  await click('不支持');
  await assertQuestion(catalogQuestions.get('power/position/b'));
  await click('支持');
  await click('支持');
  await assertQuestion(catalogQuestions.get('power/authority/b/G'));
  await click('支持');
  await assertQuestion(catalogQuestions.get('power/recall/G'));

  await topicList.selectOption('federal');
  await click('不支持');
  await click('不支持');
  await assertQuestion(catalogQuestions.get('federal/alternative'));
  await click('支持');
  assert.equal(await page.locator('.review-result h1').textContent(), '试答结束');

  let openings = 0;
  let votes = 0;
  for (const { id, routes } of catalog) {
    await topicList.selectOption(id);
    assert.equal(await routeList.locator('option').count(), routes.length);
    for (const [index, { tree }] of routes.entries()) {
      await routeList.selectOption(String(index));
      if (tree.question) openings++;
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
      let node = tree;
      const choices = ['no', 'yes', 'yes'];
      if (id === 'referendum' && tree.question?.key === 'referendum/direct/position/a') choices[0] = 'yes';
      for (const reply of choices) {
        if (!node.question) break;
        await assertQuestion(node.question);
        await click(replies[reply]);
        node = node.choices.find(choice => choice.reply === reply).follow;
        votes++;
      }
      if (node.question) await assertQuestion(node.question);
      else if (node.why) assert.ok((await page.locator('.review-result').textContent()).includes(node.why));
      else assert.equal(await page.locator('.review-result h1').textContent(), '试答结束');
    }
  }
  assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0);
  assert.deepEqual(await page.pageErrors(), []);
  assert.deepEqual(requests, [file]);
  console.log('离线审阅页通过，共 ' + ids.length + ' 个议题、' + openings + ' 个试答入口、' + votes + ' 次实际作答。');
} finally {
  await browser.close();
}
