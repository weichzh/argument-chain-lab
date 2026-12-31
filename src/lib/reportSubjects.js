import { reportDomains } from '../data/reportDomains.js';
import { directionPairs } from '../data/reportDirections.js';
import { byTopic } from './surveyBank.js';
import { inquiryPoles } from './surveyInquiries.js';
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

export function directionTone(id, direction, groups) {
  const group = groups?.find(item => item.topic.id === id);
  if (group?.side && group.main?.item.directions[group.side] === direction) return subjectTone(group);
  const { options, directions } = byTopic.get(id).main;
  if (direction === options.a || direction === directions.a) return readings.get(id).tones[0];
  if (direction === options.b || direction === directions.b) return readings.get(id).tones[1];
  const index = inquiryPoles(id).indexOf(direction);
  return readings.get(id).tones[index < 0 ? byTopic.get(id).poles.indexOf(direction) : index];
}

export function subjectTone(group) {
  return group.side ? readings.get(group.topic.id).tones[group.side === 'a' ? 0 : 1] : subjectKind(group);
}

export function subjectView(group, label) {
  const { topic, status, trail } = group;
  const last = trail.at(-1)?.choice;
  const resolution = resolutions[last];
  const kind = subjectKind(group);
  const direction = !group.main && !['disputed', 'revised'].includes(status) && group.effect !== 'changed' && resolution ? resolution : tendency(group);
  return {
    id: topic.id, title: topic.title, label, poles: group.poles, status, kind, direction,
    tone: subjectTone(group), ...readings.get(topic.id), ...(group.question && { question: group.question }),
    ...(group.clarified?.label === direction && { short: group.clarified.short }),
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
