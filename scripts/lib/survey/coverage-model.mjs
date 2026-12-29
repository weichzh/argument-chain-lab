import assert from 'node:assert/strict';
import { cases, topics, surveyVersion } from '../../../src/lib/surveyBank.js';
import { sequence } from '../../../src/lib/surveySequence.js';
import { coveragePlan } from '../../../src/lib/surveySchedule.js';
import { comparableCases, evidenceSources, relationKind } from '../../../src/lib/surveyRelations.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';
import { reportGroup } from '../../../src/lib/surveyReport.js';
import { expressed } from '../../../src/lib/surveySupport.js';
import { submitChoice } from './report-fixtures.mjs';

const choices = [null, 'yes', 'no', 'unsure'];
const encoded = { difference: 'd', parallel: 'p' };

function directResult(topic, choice, local, flags) {
  const answers = { [topic.main.id]: { choice, note: '' } };
  const initial = restoreSurvey({ ...newSurvey(), phase: 'initial', answers });
  const begin = { type: 'pressure', topic: topic.id };
  let survey = reduceSurvey(initial, begin);
  if (choice === 'unsure') {
    survey = submitChoice(survey, 'depends', '');
    survey = submitChoice(survey, 'factor1', '');
  }
  survey = submitChoice(survey, local, flags & 2 ? '只限于这个例子。' : '');
  if (local === 'different') survey = submitChoice(survey, 'alternative1', '');
  if (currentPrompt(survey)?.kind === 'relation') survey = submitChoice(survey, 'depends', '');
  if (flags & 1) survey = submitChoice(reduceSurvey(survey, { ...begin, challenge: true }), 'qualify', '');
  const group = reportGroup(survey, topic, false);
  const supported = ['a', 'b'].filter(side => expressed(group, side));
  return (group.side || '-') + (supported.join('') || '-');
}

function verifyDirectModel(compare) {
  const rows = topics.flatMap(topic => ['a', 'b', 'unsure'].flatMap(initial =>
    ['unsure', 'a', 'b', 'different'].flatMap(local =>
      [0, 1, 2, 3].map(flags => directResult(topic, initial, local, flags)))));
  compare('direct', rows.join(''), rows.length);
}

function verifySequence(topic, table) {
  const rows = topic.openingCases;
  const pair = index => rows.slice(index, index + 2).sort((a, b) => a.side.localeCompare(b.side));
  const slots = [...rows.slice(0, 2), ...pair(2), ...pair(4)];
  if (topic.id === 'power') assert.equal(rows[0].side + rows[2].side, 'bb');
  const unique = [...new Set(slots)];
  const places = slots.map(item => unique.indexOf(item));
  const answers = {};
  const size = 4 ** unique.length;
  for (let n = 0; n < size; n++) {
    const digits = unique.map((item, i) => {
      const digit = n >> (2 * i) & 3;
      if (digit) answers[item.id] = { choice: choices[digit], note: '' };
      else delete answers[item.id];
      return digit;
    });
    const offset = 2 * places.reduce((sum, index, i) => sum + (digits[index] << (2 * i)), 0);
    const expected = table[offset] === '-' ? null : slots[Number(table[offset])];
    const actual = sequence(answers, topic.id, surveyVersion);
    const label = topic.id + ' ' + digits.join('');
    assert.equal(actual.next, expected, label);
    assert.equal(actual.progress, Number(table[offset + 1]), label);
  }
  return size;
}

export function verifyCoverageModel(model, compare, maxCases) {
  verifyDirectModel(compare);
  const routes = [0, 1, 2].map(shape => {
    const name = 'sequence' + shape;
    const table = model.get(name);
    assert.equal(table?.length, 2 * 4 ** 6, name);
    model.delete(name);
    return table;
  });
  let states = 0;
  for (const topic of topics) {
    const shape = topic.id === 'power' ? 2 : Number(topic.cases[0].side === 'a');
    states += verifySequence(topic, routes[shape]);
  }
  for (let width = 0; width <= 5; width++) {
    const rows = Array.from({ length: 5 ** width }, (_, n) => {
      const steps = Array.from({ length: width }, (_, id) => {
        const progress = Math.floor(n / 5 ** id) % 5;
        return { next: progress < 4 ? { id } : null, progress };
      });
      const { next, completed, total } = coveragePlan(steps);
      return [next?.id ?? '-', completed, total].join('/') + ',';
    });
    compare('opening' + width, rows.join(''), rows.length);
  }
  const relations = Array.from({ length: 8 }, (_, n) => {
    const kind = relationKind({ directional: !!(n & 1), opposed: !!(n & 2), sameContext: !!(n & 4) });
    return kind ? encoded[kind] : '-';
  });
  compare('relation', relations.join(''), relations.length);
  const indices = items => items.map(row => row.item.index).join('');
  for (let width = 0; width <= maxCases; width++) {
    const results = Array.from({ length: 2 ** width }, (_, n) => {
      const rows = Array.from({ length: width }, (_, index) => ({ item: { index, detail: !!(n & (1 << index)) } }));
      const { substantive, pressureRows } = evidenceSources(rows);
      return indices(substantive) + '/' + indices(pressureRows) + ',';
    });
    compare('sources' + width, results.join(''), results.length);
  }
  const transfer = model.get('transfer');
  assert.equal(transfer?.length, 16);
  model.delete('transfer');
  for (const left of cases) {
    for (const right of cases) {
      const index = Number(left.topic === right.topic) + 2 * left.detail + 4 * right.detail + 8 * (left.context === right.context);
      assert.equal(comparableCases(left, right), transfer[index] === '1', left.id + ' ' + right.id);
    }
  }
  console.log('初答与题目关系验证通过。' + states + ' 种选题状态、' + cases.length ** 2 + ' 对题目均与 Lean 一致。');
}
