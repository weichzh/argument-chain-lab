import { byTopic } from '../../../src/lib/surveyBank.js';
import { newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';

export function inquiryExample(id, side) {
  const items = byTopic.get(id).openingCases.slice(0, 2);
  const answers = Object.fromEntries(items.map(item => [item.id, {
    choice: ['grid', 'mixed'].includes(side) || item.side === side ? 'yes' : 'no', note: '',
  }]));
  const state = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', answers, initialIds: Object.keys(answers) });
  return reduceSurvey(state, { type: 'pressure', topic: id, inquiry: true });
}
