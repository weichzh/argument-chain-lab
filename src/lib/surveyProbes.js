import { probes } from '../data/survey/probes.js';

export { probes };

export const withholdsJudgment = row => row.kind !== 'shared'
  && ['personal', 'revise', 'open', 'reject', 'own', 'unsure'].includes(row.choice);

export const rejectsPremise = row => row.choice === 'consent'
  || (row.choice === 'reject' && !['shared', 'difference', 'parallel', 'production'].includes(row.kind));

export function probeFor(survey, topic) {
  return Object.keys(probes).find(key => {
    const probe = probes[key];
    if (['defence', 'resistance'].includes(key) && survey.version === '2.0.1') return false;
    return probe.topic === topic.id && probe.choices.every((choice, i) => {
      const answer = survey.answers[topic.cases[i].id]?.choice;
      return answer === choice || (i === 1 && probe.allowUncertain && answer === 'unsure');
    });
  });
}

export function probeResponse(survey, name) {
  const topic = probes[name].topic;
  const trail = survey.rounds[topic]?.trail;
  if (!trail || trail.some(withholdsJudgment)) return null;
  if (survey.rounds[topic + '/critique']?.trail.some(row => row.choice !== 'skip')) return null;
  const row = trail.find(row => row.kind === name);
  return ['yes', 'no'].includes(row?.choice) ? row.choice : null;
}
