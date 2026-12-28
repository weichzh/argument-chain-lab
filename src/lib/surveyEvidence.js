import { probeFor, probes } from './surveyProbes.js';
import { byCase, byTopic, cases, links, primaryTopics, topics, transferable } from './surveyBank.js';
import { selectPressure } from './surveyAgenda.js';
import { authorityTopics, roleFirstTopics } from '../data/survey/routing.js';

export { variedOrder } from './surveyAgenda.js';

export { byCase, byTopic, cases, primaryTopics, surveyVersion, topics } from './surveyBank.js';
export const responses = { yes: '支持', no: '不支持', unsure: '我拿不准' };
export const decided = answer => ['yes', 'no'].includes(answer?.choice);
export const answered = answer => Boolean(answer && answer.choice !== 'skip');
export const otherLabels = { own: '自己的说法', skip: '先到这里' };
export const answerLabel = row => responses[row.choice] || otherLabels[row.choice];
export const sideFor = (item, row) => !decided(row) ? null : row.choice === 'yes' ? item.side : (item.side === 'a' ? 'b' : 'a');
export const sideIndex = side => side === 'a' ? 0 : 1;

export function evidence(survey, topic, initial) {
  const rows = topic.cases.filter(item => (!initial || survey.initialIds.includes(item.id)) && answered(survey.answers[item.id]))
    .map(item => ({ item, ...survey.answers[item.id], side: sideFor(item, survey.answers[item.id]) }));
  const clear = rows.filter(decided);
  const varied = clear.some(row => row.side !== clear[0].side);
  const qualified = rows.some(row => row.note || !decided(row));
  const status = varied ? 'varied' : qualified ? 'open' : clear.length >= 2 ? 'aligned' : 'sparse';
  const endorsements = new Set(clear.filter(row => row.choice === 'yes').map(row => row.side));
  const [endorsed] = endorsements;
  const side = endorsements.size === 1 && clear.filter(row => row.side === endorsed).length >= 2
    && clear.filter(row => row.side !== endorsed).length < 2 ? endorsed : null;
  const direction = side && topic.poles[sideIndex(side)];
  return { topic, rows, clear, direction, side, status };
}

export function matchedLink(survey, topic) {
  return links.find(link => link.pair[0].startsWith(topic.id + '.') && link.pair.every(id => {
    const record = survey.answers[id];
    return record?.choice === 'yes' && !record.note;
  }));
}

export function linkedCase(round) {
  if (round?.start !== 'conflict') return null;
  return links.find(link => link.pair.every((id, i) => id === round.refs[i]));
}

export function currentSubjectRows(trail) {
  const start = trail.findLastIndex(row => ['association', 'cooperation', 'production'].includes(row.kind));
  return trail.slice(Math.max(0, start));
}

export function roundSubject(round, kind) {
  const trail = round.trail.filter(answered);
  if (!kind && !trail.length) return undefined;
  if (kind === 'production' || trail.some(row => row.kind === 'production')) return '自治组织的生产与分配';
  if (kind === 'cooperation' || trail.some(row => row.kind === 'cooperation')) return '村庄用水与自愿协商';
  if (kind === 'association' || trail.some(row => row.kind === 'association')) return '公共事务的决定权';
  return linkedCase(round)?.title;
}

export function linkOutcome(round) {
  const link = linkedCase(round);
  if (!link) return null;
  const [initial, next] = round.trail;
  const choice = initial?.choice;
  if (!['a', 'b'].includes(choice)) return null;
  if (!link.swap) return { text: link.findings[choice], limited: link.limited[choice] };
  if (next?.kind !== 'swap' || !['a', 'b'].includes(next.choice)) return null;
  const limited = choice === next.choice ? link.limited[choice] : link.swap.limited;
  return { text: link.swap.findings[choice + next.choice], limited };
}

export function pressureBasis(survey, group) {
  const { topic, rows, clear, status } = group;
  const refs = rows.map(row => row.item.id);
  const probe = probeFor(survey, topic);
  if (probe && (status === 'aligned' || (probe === 'resistance' && status === 'open'))) {
    return { start: probe, refs: refs.slice(0, 2) };
  }
  if (status === 'varied') {
    const pair = [clear[0], clear.find(row => row.side !== clear[0].side)];
    return { start: 'difference', refs: pair.map(row => row.item.id) };
  }
  const uncertain = rows.find(row => row.choice === 'unsure');
  if (uncertain) return { start: 'unclear', refs: [uncertain.item.id] };
  const link = matchedLink(survey, topic);
  if (link) return { start: 'conflict', refs: link.pair };
  if (!refs.includes(topic.cases[0].id)) return { start: 'scope', refs: [refs[0]] };
  return { start: roleFirstTopics.has(topic.id) ? 'role' : 'reason', refs: [refs[0]] };
}

export function planPressure(survey) {
  const order = new Set([...survey.initialIds, ...Object.keys(survey.answers)].map(id => byCase.get(id).topic));
  const groups = new Map([...order].map(id => [id, evidence(survey, byTopic.get(id), false)]));
  const starts = new Map();
  for (const group of groups.values()) {
    const id = group.topic.id;
    if (!group.rows.length || survey.rounds[id] || survey.rounds[id + '/critique']) continue;
    starts.set(id, pressureBasis(survey, group).start);
  }
  return selectPressure(survey, groups, starts);
}

export const discrepancy = attempt => decided(attempt.answer) && attempt.answer.choice !== attempt.expected;

export const attemptCurrent = (survey, attempt) => [...attempt.basis, { id: attempt.id, ...attempt.answer }]
  .every(row => {
    const current = survey.answers[row.id];
    return current?.choice === row.choice && current.note === (row.note || '');
  });

export function inferenceBlocked(survey, topic) {
  if (survey.attempts.some(entry => byCase.get(entry.id).topic === topic.id && discrepancy(entry))) return true;
  return Object.values(survey.rounds).some(round => {
    const response = round.trail[0]?.choice;
    if (probes[round.start]?.suspendPredictions?.[response]?.includes(topic.id)) return true;
    if (authorityTopics.has(topic.id) && round.trail.some(row => row.kind === 'association' && row.choice === 'voluntary')) return true;
    if (!round.refs.some(id => byCase.get(id).topic === topic.id)) return false;
    if (round.start === 'critique' && round.trail.some(answered)) return true;
    if (round.trail.some(row => [
      'own', 'reject', 'exception', 'incomparable', 'independent', 'unsure', 'undecided', 'open', 'different', 'qualify', 'neither',
      'relevant', 'personal', 'permission', 'equal', 'first', 'second', 'factor', 'additional', 'impact', 'avoid', 'revise', 'explains', 'keep', 'consent',
    ].includes(row.choice))) return true;
    const outcome = linkOutcome(round);
    if (outcome) {
      const last = round.trail.at(-1);
      if (['explore', 'plural', 'policy'].includes(last.choice) || (last.kind === 'authority' && last.choice === 'outcome')) return true;
      return outcome.limited === topic.id;
    }
    return round.trail.some(row => ['explore', 'plural'].includes(row.choice)
      || (row.kind === 'defence' && decided(row) && row.choice !== survey.answers[round.refs[1]].choice)
      || (['role', 'cost', 'effect', 'fact', 'minimum', 'mandate'].includes(row.kind)
        && decided(row) && row.choice !== survey.answers[round.refs[0]].choice));
  });
}

export function predict(survey, item) {
  if (!item.context || item.index < 2 || answered(survey.answers[item.id])) return null;
  const topic = byTopic.get(item.topic);
  const { status, clear, side } = evidence(survey, topic, false);
  if (!side || status !== 'aligned' || inferenceBlocked(survey, topic)) return null;
  const comparable = clear.filter(row => row.item.context === item.context);
  if (comparable.length < 2 || !comparable.some(row => row.choice === 'yes')) return null;
  return {
    id: item.id, expected: item.side === side ? 'yes' : 'no', rule: 'proposition-v2',
    basis: comparable.map(row => ({ id: row.item.id, choice: row.choice })),
  };
}

export function progress(survey) {
  const direct = cases.filter(item => answered(survey.answers[item.id]));
  const inferred = transferable.filter(item => predict(survey, item));
  const groups = topics.map(topic => evidence(survey, topic, false));
  const rounds = Object.values(survey.rounds).filter(round => round.trail.some(answered));
  return {
    direct, inferred,
    missing: cases.filter(item => !answered(survey.answers[item.id])),
    visited: survey.initialIds.length,
    covered: groups.filter(g => g.rows.length).length,
    compared: groups.filter(g => g.clear.length >= 2).length,
    examined: new Set(rounds.map(round => round.topic)).size,
  };
}
