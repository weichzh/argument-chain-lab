import { domainOf, reportDomains } from '../data/reportDomains.js';
import { politicalIdeas, schools } from '../data/surveySchools.js';
import { byCase, decided, linkedCase, sideIndex } from './surveyEvidence.js';
import { probeResponse, probes, rejectsPremise, withholdsJudgment } from './surveyProbes.js';
import { directProof, endorsement, jointFinding, reservations, roundProof, quote } from './surveyFindings.js';
import { expressed, supportedAgreement } from './surveySupport.js';

const confirmed = group => {
  if (group.trail.some(withholdsJudgment)) return false;
  const original = group.rows.find(row => row.item.id === group.round?.refs[0]);
  return group.trail.some(row => ['cost', 'effect'].includes(row.kind) && decided(row) && row.choice === original?.choice);
};
const meetsProbe = (survey, [name, choice]) => probeResponse(survey, name) === choice;

function fit(school, map, survey) {
  if (school.prerequisite && survey.answers[school.prerequisite]?.choice !== 'yes') return null;
  if (school.probe && !meetsProbe(survey, school.probe)) return null;
  if (school.confirmation) {
    const tested = map.get(school.reason?.topic || probes[school.probe[0]].topic);
    if (['disputed', 'revised'].includes(tested.status) || tested.trail.at(-1)?.choice !== school.confirmation) return null;
  }
  if (school.excludes && meetsProbe(survey, school.excludes)) return null;
  if (school.requires && survey.answers[school.requires]?.choice !== 'yes') return null;
  if (school.alternative && map.get('labour').trail.at(-1)?.choice === 'required'
    && school.alternative.declined.every(id => survey.answers[id]?.choice === 'no')
    && map.get('ownership').status === 'varied' && !map.get('ownership').side) {
    school = { ...school, ...school.alternative, details: [] };
  }
  const core = Object.keys(school.core).map(id => map.get(id));
  if (!core.every(group => expressed(group, school.core[group.topic.id]))) return null;
  if (school.core.power === 'b' && (survey.answers['power.1']?.choice !== 'yes' || survey.answers['power.2']?.choice !== 'no')) return null;
  if (school.reason) {
    const { topic, choice, includeBoth, test, answer } = school.reason;
    const [why, response] = map.get(topic).trail;
    if (why?.kind !== 'reason' || (why.choice !== choice && !(includeBoth && why.choice === 'both'))) return null;
    if (response?.kind !== test || response.choice !== answer) return null;
  }
  const related = Object.keys(school.related).map(id => map.get(id)).filter(group => group.side);
  const supports = related.filter(group => group.side === school.related[group.topic.id]);
  const reservations = related.filter(group => !supports.includes(group));
  return { school, core, supports, reservations };
}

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
  if (!options.length) return null;
  const explicit = options.find(({ school }) => school.probe || school.reason);
  if (explicit) return explicit;
  const leadership = options.find(({ school }) => school.core.power === 'b' && probeResponse(survey, 'mandate') === 'yes');
  if (leadership) return leadership;
  const clear = options.filter(({ core }) => core.every(group => group.responseStatus !== 'varied'));
  const candidates = clear.length ? clear : options;
  const narrowed = candidates.filter(({ core }) => !candidates.some(other =>
    other.core.length > core.length && core.every(group => other.core.includes(group))));
  const tested = narrowed.filter(({ core }) => core.some(defended));
  const distinguished = narrowed.filter(option => distinguishes(survey, option));
  const general = distinguished.filter(({ school, core }) => school.distinction[1] === 'yes' && core.some(group =>
    group.round?.start === school.distinction[0] && group.trail.at(-1)?.choice === 'required'));
  const paired = narrowed.filter(({ core }) => examinedTogether(core));
  const broad = tested.filter(({ core }) => core.length >= 3);
  const consistent = narrowed.filter(({ core }) => core.some(roleConfirmed));
  const clarified = consistent.filter(({ school, core }) => core.length >= 3 && Object.keys(school.related).some(id => {
    const group = map.get(id);
    return group.round?.start === 'difference' && group.trail[0]?.choice === 'relevant'
      && !['revised', 'disputed'].includes(group.status);
  }));
  const conditional = narrowed.filter(({ core }) => core.some(group => group.status === 'conditional'
    && group.trail.at(-1)?.choice === 'condition'));
  const addressed = narrowed.filter(({ core }) => core.some(group =>
    group.round?.start === 'conflict' && ['a', 'b'].includes(group.trail[0]?.choice)));
  const supported = [general, clarified, broad, distinguished, tested, paired, conditional, consistent, addressed, narrowed].find(list => list.length);
  return supported?.find(({ reservations }) => !reservations.length) || supported?.[0];
}

function agreements(survey, result, groups) {
  const distinguished = distinguishes(survey, result);
  const tested = result.core.filter(group => defended(group) || roleConfirmed(group)
    || (distinguished && group.round?.start === result.school.distinction[0]));
  const distinction = distinguished && result.supports.find(group => group.topic.id === result.school.distinction[2]);
  return [supportedAgreement(survey, result, groups, tested, distinction)];
}

function focusedIdea(survey, groups) {
  const eligible = groups.filter(group => group.side && politicalIdeas[group.topic.id]?.[sideIndex(group.side)]);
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
  const [, association, water, production] = trail;
  const confirmed = water?.choice === 'yes';
  const common = production?.choice === 'commons';
  const privateMarket = production?.choice === 'private';
  const specific = common || privateMarket;
  const limits = [];
  if (water) {
    const finding = jointFinding(survey, group);
    limits.push(confirmed ? { ...finding, label: '坚持' } : finding);
  }
  if (power.side) {
    const row = endorsement(power);
    const label = survey.initialIds.includes(row.item.id) ? '初答' : '补答';
    limits.push({ text: '也支持「' + row.item.short + '」', label, evidence: [directProof(row)] });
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

function challengedMatch(survey, groups, result) {
  const refusals = groups.filter(group => group.trail.some(rejectsPremise));
  const voluntary = refusals.find(group => !['disputed', 'revised'].includes(group.status) && group.trail[1]?.choice === 'voluntary');
  if (voluntary) return voluntaryMatch(survey, voluntary, groups.find(group => group.topic.id === 'power'));
  if (refusals.length < 2 || !result) return null;
  if (!refusals.some(group => result.core.includes(group) || result.supports.includes(group))) return null;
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
  const direct = groups.flatMap(group => group.rows);
  const sparse = direct.filter(row => !decided(row)).length > direct.length / 2;
  const focus = school.focus || '已明确表态的议题';
  return {
    name: school.name, scope: school.scope || (sparse ? focus : undefined),
    idea: sparse ? '这次只概括你已表态的部分，其他议题大多还拿不准。' : school.idea,
    agreement: agreements(survey, result, groups), limits: reservations(survey, result, groups),
  };
}

const domainFor = group => domainOf.get(group.topic.id);

export function sectionSignal(section, map, priority) {
  const supported = Object.keys(section.topics).map(id => map.get(id)).filter(group => group.side);
  const relevant = supported.filter(group => priority.includes(group));
  const eligible = relevant.length ? relevant : supported;
  const group = eligible.find(confirmed) || eligible.find(group => group.status === 'aligned') || eligible[0];
  if (!group) return null;
  return { id: group.topic.id, direction: group.direction };
}

function fieldPositions(survey, map, groups, options, challenged) {
  return reportDomains.map(domain => {
    const seen = groups.filter(group => domainFor(group) === domain.id && group.rows.length);
    const local = options.filter(({ core }) => core.every(group => domainFor(group) === domain.id));
    const selected = selectMatch(survey, map, local);
    const voluntary = challenged?.domains?.includes(domain.id);
    const match = voluntary ? challenged : selected ? schoolReference(survey, groups, selected) : null;
    const core = voluntary ? [] : selected?.core || [];
    const signals = voluntary ? [] : domain.sections.map(section => sectionSignal(section, map, core)).filter(Boolean);
    const unsettled = seen.some(group => ['varied', 'conditional'].includes(group.status)) ? '分情形' : '尚未确定';
    const tendency = voluntary ? challenged.directions[domain.id] :
      signals.map(signal => signal.direction).join(' · ') || (seen.length ? unsettled : '未涉及');
    const summary = match ? tendency + ' · ' + match.name : tendency;
    return {
      id: domain.id, title: domain.title, summary, tendency, match, signals, covered: seen.length,
      core: core.map(group => group.topic.id),
    };
  });
}

function crossDomain(result) {
  if (!result || result.school.scope || result.core.length < 3 || result.reservations.length) return false;
  if (new Set(result.core.map(domainFor)).size < 2) return false;
  return result.core.every(group => group.status === 'aligned' && !group.trail.some(withholdsJudgment));
}

export function matchSchools(survey, groups) {
  const map = new Map(groups.map(group => [group.topic.id, group]));
  const options = schools.map(school => fit(school, map, survey)).filter(Boolean);
  const selected = selectMatch(survey, map, options);
  const challenged = challengedMatch(survey, groups, selected);
  const match = challenged || (selected ? schoolReference(survey, groups, selected) : focusedIdea(survey, groups));
  const qualified = challenged ? options.filter(option => !option.core.some(group => group.trail.some(rejectsPremise))) : options;
  const fields = fieldPositions(survey, map, groups, qualified, challenged);
  const core = !challenged && selected ? selected.core : [];
  const applies = new Set(challenged?.domains || core.map(domainFor));
  if (match && !applies.size) {
    const source = match.agreement[0].evidence.find(row => byCase.has(row.id));
    if (source) applies.add(domainOf.get(byCase.get(source.id).topic));
  }
  const coverage = fields.filter(field => applies.has(field.id)).map(field => field.title);
  const overall = !challenged && !match?.scope && crossDomain(selected) && !options.some(other =>
    other !== selected && crossDomain(other) && !other.core.every(group => core.includes(group)));
  return { match, fields, coverage, overall: overall ? match : null };
}
