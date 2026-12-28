import assert from 'node:assert/strict';
import opening from '../../fixtures/survey-openings-2.1.json' with { type: 'json' };
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';

export function submitChoice(survey, choice, note) {
  const event = { type: 'submit', id: currentPrompt(survey).id, choice, note };
  const next = reduceSurvey(survey, event);
  assert.notEqual(survey, next, event.id + ' ' + choice);
  return next;
}

export function recordedInitial(sequence, version) {
  let state = restoreSurvey({ ...newSurvey(), version });
  for (const code of sequence) state = submitChoice(state, { Y: 'yes', N: 'no', '?': 'unsure' }[code], '');
  assert.equal(state.phase, 'initial');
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
