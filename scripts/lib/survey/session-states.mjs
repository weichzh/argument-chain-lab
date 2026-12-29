import assert from 'node:assert/strict';
import { consentTopics } from '../../../src/data/survey/routing.js';
import { byCase, byTopic, cases } from '../../../src/lib/surveyBank.js';
import { attemptCurrent } from '../../../src/lib/surveyEvidence.js';
import { answerPages } from '../../../src/lib/surveyReview.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';
import { predictionFromAnswers } from './prediction-spec.mjs';

const choices = ['yes', 'no', 'unsure'];
const submit = (state, choice) => reduceSurvey(state, { type: 'submit', id: currentPrompt(state).id, choice, note: '' });
const pause = state => reduceSurvey(state, { type: 'report' });
const verify = (state, mode) => reduceSurvey(state, { type: 'verify', mode });
const revise = (state, id, choice) => reduceSurvey(state, { type: 'revise', target: { type: 'edit', id }, id, choice, note: '' });

function roundTrip(state) {
  const restored = restoreSurvey(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored, state);
  assert.deepEqual(currentPrompt(restored), currentPrompt(state));
  return restored;
}

function expectedQueue(check, answers) {
  const { ids, mode } = check;
  for (let index = check.index; index < ids.length; index++) {
    if (answers[ids[index]]) continue;
    const lock = predictionFromAnswers(byCase.get(ids[index]), answers);
    if (mode === 'blind' && !lock) continue;
    if (mode === 'needs' && lock) continue;
    return { mode, ids, index, lock };
  }
  return null;
}

function checkEdit(paused, id, choice, totals) {
  const edit = reduceSurvey(paused, { type: 'edit', id });
  const changed = submit(edit, choice);
  const { check } = paused;
  const label = check.mode + ' ' + check.ids[check.index] + ' 改答 ' + id + '=' + choice;
  assert.equal(changed.phase, 'result', label);
  assert.equal(changed.answers[id].choice, choice, label);
  assert.deepEqual(changed.attempts, paused.attempts, label);
  assert.deepEqual(changed.check, expectedQueue(check, changed.answers), label);
  const active = revise(reduceSurvey(paused, { type: 'resumeCheck' }), id, choice);
  assert.deepEqual(active.answers, changed.answers, label);
  assert.deepEqual(active.check, changed.check, label);
  assert.equal(active.phase, changed.check ? 'verify' : 'result', label);
  totals.edits++;
  if (check.lock && !changed.check?.lock && !check.lock.basis.some(row => row.id === id)) totals.indirect++;
  if (changed.check) {
    const resume = reduceSurvey(changed, { type: 'resumeCheck' });
    assert.equal(currentPrompt(resume).id, changed.check.ids[changed.check.index], label);
    assert.deepEqual(restoreSurvey(resume).check, resume.check, label);
  }
  return changed;
}

function checkBlind(state, totals) {
  const { lock } = state.check;
  const item = byCase.get(lock.id);
  const paused = roundTrip(pause(state));
  for (const prior of byTopic.get(item.topic).cases) {
    if (paused.answers[prior.id]) checkEdit(paused, prior.id, 'unsure', totals);
  }
  for (const choice of choices) {
    const revealed = roundTrip(submit(state, choice));
    assert.equal(revealed.phase, 'reveal');
    assert.deepEqual(revealed.attempts.at(-1), { ...lock, answer: { choice, note: '' } });
    for (const { id } of [...lock.basis, lock]) {
      const changed = roundTrip(revise(revealed, id, revealed.answers[id].choice === 'yes' ? 'no' : 'yes'));
      assert.equal(changed.phase, 'reveal');
      assert.deepEqual(changed.attempts, revealed.attempts);
      assert.equal(attemptCurrent(changed, changed.attempts.at(-1)), false);
      assert.equal(roundTrip(reduceSurvey(changed, { type: 'next' })).phase, 'result');
    }
    for (const stop of [true, false]) {
      const next = roundTrip(reduceSurvey(revealed, { type: 'next', correction: 'condition', note: '另有条件', stop }));
      assert.equal(next.attempts.at(-1).note, '另有条件');
      assert.equal(next.attempts.at(-1).correction, 'condition');
      if (stop) assert.equal(next.phase, 'result');
      if (next.phase === 'verify') assert.notEqual(byCase.get(currentPrompt(next).id).topic, item.topic);
      totals.reveals++;
    }
  }
}

function checkPausedRounds() {
  let paths = 0;
  for (const first of consentTopics) for (const second of consentTopics) {
    if (first === second) continue;
    const ids = [first + '.1', first + '.2', second + '.1', second + '.2', 'speech.1'];
    const answers = Object.fromEntries(ids.map(id => [id, { choice: 'no', note: '' }]));
    const base = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', initialIds: ids, answers });
    const start = reduceSurvey(base, { type: 'pressure' });
    const original = currentPrompt(start).topic;
    assert(consentTopics.has(original));
    const other = original === first ? second : first;
    const paused = roundTrip(pause(submit(start, 'consent')));
    const focused = reduceSurvey(paused, { type: 'pressure', topic: other });
    const association = roundTrip(submit(focused, 'consent'));
    assert.equal(currentPrompt(association).kind, 'association');
    for (const choice of [...Object.keys(currentPrompt(association).options), 'skip']) {
      let state = roundTrip(submit(association, choice));
      if (state.phase === 'pressure') state = roundTrip(submit(state, 'skip'));
      assert.equal(state.phase, 'result');
      const remaining = start.run.keys.filter(id => ![original, other].includes(id));
      while (state.run) {
        const next = roundTrip(reduceSurvey(state, { type: 'pressure' }));
        assert.equal(currentPrompt(next).topic, remaining.shift());
        assert.notEqual(currentPrompt(next).kind, 'association');
        state = roundTrip(submit(next, 'skip'));
        if (state.phase === 'pressure') state = pause(state);
      }
      assert.deepEqual(remaining, []);
      paths++;
    }
  }
  return paths;
}

export function verifySessions() {
  const totals = { questions: 0, locks: 0, edits: 0, indirect: 0, reveals: 0, interleavings: checkPausedRounds() };
  for (const side of ['a', 'b']) {
    let state = verify(pause(newSurvey('proposition')), 'all');
    const tested = new Set();
    while (state.phase === 'verify') {
      const item = byCase.get(currentPrompt(state).id);
      const lock = predictionFromAnswers(item, state.answers);
      assert.deepEqual(state.check.lock, lock, item.id);
      const previous = state;
      state = submit(previous, item.side === side ? 'yes' : 'no');
      assert.equal(state.answers[item.id].choice, item.side === side ? 'yes' : 'no');
      totals.questions++;
      if (!lock) continue;
      totals.locks++;
      const paused = pause(verify(pause(previous), 'all'));
      for (const prior of byTopic.get(item.topic).cases) {
        const original = paused.answers[prior.id]?.choice;
        if (!original) continue;
        const changed = checkEdit(paused, prior.id, 'unsure', totals);
        const needs = pause(verify(changed, 'needs'));
        assert.equal(needs.check.ids[needs.check.index], item.id);
        checkEdit(needs, prior.id, original, totals);
      }
      if (tested.has(item.topic)) continue;
      tested.add(item.topic);
      const answers = Object.fromEntries(Object.entries(previous.answers).filter(([id]) => byCase.get(id).topic === item.topic));
      const single = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', answers });
      checkBlind(verify(single, 'blind'), totals);
    }
    assert.equal(state.phase, 'result');
    assert.equal(Object.keys(state.answers).length, cases.length);
    const [page] = answerPages(roundTrip(state));
    assert.equal(page.id, 'extra');
    assert.deepEqual(page.rows.map(row => row.target.id), Object.keys(state.answers));
  }
  assert(totals.indirect && totals.reveals);
  return totals;
}
