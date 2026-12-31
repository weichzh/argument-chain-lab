import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { edition, replies, schedule } from '../src/lib/adaptive/engine.js';
import { topics } from '../src/lib/surveyBank.js';
import { answer, contexts, describePrior, pendingQuestion } from './review/contexts.js';

const options = new Set(process.argv.slice(2));
if (options.delete('--html')) {
  assert.equal(options.size, 0, '请单独使用 --html，审阅页包含所有议题。');
  const { standalonePage } = await import('./standalone-page.mjs');
  const html = await standalonePage('scripts/review/Questions.jsx', '题库审阅 · 论证链实验室', []);
  const directory = process.env.QUESTION_REVIEW_DIR || '.tmp';
  await mkdir(directory, { recursive: true });
  const path = join(directory, 'question-review-' + edition + '.html');
  await writeFile(path, html);
  console.log('本地题库审阅页已生成。' + path);
  process.exit(0);
}
const json = options.delete('--json');
const all = options.delete('--all');
const selected = topics.filter(topic => options.delete(topic.id) || options.delete(topic.title));
if (options.size) throw new Error('找不到议题 ' + [...options].join('、'));
if (!all && !json && !selected.length) {
  console.log('运行 npm run review:questions -- privacy housing 查看指定议题，--all 查看全部，--json 输出结构化数据。');
  console.log('使用 --html 生成可离线试答的审阅页。');
  console.log(topics.map(topic => topic.id + '  ' + topic.title).join('\n'));
  process.exit(0);
}

function questions(answers, id) {
  const plan = schedule(answers);
  const question = pendingQuestion(plan, id);
  if (!question) return { why: plan.skipped.find(item => item.id === id)?.why };
  return {
    question,
    choices: Object.entries(replies).map(([reply, label]) => ({
      reply, label, follow: questions(answer(answers, question, reply, ''), id),
    })),
  };
}

function render({ question, choices, why }, prefix) {
  if (!question) return why ? [prefix + why] : [];
  return [
    ...[question.scene, question.statement].filter(Boolean).map(text => prefix + text),
    ...choices.flatMap(({ label, follow }) => [
      prefix + '  ' + label,
      ...render(follow, prefix + '    '),
    ]),
  ];
}

const result = (all || !selected.length ? topics : selected).map(({ id, title }) => ({
  id, title, routes: contexts.get(id).map(({ answers, prior }) => ({ prior, tree: questions(answers, id) })),
}));
console.log(json ? JSON.stringify(result) : result.map(({ id, title, routes }) => [
  id + '  ' + title, ...routes.flatMap(({ prior, tree }) => [
    prior.map(describePrior).join(' → ') || '无前置回答',
    ...render(tree, ''),
  ]),
].join('\n')).join('\n\n'));
