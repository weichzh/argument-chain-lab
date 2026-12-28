import assert from 'node:assert/strict';
import { topics } from '../../../src/lib/surveyBank.js';
import { directionPairs } from '../../../src/data/reportDirections.js';
import { evidence, predict, pressureBasis } from '../../../src/lib/surveyEvidence.js';
import { newSurvey } from '../../../src/lib/surveyState.js';
import { subjectKind, subjectTone } from '../../../src/lib/reportSubjects.js';
import { predictionFromAnswers } from './prediction-spec.mjs';

const choices = ['yes', 'no', 'unsure'].map(choice => ({ choice, note: '' }));

function checkDirection(group, answers, tones) {
  const { rows, topic, status, side } = group;
  assert.equal(Object.keys(answers).length, rows.length, topic.id);
  const counts = { a: 0, b: 0 };
  const positive = new Set();
  for (const { item, choice } of rows) {
    assert.equal(answers[item.id].choice, choice, item.id);
    if (choice === 'unsure') continue;
    if (choice === 'yes') positive.add(item.side);
    const direction = (item.side === 'a') === (choice === 'yes') ? 'a' : 'b';
    counts[direction]++;
  }
  const varied = counts.a > 0 && counts.b > 0;
  const open = rows.length > counts.a + counts.b;
  const expected = varied ? 'varied' : open ? 'open' : rows.length >= 2 ? 'aligned' : 'sparse';
  assert.equal(status, expected, topic.id);
  const supported = [...positive].filter(value => counts[value] >= 2);
  const unique = positive.size === 1 && supported.length === 1 && Math.min(counts.a, counts.b) < 2;
  assert.equal(side, unique ? supported[0] : null, topic.id);
  assert.equal(subjectKind(group), unique ? supported[0] : rows.length ? 'open' : 'empty', topic.id);
  assert.equal(subjectTone(group), unique ? tones[supported[0]] : rows.length ? 'open' : 'empty', topic.id);
}

function rememberEntry(entries, group, basis, answers) {
  const { topic, rows, side } = group;
  const { start, refs } = basis;
  const id = start + '/' + refs.map(key => key + '=' + answers[key].choice).join('/');
  if (!entries.has(id)) entries.set(id, { topic, start, answers: { ...answers } });
  const critique = topic.id + '/critique/' + (rows.length === 1 ? 'single' : side || 'multiple');
  if (!entries.has(critique)) entries.set(critique, { topic, start: 'critique', answers: { ...answers } });
}

export function verifyLocalStates() {
  const totals = { states: 0, targets: 0, predictions: 0 };
  const entries = new Map();
  for (const topic of topics) {
    const { cases } = topic;
    const pair = directionPairs.find(pair => Object.hasOwn(pair.topics, topic.id));
    const [anchor] = pair.topics[topic.id];
    const tones = Object.fromEntries(['a', 'b'].map((side, index) => [
      side, pair.directions[Number(topic.poles[index] !== anchor)],
    ]));
    const survey = { ...newSurvey(), phase: 'result' };
    const { answers } = survey;
    const inspect = () => {
      totals.states++;
      const group = evidence(survey, topic, false);
      checkDirection(group, answers, tones);
      if (group.rows.length) {
        const { start, refs } = pressureBasis(survey, group);
        assert(refs.length && refs.every(id => answers[id]));
        rememberEntry(entries, group, { start, refs }, answers);
        if (group.status === 'varied') {
          assert.equal(start, 'difference');
          const pair = group.clear.filter(row => refs.includes(row.item.id));
          assert.equal(pair.length, 2);
          assert.notEqual(pair[0].side, pair[1].side);
        }
        if (start === 'unclear') assert.equal(answers[refs[0]].choice, 'unsure');
      }
      for (const item of cases) {
        if (answers[item.id]) continue;
        totals.targets++;
        const expected = predictionFromAnswers(item, answers);
        const lock = predict(survey, item);
        if (!lock && !expected) continue;
        assert.deepEqual(lock, expected, item.id);
        totals.predictions++;
      }
    };
    function visit(index) {
      if (index === cases.length) return inspect();
      const id = cases[index].id;
      visit(index + 1);
      for (const answer of choices) {
        answers[id] = answer;
        visit(index + 1);
      }
      delete answers[id];
    }
    try {
      visit(0);
    } catch (error) {
      const state = Object.entries(answers).map(([id, row]) => id + '=' + row.choice);
      throw Error('议题 ' + topic.id + '，反例 ' + state.join(' '), { cause: error });
    }
  }
  const expected = topics.reduce((n, topic) => n + 4 ** topic.cases.length, 0);
  assert.equal(totals.states, expected);
  assert.equal(totals.targets, topics.reduce((n, topic) => n + topic.cases.length * 4 ** (topic.cases.length - 1), 0));
  return { totals, entries };
}
