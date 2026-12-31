import { probeFor, probes } from './surveyProbes.js';
import { availableCase, byCase, byTopic, caseForVersion, cases, isDirect, links, mainQuestions, topics, transferable, usesInquiries } from './surveyBank.js';
import { inquiryKey, inquiryPoles, startInquiry } from './surveyInquiries.js';
import { pendingClarifications } from './surveyClarification.js';
import { selectPressure } from './surveyAgenda.js';
import { hasDirection } from './referencePolicy.js';
import { comparableCases, comparisonPair, decided, evidenceSources, sideFor } from './surveyRelations.js';
import { openingItems } from './surveySequence.js';
import { authorityTopics, roleFirstTopics } from '../data/survey/routing.js';

export { variedOrder } from './surveyAgenda.js';

export { byCase, byTopic, cases, primaryTopics, surveyVersion, topics } from './surveyBank.js';
export const responses = { yes: '支持', no: '不支持', unsure: '我拿不准' };
export { decided, sideFor };
export const answered = answer => Boolean(answer && answer.choice !== 'skip');
export const otherLabels = { own: '自己的说法', skip: '先到这里' };
export const answerLabel = (row, item = row.item) => item?.options?.[row.choice] || responses[row.choice] || otherLabels[row.choice];
export const sideIndex = side => side === 'a' ? 0 : 1;
export const directionSummary = group => group.main?.item.directions[group.side] || group.direction;

function collectEvidence(survey, topic, initial, historical) {
  const items = initial ? openingItems(survey, topic) : topic.cases;
  const rows = items.filter(item => answered(survey.answers[item.id]))
    .map(item => ({
      item: item.previousStatement ? caseForVersion(item.id, survey.version) : item,
      ...survey.answers[item.id], side: (item.detail && !historical) || (isDirect(survey) && survey.answers[item.id].choice === 'no')
        ? null : sideFor(item, survey.answers[item.id]),
    }));
  const { substantive, pressureRows } = historical ? { substantive: rows, pressureRows: rows } : evidenceSources(rows);
  const clear = substantive.filter(row => row.side);
  const previous = historical && clear.find(row => row.side !== clear[0].side);
  const comparison = previous ? { start: 'difference', refs: [clear[0].item.id, previous.item.id] } : comparisonPair(clear);
  const uncertain = pressureRows.find(row => row.choice === 'unsure');
  const qualified = uncertain || pressureRows.some(row => row.note);
  const status = comparison ? comparison.start === 'difference' ? 'varied' : 'conditional'
    : qualified ? 'open' : clear.length >= 2 ? 'aligned' : 'sparse';
  const endorsements = new Set(clear.filter(row => row.choice === 'yes').map(row => row.side));
  const [endorsed] = endorsements;
  const agreeing = clear.filter(row => row.side === endorsed).length;
  const side = hasDirection({ endorsements: endorsements.size, agreeing, opposing: clear.length - agreeing }) ? endorsed : null;
  const poles = usesInquiries(survey.version) ? inquiryPoles(topic.id) : topic.poles;
  const direction = side && poles[sideIndex(side)];
  return { topic, rows, substantive, clear, poles, direction, side, status, comparison, uncertain, pressureRows };
}

export const contextEvidence = (survey, topic) => collectEvidence(survey, topic, false, false);
export function evidence(survey, topic, initial) {
  if (!isDirect(survey)) return collectEvidence(survey, topic, initial, false);
  const item = survey.adaptiveItems?.get(topic.id) || topic.main;
  const answer = survey.answers[item.id];
  const rows = initial ? [] : contextEvidence(survey, topic).rows;
  const main = answer && { item, ...answer, side: sideFor(item, answer) };
  if (main) rows.unshift(main);
  const substantive = rows.filter(row => !row.item.detail);
  const clear = substantive.filter(row => row.side);
  const side = main?.side || null;
  const poles = [item.options.a, item.options.b];
  const status = side ? 'aligned' : rows.length ? 'open' : 'sparse';
  return { topic, main, question: item.statement, rows, substantive, clear, poles, direction: side && item.options[side], side, status };
}
export const historicalEvidence = (survey, topic) => collectEvidence(survey, topic, false, true);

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
  const { topic, pressureRows, comparison, status, uncertain } = group;
  const refs = pressureRows.map(row => row.item.id);
  const probe = probeFor(survey, topic);
  if (probe && (status === 'aligned' || (probe === 'resistance' && status === 'open'))) {
    return { start: probe, refs: refs.slice(0, 2) };
  }
  if (comparison) return comparison;
  if (uncertain) return { start: 'unclear', refs: [uncertain.item.id] };
  const link = matchedLink(survey, topic);
  if (link) return { start: 'conflict', refs: link.pair };
  if (!refs.includes(topic.cases[0].id) || (isDirect(survey) && survey.answers[refs[0]].choice === 'no')) {
    return { start: 'scope', refs: [refs[0]] };
  }
  return { start: roleFirstTopics.has(topic.id) ? 'role' : 'reason', refs: [refs[0]] };
}

export function pressureKeys(survey) {
  const pending = pendingClarifications(survey);
  if (pending.length) return pending.slice(0, 5);
  const order = new Set([...survey.initialIds, ...Object.keys(survey.answers)].map(id => byCase.get(id).topic));
  const groups = new Map([...order].map(id => [id, contextEvidence(survey, byTopic.get(id))]));
  const starts = new Map();
  for (const group of groups.values()) {
    const id = group.topic.id;
    if (!group.rows.length || survey.rounds[id] || survey.rounds[inquiryKey(id)] || survey.rounds[id + '/critique']) continue;
    starts.set(id, pressureBasis(survey, group).start);
  }
  const plan = selectPressure(survey, groups, starts);
  if (plan.length || !isDirect(survey)) return plan;
  return [...order].filter(id => !survey.rounds[inquiryKey(id)] && !survey.rounds[id + '/critique']
    && startInquiry(survey, byTopic.get(id))).slice(0, 4).map(inquiryKey);
}

export const planPressure = survey => pressureKeys(survey).map(key => key.split('/')[0]);

export const discrepancy = attempt => decided(attempt.answer) && attempt.answer.choice !== attempt.expected;

export const attemptCurrent = (survey, attempt) => [...attempt.basis, { id: attempt.id, ...attempt.answer }]
  .every(row => {
    const current = survey.answers[row.id];
    return current?.choice === row.choice && current.note === (row.note || '');
  });

export function inferenceBlocked(survey, topic) {
  if (isDirect(survey) && survey.answers[topic.main.id]?.choice === 'unsure') return true;
  if (survey.attempts.some(entry => byCase.get(entry.id).topic === topic.id && discrepancy(entry))) return true;
  return Object.values(survey.rounds).some(round => {
    const response = round.trail[0]?.choice;
    if (probes[round.start]?.suspendPredictions?.[response]?.includes(topic.id)) return true;
    if (authorityTopics.has(topic.id) && round.trail.some(row => row.kind === 'association' && row.choice === 'voluntary')) return true;
    if (!round.refs.some(id => byCase.get(id).topic === topic.id)) return false;
    if (round.start === 'inquiry') return round.trail.some(answered);
    if (round.start === 'clarify') return round.trail.some(row => answered(row) && (row.note || row.choice !== survey.answers[round.refs[0]].choice));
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

function prediction(survey, item, historical) {
  if ((!historical && item.detail) || !availableCase(item, survey.version) || !item.context || item.index < 2 || answered(survey.answers[item.id])) return null;
  const topic = byTopic.get(item.topic);
  const { status, clear, side, substantive } = collectEvidence(survey, topic, false, historical);
  if (!side || status !== 'aligned' || inferenceBlocked(survey, topic)) return null;
  if (isDirect(survey) && survey.answers[topic.main.id] && survey.answers[topic.main.id].choice !== side) return null;
  if (isDirect(survey) && substantive.some(row => row.choice === 'no' && row.item.side === side && comparableCases(item, row.item))) return null;
  const comparable = clear.filter(row => historical
    ? item.legacyContext === row.item.legacyContext : comparableCases(item, row.item));
  if (comparable.length < 2 || !comparable.some(row => row.choice === 'yes')) return null;
  return {
    id: item.id, expected: item.side === side ? 'yes' : 'no', rule: 'proposition-v2',
    basis: comparable.map(row => ({ id: row.item.id, choice: row.choice })),
  };
}

export const predict = (survey, item) => prediction(survey, item, false);
export const previousPrediction = (survey, item) => prediction(survey, item, true);

export function progress(survey) {
  const direct = (isDirect(survey) ? [...mainQuestions, ...cases] : cases).filter(item => answered(survey.answers[item.id]));
  const inferred = transferable.filter(item => predict(survey, item));
  const groups = topics.map(topic => evidence(survey, topic, false));
  const rounds = Object.values(survey.rounds).filter(round => round.trail.some(answered));
  return {
    direct, inferred,
    missing: cases.filter(item => availableCase(item, survey.version) && !answered(survey.answers[item.id])),
    visited: survey.initialIds.length,
    covered: groups.filter(g => g.rows.length).length,
    compared: groups.filter(g => g.clear.length >= 2).length,
    examined: new Set(rounds.map(round => round.topic)).size,
  };
}
