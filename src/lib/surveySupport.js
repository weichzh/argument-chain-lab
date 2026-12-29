import { byCase, caseForVersion } from './surveyBank.js';
import { directionSummary } from './surveyEvidence.js';
import { directProof, endorsement, roundProof } from './surveyFindings.js';
import { probes } from './surveyProbes.js';
import { supportsClaim } from './referencePolicy.js';

export function expressed(group, side) {
  if (!group) return false;
  if (group.main) return supportsClaim({
    sameDirection: group.side === side,
    endorsed: group.main.choice === side,
    corroborated: Boolean(group.clarified?.confirmed),
    withdrawn: !['aligned', 'explained'].includes(group.status) || group.clear.some(row => row.side !== side),
  });
  const same = group.clear.filter(row => row.side === side);
  return supportsClaim({
    sameDirection: group.side === side,
    endorsed: same.some(row => row.choice === 'yes'),
    corroborated: same.length >= 2,
    withdrawn: ['disputed', 'revised'].includes(group.status),
  });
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
    if (group.clarified?.confirmed) roundProof(survey, group.clarification, group.details).forEach(add);
    if (topic === 'power' && group.side === 'b') {
      for (const row of group.rows.filter(row => ['power.1', 'power.2'].includes(row.item.id))) add(directProof(row));
    }
  }
  for (const id of [school.requires, school.prerequisite, ...(school.declined || [])].filter(Boolean)) {
    add(directProof({ item: caseForVersion(id, survey.version), ...survey.answers[id] }));
  }
  if (distinction) add(directProof(endorsement(distinction)));
  if (core.every(group => group.main)) {
    const text = core.map(directionSummary).join('，');
    return { text, evidence: [...proof.values()] };
  }
  for (const detail of school.details || []) {
    const evidence = detailEvidence(detail, map);
    if (!evidence) continue;
    evidence.forEach(add);
    return { text: detail.text, evidence: [...proof.values()] };
  }
  if (core.length === 1 && proof.size === 1) {
    const [group] = core;
    const supporting = group.clear.find(row => row.side === group.side && !proof.has(row.item.id));
    add(directProof(supporting));
  }
  return { text: school.agreement, evidence: [...proof.values()] };
}
