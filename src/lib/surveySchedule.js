import { surveyAreas } from '../data/surveyAreas.js';
import { additionalCoverage } from '../data/survey/routing.js';
import { schools } from '../data/surveySchools.js';
import { followUps, sequence, topicOrder } from './surveySequence.js';

const branchArea = new Map(surveyAreas.flatMap(area => Object.values(area.branches).map(id => [id, area.base])));
const clarifications = schools.flatMap(({ core }) => {
  const secondary = Object.keys(core).filter(id => branchArea.has(id));
  if (secondary.length !== 1) return [];
  const [topic] = secondary;
  const required = Object.entries(core).filter(([id]) => id !== topic);
  return [{ topic, required }];
}).concat(additionalCoverage.map(({ topic, when }) => ({ topic, required: Object.entries(when) })));

function completeCoverage(rows) {
  const byBase = new Map(rows.map(row => [row.area.base, row]));
  const sides = new Map(rows.flatMap(({ area, first, second }) => [[area.base, first.side], [area.paired, second.side]]));
  for (const { topic, required } of clarifications) {
    if (!required.every(([id, side]) => sides.get(id) === side)) continue;
    const { follow } = byBase.get(branchArea.get(topic));
    if (follow && !follow.includes(topic)) follow.push(topic);
  }
}

export function openingPlan(survey) {
  const { answers } = survey;
  const rows = topicOrder(answers).map(area => {
    const first = sequence(answers, area.base);
    const second = sequence(answers, area.paired);
    return { area, first, second, follow: followUps(area, first, second) };
  });
  if (survey.version !== '2.0.1') completeCoverage(rows);
  let completed = 0;
  const primary = [];
  const follow = [];
  for (const row of rows) {
    primary.push(row.first, row.second);
    completed += row.first.progress + row.second.progress;
    if (!row.follow) continue;
    const steps = row.follow.map(id => sequence(answers, id));
    follow.push(...steps);
    completed += steps.length ? steps.reduce((sum, step) => sum + step.progress, 0) / steps.length : 4;
  }
  const firstPass = rows.map(row => row.first).find(step => step.progress === 0);
  const pending = primary.some(step => step.next) ? primary : follow;
  const priority = pending.reduce((best, row) => row.next && (!best || row.progress < best.progress) ? row : best, null);
  const total = surveyAreas.length * 12;
  return { next: firstPass?.next || priority?.next, completed, total };
}

export const firstMissing = survey => openingPlan(survey).next;
