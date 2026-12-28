import assert from 'node:assert/strict';
import { topics } from '../../../src/lib/surveyBank.js';
import { directionPairs } from '../../../src/data/reportDirections.js';
import { evidence, predict, pressureBasis } from '../../../src/lib/surveyEvidence.js';
import { forEachAnswerState } from './answer-states.mjs';
import { subjectKind, subjectTone } from '../../../src/lib/reportSubjects.js';
import { predictionFromAnswers } from './prediction-spec.mjs';

function checkDirection(group, answers, tones) {
  const { rows, topic, status, side } = group;
  assert.equal(Object.keys(answers).length, rows.length, topic.id);
  const counts = { a: 0, b: 0 };
  const positive = new Set();
  const contexts = { a: new Set(), b: new Set() };
  for (const { item, choice } of rows) {
    assert.equal(answers[item.id].choice, choice, item.id);
    if (choice === 'unsure' || item.detail) {
      assert.equal(rows.find(row => row.item === item).side, null);
      continue;
    }
    if (choice === 'yes') positive.add(item.side);
    const direction = (item.side === 'a') === (choice === 'yes') ? 'a' : 'b';
    counts[direction]++;
    contexts[direction].add(item.context);
  }
  const varied = [...contexts.a].some(title => contexts.b.has(title));
  const opposed = counts.a > 0 && counts.b > 0;
  const open = rows.some(row => row.choice === 'unsure' && (!row.item.detail || counts.a + counts.b === 0));
  const expected = varied ? 'varied' : opposed ? 'conditional' : open ? 'open' : counts.a + counts.b >= 2 ? 'aligned' : 'sparse';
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
    forEachAnswerState(topic, survey => {
      const { answers } = survey;
      totals.states++;
      const group = evidence(survey, topic, false);
      checkDirection(group, answers, tones);
      if (group.rows.length) {
        const { start, refs } = pressureBasis(survey, group);
        assert(refs.length && refs.every(id => answers[id]));
        if (group.rows.some(row => !row.item.detail)) {
          assert(!group.rows.some(row => row.item.detail && refs.includes(row.item.id)));
        }
        rememberEntry(entries, group, { start, refs }, answers);
        if (group.status === 'varied' || group.status === 'conditional') {
          assert.equal(start, group.status === 'varied' ? 'difference' : 'parallel');
          const pair = group.clear.filter(row => refs.includes(row.item.id));
          assert.equal(pair.length, 2);
          assert.notEqual(pair[0].side, pair[1].side);
          assert.equal(pair[0].item.context === pair[1].item.context, start === 'difference');
        }
        if (start === 'unclear') assert.equal(answers[refs[0]].choice, 'unsure');
        if (start === 'scope') assert.notEqual(answers[refs[0]].choice, 'unsure');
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
    });
  }
  const expected = topics.reduce((n, topic) => n + 4 ** topic.cases.length, 0);
  assert.equal(totals.states, expected);
  assert.equal(totals.targets, topics.reduce((n, topic) => n + topic.cases.length * 4 ** (topic.cases.length - 1), 0));
  return { totals, entries };
}
