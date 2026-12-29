import { surveyAreas } from '../data/surveyAreas.js';
import { byTopic, isDirect, isLegacySurvey, openingFor } from './surveyBank.js';
import { decided, sideFor } from './surveyRelations.js';

const areaByTopic = new Map(surveyAreas.map(area => [area.base, area]));

export function topicOrder(answers) {
  const order = [];
  const remaining = new Set(areaByTopic.keys());
  let id = surveyAreas[0].base;
  while (remaining.size) {
    const area = areaByTopic.get(id);
    order.push(area);
    remaining.delete(id);
    const topic = byTopic.get(id);
    const first = answers[topic.main.id] ? topic.main : topic.cases[0];
    const next = area.next[sideFor(first, answers[first.id]) || 'unsure'];
    id = remaining.has(next) ? next : remaining.values().next().value;
  }
  return order;
}

export function sequence(answers, id, version) {
  const topic = byTopic.get(id);
  const cases = openingFor(topic, version);
  const [first, second] = cases;
  const left = answers[first.id];
  const right = answers[second.id];
  if (!left) return { next: first, progress: 0 };
  if (!right) return { next: second, progress: 1 };
  const firstSide = sideFor(first, left);
  const secondSide = sideFor(second, right);
  const complete = { next: null, progress: 4, side: null, different: false, leaning: firstSide || secondSide };
  if (!firstSide && !secondSide) return complete;
  if (firstSide === secondSide) {
    if (id === 'power' && firstSide === 'b') {
      const third = answers[cases[2].id];
      if (!third) return { next: cases[2], progress: 2 };
      if (!decided(third)) return complete;
      if (sideFor(cases[2], third) !== firstSide) return { ...complete, different: true };
    }
    return { ...complete, side: firstSide };
  }
  const mixed = firstSide && secondSide;
  const pair = mixed ? cases.slice(2, 4) : cases.slice(4, 6);
  const side = mixed ? firstSide : firstSide ? second.side : first.side;
  const third = pair.find(item => item.side === side);
  const row = answers[third.id];
  if (!row) return { next: third, progress: 2 };
  const thirdSide = sideFor(third, row);
  if (mixed && decided(row) && row.choice !== left.choice) {
    const fourth = pair.find(item => item !== third);
    if (!answers[fourth.id]) return { next: fourth, progress: 3 };
  }
  return { ...complete, different: Boolean(mixed || (thirdSide && thirdSide !== complete.leaning)) };
}

export function openingItems(survey, topic) {
  if (isDirect(survey)) return survey.answers[topic.main.id] ? [topic.main] : [];
  const recorded = topic.cases.filter(item => survey.initialIds.includes(item.id));
  if (isLegacySurvey(survey.version)) return recorded;
  const answers = Object.fromEntries(recorded.map(({ id }) => [id, survey.answers[id]]));
  let { next } = sequence(answers, topic.id, survey.version);
  while (next && survey.answers[next.id]) {
    answers[next.id] = survey.answers[next.id];
    next = sequence(answers, topic.id, survey.version).next;
  }
  return topic.cases.filter(item => answers[item.id]);
}

export function followUps(area, first, second) {
  if (first.next || second.next) return null;
  if (!first.leaning && !second.leaning) return [];
  const { branches } = area;
  if (first.side && second.side) return [branches[first.side + second.side]];
  const follow = [branches.open];
  if ((first.different || second.different) && first.leaning && second.leaning) {
    follow.push(branches[first.leaning + second.leaning]);
  }
  return follow;
}
