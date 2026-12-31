import { domainOf, reportDomains } from '../data/reportDomains.js';
import { surveyAreas } from '../data/surveyAreas.js';
import { politicalIdeas } from '../data/surveySchools.js';
import { byCase, decided, directionSummary, linkedCase, sideIndex } from './surveyEvidence.js';
import { probeResponse, rejectsPremise, withholdsJudgment } from './surveyProbes.js';
import { directProof, endorsement, jointFinding, reservations, roundProof, quote } from './surveyFindings.js';
import { supportedAgreement } from './surveySupport.js';
import { fit, overallCandidate, sparseAnswers } from './referenceCandidates.js';
import { maximalCores, prefer, selectField, selectSignal, uniqueCover } from './referencePolicy.js';
import { comparesAnswers } from './surveyRelations.js';

const branchTopics = new Set(surveyAreas.flatMap(area => Object.values(area.branches)));

const confirmed = group => {
  if (group.trail.some(withholdsJudgment)) return false;
  const original = group.rows.find(row => row.item.id === group.round?.refs[0]);
  return group.trail.some(row => ['cost', 'effect'].includes(row.kind) && decided(row) && row.choice === original?.choice);
};
const meetsProbe = (survey, [name, choice]) => probeResponse(survey, name) === choice;

function examinedTogether(core) {
  const topics = new Set(core.map(group => group.topic.id));
  return core.some(group => group.round?.start === 'conflict' && ['a', 'b'].includes(group.trail[0]?.choice)
    && group.round.refs.every(ref => topics.has(byCase.get(ref).topic)));
}

function defended(group) {
  if (confirmed(group)) return true;
  const link = linkedCase(group.round);
  const [choice, reason, comparison] = group.trail;
  if (!link || !['a', 'b'].includes(choice?.choice)) return false;
  const priority = link.priority?.[choice.choice];
  if (priority !== group.topic.id || group.side !== group.rows.find(row => row.item.id === link.pair[0])?.side) return false;
  if (!link.authority) return reason?.choice === 'stronger';
  return reason?.choice === 'outcome' || comparison?.choice === 'policy';
}

function roleConfirmed(group) {
  if (group.round?.start !== 'role' || group.trail.at(-1)?.choice !== 'required') return false;
  const original = group.rows.find(row => row.item.id === group.round.refs[0]);
  return decided(original) && original.choice === group.trail[0].choice;
}

function distinguishes(survey, { school, supports }) {
  if (!school.distinction || !meetsProbe(survey, school.distinction)) return false;
  const related = school.distinction[2];
  return !related || supports.some(group => group.topic.id === related && group.responseStatus !== 'varied');
}

function selectMatch(survey, map, options) {
  const panel = options.find(option => option.explicitPanel);
  if (panel) return panel;
  const explicit = options.filter(({ school }) => school.probe || school.reason);
  if (explicit.length) return uniqueCover(prefer(explicit, [
    ({ reservations }) => !reservations.length,
    ({ field }) => Boolean(field),
  ]));
  if (probeResponse(survey, 'mandate') === 'yes') {
    const leadership = options.filter(({ school }) => school.core.power === 'b');
    if (leadership.length) return uniqueCover(leadership);
  }
  const clear = options.filter(({ core }) => core.every(group => group.responseStatus !== 'varied'));
  const candidates = clear.length ? clear : options;
  const narrowed = maximalCores(candidates);
  const tested = narrowed.filter(({ core }) => core.some(defended));
  const distinguished = narrowed.filter(option => distinguishes(survey, option));
  const general = distinguished.filter(({ school, core }) => school.distinction[1] === 'yes' && core.some(group =>
    group.round?.start === school.distinction[0] && group.trail.at(-1)?.choice === 'required'));
  const paired = narrowed.filter(({ core }) => examinedTogether(core));
  const broad = tested.filter(({ core }) => core.length >= 3);
  const consistent = narrowed.filter(({ core }) => core.some(roleConfirmed));
  const clarified = consistent.filter(({ school, core }) => core.length >= 3 && Object.keys(school.related).some(id => {
    const group = map.get(id);
    return comparesAnswers(group.round?.start) && group.trail[0]?.choice === 'relevant'
      && !['revised', 'disputed'].includes(group.status);
  }));
  const conditional = narrowed.filter(({ core }) => core.some(group => group.status === 'conditional'
    && group.trail.at(-1)?.choice === 'condition'));
  const addressed = narrowed.filter(({ core }) => core.some(group =>
    group.round?.start === 'conflict' && ['a', 'b'].includes(group.trail[0]?.choice)));
  const direct = narrowed.filter(({ core }) => core.some(group => group.trail.length));
  const related = narrowed.filter(({ school }) => Object.keys(school.related).some(id => map.get(id).trail.length));
  const supported = [general, clarified, broad, distinguished, tested, paired, conditional, consistent, addressed].find(list => list.length);
  if (!supported && direct.length) return uniqueCover(direct);
  if (!supported && !related.length) return uniqueCover(narrowed);
  return uniqueCover(prefer(supported || related, [
    ({ reservations }) => !reservations.length,
    ({ core }) => core.length >= 3,
    ({ school }) => school.kind === 'tradition',
  ]));
}

function agreements(survey, result, groups) {
  const distinguished = distinguishes(survey, result);
  const tested = result.core.filter(group => defended(group) || roleConfirmed(group)
    || (distinguished && group.round?.start === result.school.distinction[0]));
  const distinction = distinguished && result.supports.find(group => group.topic.id === result.school.distinction[2]);
  return [supportedAgreement(survey, result, groups, tested, distinction)];
}

function focusedIdea(survey, groups) {
  const eligible = groups.filter(group => !group.main && group.side && politicalIdeas[group.topic.id]?.[sideIndex(group.side)]);
  const clear = eligible.filter(group => group.responseStatus !== 'varied');
  const options = clear.length ? clear : eligible;
  const group = options.find(confirmed) || options.find(group => group.status === 'conditional' && group.trail.at(-1)?.choice === 'condition')
    || options.find(group => group.trail.some(row => row.kind === 'role' && decided(row))) || options[0];
  if (!group) return null;
  const { topic, side } = group;
  const name = politicalIdeas[topic.id][sideIndex(side)];
  const evidence = group.rows.filter(row => row.side === side).sort((a, b) => Number(b.choice === 'yes') - Number(a.choice === 'yes')).slice(0, 2).map(directProof);
  return {
    name, scope: name === topic.title ? '已明确表态的议题' : topic.title,
    agreement: [{ text: '支持「' + byCase.get(evidence[0].id).short + '」', evidence }],
    limits: reservations(survey, { core: [group], supports: [], reservations: [] }, groups),
  };
}

function voluntaryMatch(survey, group, power) {
  const { round, trail } = group;
  const evidence = roundProof(survey, round, trail);
  const [, association, water] = trail;
  const production = trail.find(row => row.kind === 'production');
  const confirmed = water?.choice === 'yes' || trail.some(row => row.kind === 'waterAuthority' && row.choice === 'temporary');
  const common = production?.choice === 'commons';
  const privateMarket = production?.choice === 'private';
  const specific = common || privateMarket;
  const limits = [];
  if (water) {
    const finding = jointFinding(survey, group);
    limits.push(water.choice === 'yes' ? { ...finding, label: '坚持' } : finding);
  }
  if (power.side) {
    const row = endorsement(power);
    const label = survey.initialIds.includes(row.item.id) ? '初答' : '补答';
    const text = row.item.main ? row.item.short + ' · ' + power.direction : '也支持「' + row.item.short + '」';
    limits.push({ text, label, evidence: [directProof(row)] });
  }
  const directions = { government: '自愿自治' };
  if (specific) directions.economy = common ? '生产资料共有 · 按需分配' : '私人产权 · 自愿雇佣';
  return {
    name: !confirmed ? '自愿结社' : common ? '无政府共产主义' : privateMarket ? '无政府资本主义' : '无政府主义',
    scope: specific ? '公共权力与经济制度' : '公共权力',
    domains: Object.keys(directions), directions,
    idea: specific ? '自愿加入、可以退出的自治组织可以取代政府。' : '公共事务可以由自愿结成的组织共同处理。',
    agreement: [{ text: specific ? production.options[production.choice] : association.options.voluntary, evidence }],
    limits,
  };
}

function challengedMatch(survey, groups) {
  const refusals = groups.filter(group => group.trail.some(rejectsPremise));
  const voluntary = refusals.find(group => !['disputed', 'revised'].includes(group.status)
    && group.trail[1]?.choice === 'voluntary'
    && !group.trail.some(row => row.kind === 'waterAuthority' && row.choice === 'permanent'));
  if (voluntary) return voluntaryMatch(survey, voluntary, groups.find(group => group.topic.id === 'power'));
  if (refusals.length < 2) return null;
  const match = focusedIdea(survey, groups.filter(group => !refusals.includes(group)));
  if (!match) return null;
  const source = refusals.find(group => group.round.start === 'conflict') || refusals[0];
  const row = source.trail.find(rejectsPremise);
  const text = row.note ? quote(row.note) : source.topic.title + ' · ' + row.options[row.choice];
  match.limits.unshift({ text, label: row.note ? '原话' : '保留', evidence: roundProof(survey, source.round, source.trail) });
  return match;
}

function schoolReference(survey, groups, result) {
  const { school } = result;
  const sparse = sparseAnswers(groups);
  const focus = school.focus || '已明确表态的议题';
  return {
    name: school.name, kind: school.kind, scope: school.scope || (sparse ? focus : undefined),
    coverage: reportDomains.filter(domain => result.core.some(group => domainFor(group) === domain.id)).map(domain => domain.title),
    idea: sparse ? '这次只概括你已表态的部分，其他议题大多还拿不准。' : school.idea,
    agreement: agreements(survey, result, groups), limits: reservations(survey, result, groups),
  };
}

const domainFor = group => domainOf.get(group.topic.id);

function signal(ids, map, priority) {
  const group = selectSignal(ids.map(id => map.get(id)), row => row.side, row => priority.includes(row),
    confirmed, row => ['aligned', 'explained'].includes(row.status));
  if (!group) return null;
  return { id: group.topic.id, direction: directionSummary(group) };
}

export function sectionSignal(section, map) {
  return signal(Object.keys(section.topics), map, []);
}

export function signalGroups(domain) {
  return domain.sections.flatMap(({ topics, separate }) => {
    const ids = Object.keys(topics);
    return separate ? [ids.filter(id => !separate.includes(id)), separate] : [ids];
  });
}

function fieldCandidate(local, domain) {
  return selectField(local, [
    option => option.explicitPanel,
    ({ school }) => school.reason || school.probe,
    ({ school }) => school.kind !== 'policy',
    ({ school }) => school.requires,
    ({ reservations }) => !reservations.length,
    ({ core }) => core.every(group => group.responseStatus !== 'varied'),
    ({ core }) => core.some(group => defended(group) || roleConfirmed(group)),
    ({ core }) => core.filter(group => domainFor(group) === domain.id).length >= 2,
    ({ core }) => core.some(group => branchTopics.has(group.topic.id)),
    ({ school }) => !school.scope,
  ]);
}

function unsettledLabel(seen) {
  const clarified = seen.filter(group => group.clarified?.label && !['disputed', 'revised'].includes(group.status));
  if (clarified.length) {
    const { topic, clarified: first } = clarified[0];
    if (seen.length === 1) return topic.title + ' · ' + first.label;
    if (clarified.length === seen.length && clarified.every(group => group.clarified.label === first.label)) {
      return clarified.length + ' 项' + first.short;
    }
    return clarified.length + ' 项有补充说明';
  }
  return seen.some(group => ['varied', 'conditional'].includes(group.status)) ? '分情形' : '尚未确定';
}

function fieldPositions(survey, map, groups, options, challenged) {
  return reportDomains.map(domain => {
    const seen = groups.filter(group => domainFor(group) === domain.id && group.rows.length);
    const local = options.filter(option => option.field === domain.id);
    const selected = fieldCandidate(local, domain);
    const voluntary = challenged?.domains?.includes(domain.id);
    const match = voluntary ? challenged : selected ? schoolReference(survey, groups, selected) : null;
    const core = voluntary ? [] : selected?.core.filter(group => domainFor(group) === domain.id) || [];
    const signals = voluntary ? [] : signalGroups(domain).map(ids => signal(ids, map, core)).filter(Boolean);
    const references = voluntary ? [] : maximalCores(local)
      .filter(option => option !== selected && option.core.some(group => !selected?.core.includes(group)))
      .map(option => schoolReference(survey, groups, option))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    const tendency = voluntary ? challenged.directions[domain.id] :
      signals.map(signal => signal.direction).join(' · ') || (seen.length ? unsettledLabel(seen) : '未涉及');
    const summary = match ? tendency + ' · ' + match.name : tendency;
    return {
      id: domain.id, title: domain.title, summary, tendency, match, signals, references, covered: seen.length,
      core: core.map(group => group.topic.id),
    };
  });
}

export function evaluateSchools(survey, groups, schools, fieldReferences) {
  const map = new Map(groups.map(group => [group.topic.id, group]));
  const options = schools.map(school => fit(school, map, survey)).filter(Boolean);
  const local = fieldReferences.map(school => fit(school, map, survey)).filter(Boolean);
  const challenged = challengedMatch(survey, groups);
  const { reference, overall: candidate } = overallCandidate(options, groups, Boolean(challenged));
  const specific = selectMatch(survey, map, options) || reference;
  const fallback = !specific && !options.length ? focusedIdea(survey, groups) : null;
  const match = challenged || (specific ? schoolReference(survey, groups, specific) : fallback);
  const overall = !candidate ? null : candidate === specific ? match : schoolReference(survey, groups, candidate);
  const all = [...options, ...local];
  const fields = fieldPositions(survey, map, groups, all, challenged);
  const source = match?.agreement[0].evidence.find(row => byCase.has(row.id));
  const domains = challenged?.domains || (source ? [domainOf.get(byCase.get(source.id).topic)] : []);
  const coverage = match?.coverage || fields.filter(field => domains.includes(field.id)).map(field => field.title);
  return { result: { match, fields, coverage, overall }, options: all };
}

export function matchSchools(survey, groups, schools, fieldReferences) {
  return evaluateSchools(survey, groups, schools, fieldReferences).result;
}
