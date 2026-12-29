import assert from 'node:assert/strict';
import opening from '../../fixtures/survey-openings-2.1.json' with { type: 'json' };
import { byCase, cases, topics } from '../../../src/lib/surveyBank.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';

export function submitChoice(survey, choice, note) {
  const event = { type: 'submit', id: currentPrompt(survey).id, choice, note };
  const next = reduceSurvey(survey, event);
  assert.notEqual(survey, next, event.id + ' ' + choice);
  return next;
}

export function recordedInitial(sequence, version) {
  let state = restoreSurvey({ ...newSurvey('proposition'), version });
  for (const code of sequence) state = submitChoice(state, { Y: 'yes', N: 'no', '?': 'unsure' }[code], '');
  assert.equal(state.phase, 'initial');
  return state;
}

export function marketAndLabourReport() {
  const positions = { market: 'b', planning: 'b', labour: 'a', wage: 'a', tax: 'a', inheritance: 'a' };
  const answer = state => {
    const item = byCase.get(currentPrompt(state).id);
    const side = positions[item.topic];
    if (!side) return submitChoice(state, 'unsure', '');
    return submitChoice(state, item.detail || side === item.side ? 'yes' : 'no', '');
  };
  let state = newSurvey('proposition');
  while (state.phase === 'opening') state = answer(state);
  assert.equal(state.phase, 'initial');
  assert.equal(state.initialIds.length, topics.length * 2);
  state = reduceSurvey(state, { type: 'verify', mode: 'all' });
  while (state.phase === 'verify') state = answer(state);
  assert.equal(state.phase, 'result');
  assert.equal(Object.keys(state.answers).length, cases.length);
  assert.deepEqual(restoreSurvey(state), state);
  return state;
}

export function reportFixture(choice, note) {
  const initial = recordedInitial(opening.criticism, '2.1.0');
  const pressure = reduceSurvey(initial, { type: 'pressure', topic: 'power' });
  const answer = submitChoice(pressure, choice, note);
  const result = reduceSurvey(answer, { type: 'report' });
  assert.equal(result.phase, 'result');
  assert.deepEqual(restoreSurvey(result), result);
  return result;
}

export const legacyReport = {
  headline: '开明专制',
  scope: '',
  idea: '执政者可以靠政绩和开明的施政获得长期授权。',
  agreement: '接受有政绩、允许批评的政府长期执政，也支持法院审查立法',
  label: '保留',
  limit: '政府若禁止公开批评，我就不支持它免于定期改选',
  codes: 'Bvbvbaaabaav',
};

export const legacyHash = '#report=1.' + Buffer.from(JSON.stringify(Object.values(legacyReport))).toString('base64url');

export function mixedEconomyReport(note) {
  const opening = 'NYYYYYNYYNYNNYY?YN?YYN?YYYNYNNNYNN?YYYNYNNYYN?Y?NNNNYYYYYYNN?YYNNYNYY?YN?YNNN?YY?YYYYYYNNYY?NY?NYNYNYN';
  const initial = recordedInitial(opening, '2.1.0');
  let state = reduceSurvey(initial, { type: 'pressure' });
  const rounds = [
    ['labour', 'no', 'required'],
    ['disobedience', 'relevant', 'keep'],
    ['term', 'a', 'right'],
    ['patents', 'both', 'yes', 'condition'],
    ['migration', 'yes', 'required'],
    ['speech', 'plural', 'explore', 'reject'],
  ];
  for (const [topic, ...choices] of rounds) {
    for (const choice of choices) {
      const prompt = currentPrompt(state);
      assert.equal(prompt.id.split(':')[0], topic);
      state = submitChoice(state, choice, topic === 'patents' && prompt.kind === 'cost' ? note : '');
    }
  }
  assert.equal(state.phase, 'result');
  assert.deepEqual(restoreSurvey(state), state);
  return { initial, result: state };
}
