import { newSurvey } from '../../../src/lib/surveyState.js';

const choices = ['yes', 'no', 'unsure'].map(choice => ({ choice, note: '' }));

export function forEachAnswerState(topic, inspect) {
  const { cases } = topic;
  const survey = { ...newSurvey('proposition'), phase: 'result' };
  const { answers } = survey;
  function visit(index) {
    if (index === cases.length) return inspect(survey);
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
