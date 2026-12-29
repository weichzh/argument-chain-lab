import { surveyAreas } from '../data/surveyAreas.js';
import { additionalCoverage } from '../data/survey/routing.js';
import { byTopic, isDirect, isLegacySurvey, mainQuestions, topics } from './surveyBank.js';
import { followUps, sequence, topicOrder } from './surveySequence.js';

const branchArea = new Map(surveyAreas.flatMap(area => Object.values(area.branches).map(id => [id, area.base])));
const clarifications = additionalCoverage.map(({ topic, when }) => ({ topic, required: Object.entries(when) }));

function completeCoverage(rows) {
  const byBase = new Map(rows.map(row => [row.area.base, row]));
  const sides = new Map(rows.flatMap(({ area, first, second }) => [[area.base, first.side], [area.paired, second.side]]));
  for (const { topic, required } of clarifications) {
    if (!required.every(([id, side]) => sides.get(id) === side)) continue;
    const { follow } = byBase.get(branchArea.get(topic));
    if (follow && !follow.includes(topic)) follow.push(topic);
  }
}

function legacyPlan(answers, rows, version) {
  let completed = 0;
  const primary = [];
  const follow = [];
  for (const row of rows) {
    primary.push(row.first, row.second);
    completed += row.first.progress + row.second.progress;
    if (!row.follow) continue;
    const steps = row.follow.map(id => sequence(answers, id, version));
    follow.push(...steps);
    completed += steps.length ? steps.reduce((sum, step) => sum + step.progress, 0) / steps.length : 4;
  }
  const firstPass = rows.map(row => row.first).find(step => step.progress === 0);
  const pending = primary.some(step => step.next) ? primary : follow;
  const priority = pending.reduce((best, row) => row.next && (!best || row.progress < best.progress) ? row : best, null);
  const total = surveyAreas.length * 12;
  return { next: firstPass?.next || priority?.next, completed, total };
}

export function coveragePlan(steps) {
  let pending;
  let completed = 0;
  for (const step of steps) {
    completed += step.progress;
    if (step.next && (!pending || step.progress < pending.progress)) pending = step;
  }
  return { next: pending?.next, completed, total: steps.length * 4 };
}

function directPlan(answers) {
  const order = topicOrder(answers);
  const ids = [...order.map(area => area.base), ...order.map(area => area.paired)];
  const branches = order.map(({ base, paired, branches }) => {
    const first = answers[byTopic.get(base).main.id]?.choice;
    const second = answers[byTopic.get(paired).main.id]?.choice;
    const priority = first && second && branches[first + second] || branches.open;
    return [priority, ...Object.values(branches).filter(id => id !== priority)];
  });
  for (let index = 0; index < branches[0].length; index++) {
    for (const branch of branches) ids.push(branch[index]);
  }
  const next = ids.map(id => byTopic.get(id).main).find(item => !answers[item.id]);
  const completed = mainQuestions.filter(item => answers[item.id]).length;
  return { next, completed, total: mainQuestions.length };
}

export function openingPlan(survey) {
  const { answers, version } = survey;
  if (isDirect(survey)) return directPlan(answers);
  const rows = topicOrder(answers).map(area => {
    const first = sequence(answers, area.base, version);
    const second = sequence(answers, area.paired, version);
    return { area, first, second, follow: followUps(area, first, second) };
  });
  if (version !== '2.0.1') completeCoverage(rows);
  if (isLegacySurvey(version)) return legacyPlan(answers, rows, version);
  const steps = new Map(rows.map(row => [row.area.base, row.first]));
  for (const { area, second } of rows) steps.set(area.paired, second);
  for (const { follow } of rows) {
    for (const id of follow || []) steps.set(id, sequence(answers, id, version));
  }
  for (const { id } of topics) {
    if (!steps.has(id)) steps.set(id, sequence(answers, id, version));
  }
  return coveragePlan([...steps.values()]);
}

export const firstMissing = survey => openingPlan(survey).next;
