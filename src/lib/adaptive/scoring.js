import { schools } from '../../data/surveySchools.js';
import { fieldReferences } from '../../data/fieldReferences.js';
import { domainOf } from '../../data/reportDomains.js';
import { reportGroup, reportGroups } from '../surveyReport.js';
import { evaluateSchools } from '../surveyMatch.js';
import { preliminaryFit } from '../referenceCandidates.js';
import { maximalCores } from '../referencePolicy.js';
import { schedule } from './engine.js';
import { direction } from './topics.js';
import { measure } from './positions.js';
import { authorityLabels, arrangements } from './government.js';

const ids = groups => groups.map(group => group.topic.id);

function reference({ school, core, supports, reservations }) {
  return {
    name: school.name, idea: school.idea, kind: school.kind,
    core: ids(core), supports: ids(supports), reservations: ids(reservations),
  };
}

function preliminaryReferences(plan, reported, options) {
  const checks = plan.queue.filter(row => row.kind === 'check');
  const further = plan.queue.filter(row => row.kind === 'special');
  if (!checks.length && !further.length) return [];
  const groups = new Map(reported.map(group => [group.topic.id, group]));
  const { survey } = plan;
  for (const { id } of checks) {
    const item = measure(id, plan);
    const choice = direction(plan.positions[id]);
    const initial = {
      ...survey, adaptiveItems: new Map(survey.adaptiveItems).set(id, item),
      answers: { ...survey.answers, [item.id]: { choice, note: '' } },
    };
    groups.set(id, reportGroup(initial, groups.get(id).topic, false));
  }
  const confirmed = new Set(options.map(row => row.school.name));
  const pending = new Set(checks.map(row => row.id));
  const probes = new Set(further.map(row => row.group === 'workerControl' ? 'ownership' : row.group));
  const candidates = [...schools, ...fieldReferences]
    .map(school => preliminaryFit(school, groups, survey))
    .filter(option => option && (option.core.some(group => pending.has(group.topic.id))
      || probes.has(option.school.distinction?.[0])));
  return maximalCores(candidates).filter(row => !confirmed.has(row.school.name)).map(reference);
}

function labelFor(plan, id) {
  if (plan.positions[id] === 'none') return '都不支持';
  if (plan.positions[id] === 'unsure') return '不确定';
  if (plan.checks[id] === 'unsure') return '情境未定';
  const supported = plan.rows.find(r => r.id === id && r.reply === 'yes'
    && ['position', 'alternative'].includes(r.kind));
  if (supported) return supported.statement;
  const excluded = plan.skipped.find(item => item.id === id);
  return excluded?.why || '待核对';
}

function sourcesFor(plan, reported) {
  const seen = new Set(plan.rows.map(row => row.id));
  return reported.filter(g => seen.has(g.topic.id)).map(group => {
    const { id, title } = group.topic;
    const side = direction(plan.positions[id]);
    const conditional = group.status === 'conditional';
    const confirmed = Boolean(group.clarified?.confirmed);
    const status = conditional ? '分情形' : confirmed ? '已核对' : side && !plan.checks[id] ? '待核对' : labelFor(plan, id);
    return { id, title, domain: domainOf.get(id), side, confirmed, conditional, status,
      answer: group.main ? group.main.item.directions[group.main.choice] : labelFor(plan, id) };
  });
}

function chartGroups(reported, sources) {
  const lookup = new Map(sources.map(s => [s.id, s]));
  return reported.map(group => {
    const source = lookup.get(group.topic.id);
    if (!source || group.main) return group;
    return { ...group, rows: [source], side: null, poles: [], question: group.topic.title, direction: source.answer };
  });
}

const cache = new WeakMap();

export function evaluateAdaptive(answers) {
  const cached = cache.get(answers);
  if (cached) return cached;
  const plan = schedule(answers);
  const { survey, positions, institutions } = plan;
  const reported = reportGroups(survey, false);
  const { result, options } = evaluateSchools(survey, reported, schools, fieldReferences);
  const sources = sourcesFor(plan, reported);
  const verified = maximalCores(options).map(reference);
  const references = preliminaryReferences(plan, reported, options);
  const clear = sources.filter(s => s.confirmed && !s.conditional);
  const overall = clear.length * 2 >= reported.length ? result.overall : null;
  const fields = result.fields.map(({ id, title, match }) => ({
    id, title, name: match?.name, topics: sources.filter(item => item.domain === id).map(item => item.id),
  }));
  const authority = authorityLabels[positions.power]?.[institutions.authority];
  const score = {
    answered: sources.length, comparable: sources.filter(s => s.side).length,
    sources, fields, verified, references, overall: overall?.name || null, match: result.match?.name || null,
    authority, arrangement: arrangements[positions.power]?.[institutions.authority],
    special: plan.special,
  };
  const groups = chartGroups(reported, sources);
  const displayFields = result.fields.map((field, i) => {
    if (field.covered || !fields[i].topics.length || field.match) return field;
    const topics = sources.filter(item => item.domain === field.id);
    const tendency = topics.every(item => item.answer === '都不支持') ? '所列方案都不支持'
      : topics.some(item => item.status === '待核对') ? '待核对' : '未确定';
    return { ...field, covered: topics.length, tendency, summary: tendency };
  });
  const position = { ...result, fields: displayFields, groups, overall };
  const evaluation = { score, position };
  cache.set(answers, evaluation);
  return evaluation;
}
