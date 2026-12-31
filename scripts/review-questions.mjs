import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { addChoice, allowed, edition, preview, questionAt, topics } from '../src/lib/adaptive/engine.js';
import { examples } from './review/contexts.js';

const options = new Set(process.argv.slice(2));
if (options.delete('--html')) {
  assert.equal(options.size, 0, '请单独使用 --html，审阅页包含所有议题。');
  const { standalonePage } = await import('./standalone-page.mjs');
  const html = await standalonePage('scripts/review/Questions.jsx', '题库审阅 · 论证链实验室', []);
  await mkdir('.tmp', { recursive: true });
  const path = '.tmp/question-review-' + edition + '.html';
  await writeFile(path, html);
  console.log('本地题库审阅页已生成。' + path);
  process.exit(0);
}
const json = options.delete('--json');
const all = options.delete('--all');
const selected = topics.filter(topic => options.delete(topic.id) || options.delete(topic.title));
if (options.size) throw new Error('找不到议题 ' + [...options].join('、'));
if (!all && !selected.length) {
  console.log('运行 npm run review:questions -- privacy housing 查看指定议题，--all 查看全部，--json 输出结构化数据。');
  console.log('使用 --html 生成可离线试答的审阅页。');
  console.log(topics.map(topic => topic.id + '  ' + topic.title).join('\n'));
  process.exit(0);
}

function questions(history, id, stage) {
  const { card } = questionAt(history, id, stage);
  if (!card) return null;
  const choices = allowed(card).flatMap(key => {
    const extra = preview(history, card, key)?.type === 'optional';
    return (extra ? [false, true] : [false]).map(more => {
      const next = addChoice(history, card, key, more);
      return { key, more, answer: next[id][stage].text, follow: questions(next, id, stage + 1) };
    });
  });
  return { question: card.q, scope: card.scope, caption: card.caption, choices };
}

function render(node, prefix) {
  return [
    ...[node.scope, node.caption, node.question].filter(Boolean).map(text => prefix + text),
    ...node.choices.flatMap(choice => [
      prefix + '  ' + choice.key + (choice.more ? '+' : '') + ' ' + choice.answer,
      ...choice.follow ? render(choice.follow, prefix + '    ') : [],
    ]),
  ];
}

const result = (all ? topics : selected).map(({ id, title }) => ({
  id, title, routes: examples.get(id).map(history => ({
    prior: Object.values(history).flat().map(row => row.text),
    tree: questions(history, id, 0),
  })),
}));
console.log(json ? JSON.stringify(result) : result.map(({ id, title, routes }) => [
  id + '  ' + title, ...routes.flatMap(({ prior, tree }) => [prior.join(' → '), ...render(tree, '')]),
].join('\n')).join('\n\n'));
