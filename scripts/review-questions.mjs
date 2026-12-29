import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { surveyVersion, topics } from '../src/lib/surveyBank.js';
import { answerLabel, responses } from '../src/lib/surveyEvidence.js';
import { inquiries, isScenario } from '../src/lib/surveyInquiries.js';
import { currentPrompt } from '../src/lib/surveyState.js';
import { inquiryState, submitInquiry } from './lib/survey/inquiry-states.mjs';
import { verifyInquirySections } from './lib/survey/inquiry-catalog.mjs';

const options = new Set(process.argv.slice(2));
if (options.delete('--html')) {
  assert.equal(options.size, 0, '请单独使用 --html，审阅页包含所有议题。');
  verifyInquirySections();
  const { standalonePage } = await import('./standalone-page.mjs');
  const html = await standalonePage('scripts/review/Questions.jsx', '题库审阅 · 论证链实验室', []);
  await mkdir('.tmp', { recursive: true });
  const path = '.tmp/question-review-' + surveyVersion + '.html';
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

function review(topic) {
  const { id, title, openingCases } = topic;
  const entry = inquiries.get(id);
  const direct = topic.cases.map(item => ({
    id: item.id, order: openingCases.indexOf(item) + 1, context: item.context,
    direction: item.detail ? null : entry.directions[item.side], statement: item.statement,
  }));
  const scenarios = [];
  let reasons = 0;
  let assumption = null;
  function follow(state, decisions) {
    const prompt = currentPrompt(state);
    const next = choice => submitInquiry(state, choice, '');
    if (prompt.kind === 'assumption') {
      assumption ||= {
        statement: prompt.scene, question: prompt.question,
        checks: ['assumeA', 'assumeB'].map(choice => ({
          assumed: prompt.options[choice], alternative: currentPrompt(next(choice)).alternative,
        })),
      };
      return follow(next('neutral'), decisions);
    }
    if (!isScenario(prompt.kind)) {
      assert(['interpret', 'unresolved'].includes(prompt.kind));
      const explanation = prompt.kind === 'interpret' ? prompt.scene : null;
      if (explanation) reasons++;
      return { decisions, explanation };
    }
    const text = prompt.scene + prompt.question;
    if (!scenarios.includes(text)) scenarios.push(text);
    const decide = choice => follow(next(choice), [...decisions, { question: prompt.question, choice }]);
    return { scenario: scenarios.indexOf(text) + 1, yes: decide('yes'), no: decide('no') };
  }
  const branches = ['a', 'b', entry.grid ? 'grid' : 'mixed'].map(route => {
    const state = inquiryState(id, route);
    const answers = Object.entries(state.answers).map(([key, row]) => key + ' ' + answerLabel(row));
    return { route, answers, tree: follow(state, []) };
  });
  return { id, title, main: topic.main, direct, scenarios, branches, assumption, reasons };
}

function render(node, choices) {
  const prefix = '  '.repeat(choices.length + 1);
  const path = choices.length ? '【' + choices.map(choice => responses[choice]).join(' → ') + '】' : '';
  if (node.decisions) {
    return [prefix + path + (node.explanation || '多种解释仍然成立，交给本人说明。')];
  }
  return [prefix + path + '情境 ' + node.scenario, ...render(node.yes, [...choices, 'yes']), ...render(node.no, [...choices, 'no'])];
}

function format({ id, title, main, direct, scenarios, branches, assumption }) {
  const items = direct.toSorted((x, y) => (x.order || Infinity) - (y.order || Infinity));
  return [
    id + '  ' + title,
    '初答  ' + main.statement,
    Object.values(main.options).join(' / '),
    '追问中的其他主张  ' + main.alternatives.join(' / '),
    ...main.conditions.map(row => '追问  ' + row.factor + '  ' + row.question),
    ...items.map(row => [row.id, '补答', row.direction || '单独记录', row.statement].join('  ')),
    ...scenarios.map((text, index) => '情境 ' + (index + 1) + '  ' + text),
    ...branches.flatMap(({ answers, tree }) => [answers.join('，'), ...render(tree, [])]),
    ...assumption ? [assumption.question, ...assumption.checks.map(row => '  ' + row.assumed + ' → ' + row.alternative)] : [],
  ].join('\n');
}

const catalog = verifyInquirySections();
const result = (all ? topics : selected).map(review);
if (all) {
  assert.equal(result.reduce((n, row) => n + row.reasons, 0), catalog.reasons);
  assert.equal(result.reduce((n, row) => n + row.scenarios.length, 0), catalog.scenes);
}
console.log(json ? JSON.stringify(result) : result.map(format).join('\n\n'));
