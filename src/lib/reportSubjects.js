import { reportDomains } from '../data/reportDomains.js';
import { directionPairs } from '../data/reportDirections.js';
import { byTopic } from './surveyBank.js';
import { resolutions, tendency } from './surveyReport.js';

const readings = new Map();
for (const { directions, topics } of directionPairs) {
  for (const [id, [anchor, question]] of Object.entries(topics)) {
    const { poles } = byTopic.get(id);
    if (!poles.includes(anchor)) throw new Error('议题方向与主张不符 ' + id);
    readings.set(id, { question, tones: poles[0] === anchor ? directions : [...directions].reverse() });
  }
}

export const subjectKind = group => group.rows.length ? group.side || 'open' : 'empty';

export function directionTone(id, direction) {
  return readings.get(id).tones[byTopic.get(id).poles.indexOf(direction)];
}

export function subjectTone(group) {
  return group.side ? directionTone(group.topic.id, group.direction) : subjectKind(group);
}

export function subjectView(group, label) {
  const { topic, status, trail } = group;
  const last = trail.at(-1)?.choice;
  const resolution = resolutions[last];
  const kind = subjectKind(group);
  const direction = !['disputed', 'revised'].includes(status) && resolution ? resolution : tendency(group);
  return {
    id: topic.id, title: topic.title, label, poles: topic.poles, status, kind, direction,
    tone: subjectTone(group), ...readings.get(topic.id),
  };
}

export function subjectSections(groups) {
  const byId = new Map(groups.map(group => [group.topic.id, group]));
  return reportDomains.flatMap(domain => domain.sections.map(({ id, title, label, topics }) => ({
    id, title, label, domain: domain.id,
    items: Object.entries(topics).map(([topic, name]) => subjectView(byId.get(topic), name)),
  })));
}

export function describeSubjects(groups) {
  return subjectSections(groups).flatMap(section => section.items);
}
