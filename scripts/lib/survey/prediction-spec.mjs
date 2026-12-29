import { byTopic, cases } from '../../../src/lib/surveyBank.js';

export function predictionFromAnswers(target, answers) {
  if (target.detail || answers[target.id] || target.index < 2) return null;
  const rows = byTopic.get(target.topic).cases.filter(item => answers[item.id]);
  const observed = rows.filter(item => !item.detail);
  if (observed.some(item => answers[item.id].choice === 'unsure')) return null;
  const comparable = observed.filter(item => item.context === target.context);
  if (comparable.length < 2) return null;
  const anchor = comparable.find(item => answers[item.id].choice === 'yes');
  if (!anchor) return null;
  const response = item => item.side === anchor.side ? 'yes' : 'no';
  if (!observed.every(item => answers[item.id].choice === response(item))) return null;
  return {
    id: target.id, rule: 'proposition-v2', expected: response(target),
    basis: comparable.map(item => ({ id: item.id, choice: answers[item.id].choice })),
  };
}

export function inferableIds(answers) {
  return cases.filter(item => predictionFromAnswers(item, answers)).map(item => item.id);
}

export function expectedSupplement(before, after) {
  const answers = { ...before.answers };
  const attempts = [];
  for (const item of cases) {
    if (answers[item.id]) continue;
    const lock = predictionFromAnswers(item, answers);
    const answer = after.answers[item.id];
    if (lock) attempts.push({ ...lock, answer });
    answers[item.id] = answer;
  }
  return attempts;
}
