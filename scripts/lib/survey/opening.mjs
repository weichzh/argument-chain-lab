import assert from 'node:assert/strict';
import { topics, byTopic, surveyVersion } from '../../../src/lib/surveyBank.js';
import { surveyAreas } from '../../../src/data/surveyAreas.js';
import { schools } from '../../../src/data/surveySchools.js';
import { additionalCoverage } from '../../../src/data/survey/routing.js';
import { followUps, sequence, topicOrder } from '../../../src/lib/surveySequence.js';
import { openingPlan } from '../../../src/lib/surveySchedule.js';
import { newSurvey, reduceSurvey } from '../../../src/lib/surveyState.js';

const choices = ['yes', 'no', 'unsure'].map(choice => ({ choice, note: '' }));

function checkAnswers(topic, answers, step) {
  const directions = Object.entries(answers).map(([id, { choice }]) => {
    if (choice === 'unsure') return null;
    const item = topic.cases.find(row => row.id === id);
    return (item.side === 'a') === (choice === 'yes') ? 'a' : 'b';
  });
  const decided = directions.filter(Boolean);
  const consistent = new Set(decided).size === 1;
  assert.equal(step.different, new Set(decided).size === 2, topic.id);
  assert.equal(step.leaning, decided[0] || null, topic.id);
  const confirmed = consistent && directions.length === decided.length;
  assert.equal(step.side, confirmed ? decided[0] : null, topic.id);
  if (!decided.length) assert.equal(directions.length, 2, topic.id);
  if (topic.id === 'power' && directions[0] === 'b' && directions[1] === 'b') assert.equal(directions.length, 3);
}

function verifySequence(topic) {
  const results = new Map();
  const answers = {};
  function visit(size) {
    const step = sequence(answers, topic.id, surveyVersion);
    if (!step.next) {
      assert.equal(step.progress, 4);
      assert(size >= 2 && size <= 4, topic.id);
      checkAnswers(topic, answers, step);
      const key = [step.leaning, step.side, step.different].join('/');
      results.set(key, step);
      return 1;
    }
    const { id } = step.next;
    assert.equal(step.progress, size, id);
    assert.equal(answers[id], undefined, id);
    assert(topic.openingCases.includes(step.next) && !step.next.detail && size < 4, id);
    if (size < 2) assert.equal(topic.openingCases[size], step.next, id);
    let paths = 0;
    for (const answer of choices) {
      answers[id] = answer;
      paths += visit(size + 1);
    }
    delete answers[id];
    return paths;
  }
  const paths = visit(0);
  return { results: [...results.values()], paths };
}

function verifyOrder() {
  const answers = {};
  const ids = new Set(surveyAreas.map(area => area.base));
  const seen = new Set();
  let count = 0;
  function visit(index) {
    if (index === surveyAreas.length) {
      count++;
      seen.clear();
      const order = topicOrder(answers);
      let expected = surveyAreas[0].base;
      for (const area of order) {
        assert.equal(area.base, expected);
        assert(!seen.has(area.base) && ids.has(area.base), area.base);
        seen.add(area.base);
        const item = byTopic.get(area.base).cases[0];
        const choice = answers[item.id].choice;
        const direction = (item.side === 'a') === (choice === 'yes') ? 'a' : 'b';
        const target = area.next[choice === 'unsure' ? choice : direction];
        expected = seen.has(target) ? surveyAreas.find(row => !seen.has(row.base))?.base : target;
      }
      assert.equal(seen.size, ids.size);
      return;
    }
    const first = byTopic.get(surveyAreas[index].base).cases[0];
    for (const answer of choices) {
      answers[first.id] = answer;
      visit(index + 1);
    }
  }
  visit(0);
  assert.equal(count, 3 ** surveyAreas.length);
  return count;
}

function verifyPlan(version, sides, expected) {
  let state = { ...newSurvey('proposition'), version };
  let progress = -1;
  const seen = new Set();
  while (state.phase === 'opening') {
    const { next, completed, total } = openingPlan(state);
    assert(completed > progress && completed < total, version);
    assert(!state.answers[next.id], next.id);
    const count = state.initialIds.length;
    if (version === surveyVersion) {
      assert.equal(total, topics.length * 4);
      assert(!next.detail && count < total, next.id);
      if (count < topics.length * 2) assert.equal(next, byTopic.get(next.topic).openingCases[Math.floor(count / topics.length)], next.id);
      if (count < topics.length) assert(!seen.has(next.topic), next.id);
    }
    seen.add(next.topic);
    progress = completed;
    const side = sides[next.topic];
    const choice = !side ? 'unsure' : next.side === side ? 'yes' : 'no';
    state = reduceSurvey(state, { type: 'submit', id: next.id, choice, note: '' });
    assert(state.answers[next.id], next.id);
  }
  const { next, completed, total } = openingPlan(state);
  assert.equal(state.phase, 'initial');
  assert.equal(next, undefined);
  assert.equal(completed, total);
  assert.deepEqual(seen, expected, JSON.stringify(sides));
}

function verifyClarifications() {
  const primary = new Set(surveyAreas.flatMap(({ base, paired }) => [base, paired]));
  const allTopics = new Set(topics.map(topic => topic.id));
  const rules = [...additionalCoverage];
  for (const { core } of schools) {
    const branches = Object.keys(core).filter(id => !primary.has(id));
    if (branches.length !== 1) continue;
    const [topic] = branches;
    const when = Object.fromEntries(Object.entries(core).filter(([id]) => primary.has(id)));
    rules.push({ topic, when });
  }
  const scenarios = new Set();
  for (const { when } of rules) {
    const entries = Object.entries(when).sort();
    scenarios.add(JSON.stringify(entries));
    for (const [key] of entries) scenarios.add(JSON.stringify(entries.filter(([id]) => key !== id)));
  }
  for (const scenario of scenarios) {
    const sides = Object.fromEntries(JSON.parse(scenario));
    const expected = new Set(primary);
    for (const { base, paired, branches } of surveyAreas) {
      const a = sides[base], b = sides[paired];
      if (a || b) expected.add(branches[a && b ? a + b : 'open']);
    }
    for (const { when, topic } of rules) {
      if (Object.entries(when).every(([id, side]) => sides[id] === side)) expected.add(topic);
    }
    verifyPlan('2.1.0', sides, expected);
    verifyPlan(surveyVersion, sides, allTopics);
  }
  return scenarios.size;
}

export function verifyOpening() {
  const sequences = new Map(topics.map(topic => [topic.id, verifySequence(topic)]));
  let pairs = 0;
  for (const area of surveyAreas) {
    const reached = new Set();
    for (const first of sequences.get(area.base).results) {
      for (const second of sequences.get(area.paired).results) {
        const next = followUps(area, first, second);
        assert.equal(new Set(next).size, next.length, area.base);
        const expected = [];
        if ((first.leaning || second.leaning) && !(first.side && second.side)) expected.push(area.branches.open);
        if (first.leaning && second.leaning && (first.different || second.different || (first.side && second.side))) {
          expected.push(area.branches[first.leaning + second.leaning]);
        }
        assert.deepEqual(next, expected, area.base);
        for (const id of next) reached.add(id);
        pairs++;
      }
    }
    assert.deepEqual(reached, new Set(Object.values(area.branches)), area.base);
  }
  return { orders: verifyOrder(), paths: [...sequences.values()].reduce((n, s) => n + s.paths, 0), pairs, clarifications: verifyClarifications() };
}
