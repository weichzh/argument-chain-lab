import { domainOf } from '../data/reportDomains.js';
import { decided, linkOutcome } from './surveyEvidence.js';
import { admitsReference, allowsOverall, retainsOverall, selectOverall } from './referencePolicy.js';
import { probeResponse, probes, withholdsJudgment } from './surveyProbes.js';
import { expressed } from './surveySupport.js';

const meetsProbe = (survey, [name, choice]) => probeResponse(survey, name) === choice;

function definition(school, map, survey) {
  const option = school.alternative;
  if (!option || map.get('labour').trail.at(-1)?.choice !== 'required') return school;
  const ownership = map.get('ownership');
  if ((ownership.status !== 'varied' && !survey.workerOwnership) || ownership.side) return school;
  if (!option.declined.every(id => survey.answers[id]?.choice === 'no')) return school;
  return { ...school, ...option, details: [] };
}

function distinguished(school, map, survey) {
  if (school.core.power === 'b' && (survey.answers['power.1']?.choice !== 'yes' || survey.answers['power.2']?.choice !== 'no')) return false;
  for (const id of [school.prerequisite, school.requires]) {
    if (id && survey.answers[id]?.choice !== 'yes') return false;
  }
  if (school.probe && !meetsProbe(survey, school.probe)) return false;
  if (school.confirmation) {
    const tested = map.get(school.reason?.topic || probes[school.probe[0]].topic);
    if (['disputed', 'revised'].includes(tested.status) || tested.trail.at(-1)?.choice !== school.confirmation) return false;
  }
  if (!school.reason) return true;
  const { topic, choice, includeBoth, test, answer } = school.reason;
  const [why, response] = map.get(topic).trail;
  return why?.kind === 'reason' && (why.choice === choice || (includeBoth === true && why.choice === 'both'))
    && response?.kind === test && response.choice === answer;
}

function rejectsCore(group, school) {
  const representatives = group.topic.id === 'power' && school.core.power === 'a'
    && group.trail.some(row => row.kind === 'association' && row.choice === 'delegates');
  return !representatives && group.trail.some(row => row.choice === 'consent');
}

function candidate(school, map, survey, supportsCore) {
  const core = Object.keys(school.core).map(id => map.get(id));
  const distinction = school.distinction && meetsProbe(survey, school.distinction) ? school.distinction : null;
  const test = school.probe || distinction;
  const testedTopic = school.reason?.topic || (school.requires === 'power.3' ? 'power' : test && probes[test[0]].topic);
  const supported = core.every(group => {
    const testedChange = survey.adaptive && group.topic.id === testedTopic && group.status === 'conditional'
      && !group.clarified?.conditional && group.trail.some(row => ['effect', 'mandate', 'minimum'].includes(row.kind));
    return supportsCore(testedChange ? { ...group, status: group.responseStatus } : group, school.core[group.topic.id]);
  });
  if (!admitsReference({
    supported,
    distinguished: distinguished(school, map, survey),
    excluded: Boolean(school.excludes && meetsProbe(survey, school.excludes)),
    rejected: core.some(group => rejectsCore(group, school)),
  })) return null;
  const related = Object.keys(school.related).map(id => map.get(id)).filter(group => group.side);
  const supports = related.filter(group => group.side === school.related[group.topic.id]);
  const reservations = related.filter(group => !supports.includes(group));
  const domains = new Set(core.map(group => domainOf.get(group.topic.id)));
  const field = school.field || (domains.size === 1 ? domains.values().next().value : null);
  const explicitPanel = survey.expertPanel && school.requires === 'power.3';
  const qualifiedMinimum = survey.adaptive && distinction?.[0] === 'minimum' && distinction[1] === 'yes';
  return { school, core, supports, reservations, field, explicitPanel, qualifiedMinimum };
}

function evaluate(template, map, survey, supportsCore) {
  const school = definition(template, map, survey);
  if (school.otherBasis) {
    const specific = candidate({ ...school, ...school.otherBasis }, map, survey, supportsCore);
    if (specific) return specific;
  }
  return candidate(school, map, survey, supportsCore);
}

export function fit(template, map, survey) {
  if (survey.adaptive && template.distinction) {
    const [probe] = template.distinction;
    const competingOwnership = probe === 'ownership' && map.get('workplace').side === 'a'
      && (survey.workerOwnership || map.get('ownership').side === 'a');
    if ((probe === 'minimum' || competingOwnership) && !meetsProbe(survey, template.distinction)) return null;
  }
  return evaluate(template, map, survey, expressed);
}

export function preliminaryFit(school, map, survey) {
  if (school.distinction?.[0] === 'minimum' && probeResponse(survey, 'minimum') === 'no') return null;
  return evaluate(school, map, survey, (group, side) => group.side === side && group.status === 'aligned');
}

export function sparseAnswers(groups) {
  const direct = groups.flatMap(group => group.substantive);
  return direct.filter(row => row.item.main ? !row.side : !decided(row)).length > direct.length / 2;
}

export function overallCandidate(options, groups, challenged) {
  const sparse = sparseAnswers(groups);
  const eligible = ({ school, core, reservations }) => allowsOverall({
    tradition: school.kind === 'tradition' && !school.scope,
    topics: core.length,
    domains: new Set(core.map(group => domainOf.get(group.topic.id))).size,
    settled: core.every(group => group.responseStatus !== 'varied'),
    counterexample: reservations.length > 0,
    sparse, challenged,
  });
  const limited = new Set(groups.map(group => linkOutcome(group.round)?.limited).filter(Boolean));
  const retained = ({ core, qualifiedMinimum }) => retainsOverall({
    settled: core.every(group => ['aligned', 'explained'].includes(group.status)
      || (qualifiedMinimum && group.topic.id === 'income' && group.status === 'conditional' && group.clarified?.confirmed)),
    withheld: core.some(group => group.trail.some(withholdsJudgment)),
    limited: core.some(group => limited.has(group.topic.id)),
  });
  return selectOverall(options, eligible, retained);
}
