import { byCase } from './surveyBank.js';
import { directProof, endorsement, roundProof } from './surveyFindings.js';
import { probes } from './surveyProbes.js';

export function expressed(group, side) {
  if (!group || group.side !== side || ['disputed', 'revised'].includes(group.status)) return false;
  const same = group.clear.filter(row => row.side === side);
  return same.length >= 2 && same.some(row => row.choice === 'yes');
}

function detailEvidence(detail, groups) {
  const evidence = [];
  for (const [topic, side] of Object.entries(detail.when || {})) {
    const group = groups.get(topic);
    if (!expressed(group, side) || group.responseStatus === 'varied') return null;
    evidence.push(directProof(endorsement(group)));
  }
  for (const id of detail.answers || []) {
    const group = groups.get(byCase.get(id).topic);
    if (['disputed', 'revised'].includes(group.status)) return null;
    const row = group.rows.find(row => row.item.id === id && row.choice === 'yes');
    if (!row) return null;
    evidence.push(directProof(row));
  }
  return evidence;
}

export function supportedAgreement(survey, result, groups, tested, distinction) {
  const { school, core } = result;
  const map = new Map(groups.map(group => [group.topic.id, group]));
  const proof = new Map();
  const add = row => proof.set(row.id, row);
  const probeTopic = school.probe && probes[school.probe[0]].topic;
  if (probeTopic && !core.includes(map.get(probeTopic))) {
    const group = map.get(probeTopic);
    roundProof(survey, group.round, group.trail).forEach(add);
  }
  for (const group of core) {
    const topic = group.topic.id;
    if (topic === probeTopic || topic === school.reason?.topic || tested.includes(group)) {
      roundProof(survey, group.round, group.trail).forEach(add);
    }
    add(directProof(endorsement(group)));
    if (topic === 'power' && group.side === 'b') {
      for (const row of group.rows.filter(row => ['power.1', 'power.2', school.requires].includes(row.item.id))) add(directProof(row));
    }
  }
  for (const id of school.declined || []) add(directProof({ item: byCase.get(id), ...survey.answers[id] }));
  if (distinction) add(directProof(endorsement(distinction)));
  for (const detail of school.details || []) {
    const evidence = detailEvidence(detail, map);
    if (!evidence) continue;
    evidence.forEach(add);
    return { text: detail.text, evidence: [...proof.values()] };
  }
  return { text: school.agreement, evidence: [...proof.values()] };
}
