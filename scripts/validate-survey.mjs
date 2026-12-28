import assert from 'node:assert/strict';
import { verifyCatalog } from './lib/survey/catalog.mjs';
import { schools } from '../src/data/surveySchools.js';
import { byCase, topics, cases } from '../src/lib/surveyBank.js';
import { answerLabel, planPressure, predict } from '../src/lib/surveyEvidence.js';
import { probes } from '../src/lib/surveyProbes.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey, roundRows } from '../src/lib/surveyState.js';
import { profile, spoken } from '../src/lib/surveyReport.js';

const choices = ['yes', 'no', 'unsure'];
function answer(survey, choice) {
  const prompt = currentPrompt(survey);
  const next = reduceSurvey(survey, { type: 'submit', id: prompt.id, choice, note: '' });
  assert(next !== survey, prompt.id);
  return next;
}

function verifyEvidence(survey) {
  const { match } = profile(survey);
  if (!match) return;
  const sources = new Map(Object.entries(survey.answers).map(([id, row]) => [id, [byCase.get(id).statement, answerLabel(row)]]));
  for (const round of Object.values(survey.rounds)) {
    for (const row of roundRows(survey, round)) sources.set(row.id, [row.scene + row.question, spoken(row)]);
  }
  for (const entry of [...match.agreement, ...match.limits]) {
    assert(entry.text && entry.evidence.length, match.name);
    assert.equal(new Set(entry.evidence.map(row => row.id)).size, entry.evidence.length, entry.text);
    for (const row of entry.evidence) assert.deepEqual([row.statement, row.answer], sources.get(row.id), entry.text);
  }
}

function verifyPairs(topic) {
  let examined = 0;
  for (const [index, first] of topic.cases.entries()) {
    assert(first.context?.trim(), first.id + ' 缺少可比情境');
    for (const second of topic.cases.slice(index + 1)) {
      for (const left of choices) for (const right of choices) {
        const observations = [[first, left], [second, right]];
        const answers = Object.fromEntries(observations.map(([item, choice]) => [item.id, { choice, note: '' }]));
        const survey = restoreSurvey({ ...newSurvey(), phase: 'result', answers });
        const positive = observations.find(([, choice]) => choice === 'yes')?.[0];
        for (const item of topic.cases.slice(2)) {
          const expected = positive && !answers[item.id] && observations.every(([other, choice]) =>
            other.context === item.context && choice === (other.side === positive.side ? 'yes' : 'no'));
          const lock = predict(survey, item);
          assert.equal(Boolean(lock), Boolean(expected), [first.id, left, second.id, right, item.id].join(' '));
          if (lock) {
            assert.deepEqual(lock.basis.map(row => row.id), [first.id, second.id]);
            assert.equal(lock.expected, item.side === positive.side ? 'yes' : 'no');
          }
          examined++;
        }
      }
    }
  }
  return examined;
}

function verifySchool(school) {
  const { name, core, probe, reason } = school;
  let state = newSurvey();
  while (state.phase === 'opening') {
    const item = byCase.get(currentPrompt(state).id);
    const side = core[item.topic];
    state = answer(state, item.id === school.prerequisite ? 'yes' : !side ? 'unsure' : item.side === side ? 'yes' : 'no');
  }
  for (const id of Object.keys(core)) assert(state.answers[id + '.2'], name + ' 未覆盖 ' + id);
  const topic = probe ? probes[probe[0]].topic : reason?.topic;
  if (topic) {
    assert(planPressure(state).includes(topic), name + ' 缺少区分性追问');
    assert.notEqual(profile(state).headline, name, name + ' 缺少追问证据');
    state = reduceSurvey(state, { type: 'pressure', topic });
    const path = probe ? [probe[1]] : [reason.choice, reason.answer];
    if (school.confirmation) path.push(school.confirmation);
    for (const choice of path) {
      for (const other of Object.keys(currentPrompt(state).options).filter(value => value !== choice)) {
        assert.notEqual(profile(answer(state, other)).headline, name, name + ' ' + other);
      }
      state = answer(state, choice);
    }
  }
  state = reduceSurvey(state, { type: 'report' });
  const { match } = profile(state);
  assert.equal(match?.name, name);
  verifyEvidence(state);
  let supplemented = reduceSurvey(state, { type: 'verify', mode: 'all' });
  while (supplemented.phase === 'verify') supplemented = answer(supplemented, 'unsure');
  assert.equal(Object.keys(supplemented.answers).length, cases.length);
  const retained = profile(supplemented).match;
  assert.equal(retained?.name, name, name + ' 因补答拿不准而改判');
  assert.deepEqual(retained.agreement, match.agreement, name + ' 因补答拿不准而更换依据');
  const proof = match.agreement[0].evidence;
  const required = new Set([school.requires, school.prerequisite].filter(Boolean));
  for (const [id, side] of Object.entries(core)) {
    const yes = proof.find(row => byCase.get(row.id)?.topic === id && byCase.get(row.id).side === side && state.answers[row.id]?.choice === 'yes');
    assert(yes, name + ' 缺少直接认同 ' + id);
    required.add(yes.id);
  }
  if (core.power === 'b') {
    required.add('power.1');
    required.add('power.2');
  }
  for (const id of required) {
    assert(proof.some(row => row.id === id), name + ' 缺少依据 ' + id);
    const edit = reduceSurvey(state, { type: 'edit', id });
    const changed = answer(edit, 'unsure');
    const revised = profile(changed).match;
    assert.notEqual(revised?.name, name, name + ' 沿用了撤回的证据 ' + id);
    verifyEvidence(changed);
  }
  return required.size;
}

verifyCatalog();
const withdrawn = schools.reduce((count, school) => count + verifySchool(school), 0);
const checked = topics.reduce((count, topic) => count + verifyPairs(topic), 0);
console.log('Survey validation: ' + schools.length + ' schools, ' + withdrawn + ' withdrawals and ' + checked + ' two-answer prediction checks.');
