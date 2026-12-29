import assert from 'node:assert/strict';
import bank from '../../../src/data/survey.json' with { type: 'json' };
import { compileSurveyCatalog } from '../../../src/lib/surveyCatalog.js';
import { verifyTopic } from './catalog.mjs';

const findCase = (row, index) => row.contexts.flatMap(context => context.cases).find(item => item.id === row.id + '.' + index);

export function verifyCatalogChanges() {
  const topic = bank.topics.find(row => row.id === 'power');
  const original = compileSurveyCatalog(bank.topics);
  const reordered = structuredClone(bank.topics);
  for (const { contexts } of reordered) {
    contexts.reverse();
    for (const context of contexts) context.cases.reverse();
  }
  assert.deepEqual(compileSurveyCatalog(reordered), original);

  const extended = structuredClone(bank.topics);
  const context = extended.find(row => row.id === topic.id).contexts[0];
  const index = original.byTopic.get(topic.id).cases.at(-1).index + 2;
  const extra = { ...context.cases[0], id: topic.id + '.' + (index + 1) };
  context.cases.push(extra);
  const updated = compileSurveyCatalog(extended);
  assert.equal(updated.cases.length, original.cases.length + 1);
  assert.deepEqual(updated.cases.filter(item => item.id !== extra.id), original.cases);
  assert.equal(updated.byCase.get(extra.id).index, index);
  assert.throws(() => compileSurveyCatalog([topic, topic]), /议题重复/);

  const changes = [
    [row => { row.contexts[0].legacyTitle = ' '; }, /原情境名称为空/],
    [row => { row.openingOrder = 'power.1'; }, /初答顺序/],
    [row => { row.openingOrder[2] = row.openingOrder[0]; }, /初答顺序/],
    [row => { row.openingOrder[1] = 'power.3'; }, /初答顺序/],
    [row => { row.openingOrder[2] = 'unknown.1'; }, /初答顺序/],
    [row => { findCase(row, 1).since = '2.3.0'; }, /旧存档/],
    [row => { findCase(row, 1).since = '2.5.0'; }, /起始版本无效/],
    [row => { findCase(row, 2).previousStatement = findCase(row, 2).statement; }, /旧题干无效/],
    [row => { findCase(row, 9).previousStatement = '此题没有旧版本。'; }, /旧题干无效/],
    [row => { row.contexts[0].detail = true; }, /细节题须单独列出|初答起始题/],
    [row => { row.caseCriteria = [{ anyOf: ['trade.1'], text: '其他条件' }]; }, /引用无关题目/],
    [row => { row.caseCriteria = [{ anyOf: [], text: '其他条件' }]; }, /缺少有效题号/],
    [row => row.contexts.push(row.contexts[0]), /情境为空或重复/],
    [row => row.contexts[0].cases.push(row.contexts[0].cases[0]), /题号重复/],
    [row => { row.contexts[0].cases[0].id = row.id + '.01'; }, /题号无效/],
    [row => { row.contexts[0].cases[0].id = 'unknown.1'; }, /题号无效/],
    [row => { row.contexts[0].cases[0].side = 'other'; }, /方向无效/],
    [row => { findCase(row, 1).side = findCase(row, 2).side; }, /方向相反/],
    [row => { findCase(row, 1).id = extra.id; }, /应成对/],
    [row => { row.criteria.push(row.criteria[0]); }, /判断条件/],
    [row => { row.missing.skip = row.missing.fact1; }, /与操作重名/],
    [row => { row.missing.fact01 = row.missing.fact1; }, /编号无效/],
    [row => { row.missing.fact2 = row.missing.fact1; }, /补充事实重复/],
    [row => { row.missing.fact2[1] = ''; }, /缺少有效文本/],
    [row => { row.stress.a.cost = ''; }, /缺少有效文本/],
  ];
  for (const [mutate, pattern] of changes) {
    const changed = structuredClone(topic);
    mutate(changed);
    assert.throws(() => verifyTopic(compileSurveyCatalog([changed]).topics[0]), pattern);
  }
  return { invalid: changes.length + 1 };
}
