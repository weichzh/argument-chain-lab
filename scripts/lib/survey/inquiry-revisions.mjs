import assert from 'node:assert/strict';
import { byCase, byTopic, topics } from '../../../src/lib/surveyBank.js';
import { inquiries, inquiryKey } from '../../../src/lib/surveyInquiries.js';
import { roundPrompt } from '../../../src/lib/surveyPrompts.js';
import { profile, reportGroup } from '../../../src/lib/surveyReport.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey, roundKey } from '../../../src/lib/surveyState.js';
import { pressureSummary } from '../../../src/lib/surveySummary.js';
import { inquiryState, submitInquiry } from './inquiry-states.mjs';

const submit = (state, choice) => submitInquiry(state, choice, '');
const start = (state, topic) => reduceSurvey(state, { type: 'pressure', topic, inquiry: true });
const resume = state => reduceSurvey(state, { type: 'pressure' });
const pause = state => reduceSurvey(state, { type: 'report' });
const pending = run => run ? [...run.keys.slice(run.index), ...pending(run.resume)] : [];

function roundTrip(state) {
  const keys = pending(state.run);
  for (const [key, round] of Object.entries(state.rounds)) {
    if (round.trail.length && roundPrompt(round, state)) assert(keys.includes(key), key + ' 没有安排续答');
  }
  const saved = restoreSurvey(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(saved, state);
  return saved;
}

function revise(state, key, index, choice) {
  const target = { type: 'editRound', key, index };
  const prompt = currentPrompt(reduceSurvey(state, target));
  const next = roundTrip(reduceSurvey(state, { type: 'revise', target, id: prompt.id, choice, note: '' }));
  assert.deepEqual(next.history.at(-1).round, state.rounds[key]);
  assert.equal(next.rounds[key].trail.length, index + 1);
  assert.equal(next.rounds[key].trail.at(-1).choice, choice);
  assert.deepEqual(next.answers, state.answers);
  return next;
}

function finish(state) {
  let next = state;
  let steps = 0;
  while (next.run) {
    assert(steps++ < 80);
    if (next.phase === 'result') next = roundTrip(resume(next));
    assert.equal(next.phase, 'pressure');
    next = roundTrip(submit(next, Object.keys(currentPrompt(next).options)[0]));
  }
  assert.equal(next.phase, 'result');
  return next;
}

function verifyIndividualEdits() {
  let count = 0;
  for (const topic of topics) {
    const key = inquiryKey(topic.id);
    const paired = inquiries.get(topic.id).grid ? 'grid' : 'mixed';
    for (const side of ['a', 'b', paired]) {
      const initial = inquiryState(topic.id, side);
      const result = finish(initial);
      for (const index of [0, 1]) {
        const edited = revise(result, key, index, 'no');
        assert.equal(edited.phase, 'result');
        assert.deepEqual(pending(edited.run), [key]);
        assert(!reportGroup(edited, topic, false).principle);
        const interrupted = restoreSurvey({ ...edited, run: null });
        assert.deepEqual(interrupted, edited);
        const continued = resume(interrupted);
        const direct = submit(reduceSurvey(result, { type: 'editRound', key, index }), 'no');
        assert.deepEqual(currentPrompt(continued), currentPrompt(direct));
        const completed = finish(continued);
        assert.equal(completed.rounds[key].trail.at(-1).choice, side === 'grid' ? 'independent' : 'applies');
        count++;
      }
      const once = revise(result, key, 0, 'no');
      const twice = revise(once, key, 0, 'unsure');
      assert.deepEqual(pending(twice.run), [key]);
      assert.equal(currentPrompt(resume(twice)).kind, 'hesitation');
      assert.equal(revise(twice, key, 0, 'skip').run, null);
    }
  }
  return count;
}

function verifyPausedEdits() {
  let initial = newSurvey('proposition');
  while (initial.phase === 'opening') initial = submit(initial, 'yes');
  let state = resume(initial);
  while (!state.run.index) state = submit(state, Object.keys(currentPrompt(state).options)[0]);
  const key = state.run.keys[0];
  const active = roundKey(state);
  const paused = pause(state);
  const verify = reduceSurvey(paused, { type: 'verify', mode: 'all' });
  const focused = submit(start(paused, 'market'), 'yes');
  const other = submit(start(pause(focused), 'platform'), 'yes');
  const pendingGroups = [state, paused, verify, focused, other];
  for (const before of pendingGroups) {
    const edit = revise(before, key, 0, 'no');
    assert.equal(edit.phase, before.phase);
    assert.deepEqual(currentPrompt(edit), currentPrompt(before));
    assert.deepEqual(edit.check, before.check);
    assert(pending(edit.run).includes(active));
    assert.equal(pending(edit.run).filter(id => id === key).length, 1);
    const result = finish(edit.phase === 'verify' ? pause(edit) : edit);
    assert.equal(result.rounds[key].trail.at(-1).choice, 'applies');
    if (before === other) assert.equal(result.rounds[inquiryKey('market')].trail.at(-1).choice, 'applies');
  }
  const prior = restoreSurvey({ ...revise(state, key, 0, 'no'), run: state.run });
  assert.equal(roundKey(prior), active);
  assert.equal(finish(prior).rounds[key].trail.at(-1).choice, 'applies');
}

function verifyOtherUnderstanding() {
  const answers = {};
  for (const [id, side] of [['speech', 'a'], ['market', 'b'], ['income', 'b']]) {
    for (const item of byTopic.get(id).openingCases.slice(0, 2)) {
      answers[item.id] = { choice: item.side === side ? 'yes' : 'no', note: '' };
    }
  }
  const state = roundTrip({ ...newSurvey('proposition'), phase: 'result', answers, initialIds: Object.keys(answers) });
  assert.equal(profile(state).overall.name, '古典自由主义');
  const check = ['yes', 'yes'].reduce(submit, start(state, 'speech'));
  for (const note of ['', '我理解广场由居民共同管理']) {
    const result = roundTrip(submit(submitInquiry(check, 'other', note), 'applies'));
    const group = reportGroup(result, byTopic.get('speech'), false);
    assert.equal(group.status, 'open');
    assert(group.principle);
    assert(pressureSummary(group).includes(byCase.get('speech.1').short));
    assert(pressureSummary(group).includes(note || '有其他理解'));
    assert.equal(profile(result).overall, null);
    assert(profile(result).match.limits.some(row => row.text.includes(note || '有其他理解')));
  }
}

export function verifyInquiryRevisions() {
  verifyOtherUnderstanding();
  verifyPausedEdits();
  return verifyIndividualEdits();
}
