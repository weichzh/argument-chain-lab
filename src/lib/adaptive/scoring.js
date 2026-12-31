import { positionFor } from './positions.js';
import { specialQuestions } from './special.js';
import rules from '../../data/adaptiveScoring.json' with { type: 'json' };
import { schools } from '../../data/surveySchools.js';
import { fieldReferences } from '../../data/fieldReferences.js';
import { byTopic } from '../surveyBank.js';
import { newSurvey } from '../surveyRecords.js';
import { clarificationKey, startClarification } from '../surveyClarification.js';
import { promptAt } from '../surveyPrompts.js';
import { reportGroups } from '../surveyReport.js';
import { evaluateSchools } from '../surveyMatch.js';
import { preliminaryFit } from '../referenceCandidates.js';
import { maximalCores } from '../referencePolicy.js';
import { domainOf } from '../../data/reportDomains.js';

function meaning({ card, answer }) {
  if (card.id === 'market' && card.q === '城市公交应该主要由谁经营？' && ['A', 'B', 'M'].includes(answer.symbol)) {
    return { kind: 'position' };
  }
  if (answer.parts?.length > 1) return null;
  const main = byTopic.get(card.id).main;
  const rule = rules[card.id]?.find(item => item.question === card.q && Object.hasOwn(item.choices, answer.text));
  if (rule) {
    const side = rule.choices[answer.text];
    return side && { side, kind: rule.kind };
  }
  if (card.stage || main.statement !== card.q) return null;
  const side = ['a', 'b'].find(k => main.options[k] === answer.text);
  return side && { side, kind: 'direction' };
}

function evidenceByTopic(rows) {
  const evidence = new Map();
  for (const row of rows) {
    const { card, answer } = row;
    const item = evidence.get(card.id);
    if (card.q === '这次的选择对你原来的主张有什么影响？' && answer.symbol !== 'A' && card.id !== 'market') {
      const separateRelief = card.id === 'migration' && item?.row.card.stage === 0 && answer.symbol === 'C';
      if (!separateRelief) evidence.delete(card.id);
      continue;
    }
    const mapped = meaning(row);
    if (!mapped) continue;
    if (mapped.kind === 'specific') {
      if (item) item.specific = { ...row, side: mapped.side };
      continue;
    }
    evidence.set(card.id, { ...mapped, row });
  }
  const chose = (id, text) => rows.some(row => row.card.id === id && row.answer.text === text);
  if (evidence.get('income')?.kind === 'approval' && !evidence.has('power')) evidence.delete('income');
  if (!chose('court', '由常设议会通过') || (evidence.get('federal')?.side === 'b' && !chose('federal', '地方能自己立法'))) {
    evidence.delete('federal');
  }
  if (!chose('election', '由居民投票选出')) {
    const referendum = evidence.get('referendum');
    if (referendum?.side === 'b') evidence.delete('referendum');
    else if (referendum) referendum.kind = 'position';
    const executive = evidence.get('executive');
    if (executive?.side === 'b') executive.kind = 'position';
  }
  if (rows.some(({ card, answer }) => card.id === 'power' && ['noCentral', 'communes', 'contracts'].includes(answer.value))) {
    for (const id of ['land', 'finance', 'growth', 'income', 'aid', 'strike']) {
      const item = evidence.get(id);
      if (item) item.kind = 'position';
    }
  }
  return evidence;
}

function collect(survey, evidence, checks, endorsements) {
  const prompts = {};
  for (const [id, item] of evidence) {
    const topic = byTopic.get(id);
    if (item.kind === 'position') {
      survey.adaptiveItems.set(id, positionFor(id, item, checks));
      if (!item.side) continue;
    }
    if (item.kind === 'approval') {
      const text = id === 'federal' && item.side === 'a'
        ? '地方应有自己的立法权，中央议会无权单方面收回' : topic.main.options[item.side];
      item.endorsement = { question: topic.main.statement, text, accepted: endorsements[id] === item.side };
      if (!item.endorsement.accepted) continue;
    }
    const key = topic.main.id;
    survey.initialIds.push(key);
    survey.answers[key] = { choice: item.side, note: '' };
    const round = startClarification(survey, topic);
    const prompt = promptAt(round, survey);
    const checkKey = item.kind === 'position' ? id + ':context' : id;
    const choice = item.specific?.side || checks[checkKey];
    if (!item.specific) prompts[id] = { key: checkKey, question: prompt.question, options: prompt.options, choice };
    if (!Object.hasOwn(prompt.options, choice)) continue;
    round.trail.push({ kind: prompt.kind, promptId: prompt.id, choice, note: item.specific?.note || '' });
    survey.rounds[clarificationKey(id)] = round;
  }
  return prompts;
}

const ids = groups => groups.map(group => group.topic.id);

function reference({ school, core, supports, reservations }) {
  return {
    name: school.name, idea: school.idea, kind: school.kind,
    core: ids(core), supports: ids(supports), reservations: ids(reservations),
  };
}

export function evaluateAdaptive(rows, checks = {}, endorsements = {}, special = {}) {
  const survey = { ...newSurvey(), adaptive: true, adaptiveItems: new Map() };
  const evidence = evidenceByTopic(rows);
  const prompts = collect(survey, evidence, checks, endorsements);
  const groups = specialQuestions(survey, rows, special);
  const reported = reportGroups(survey, false);
  const { result, options } = evaluateSchools(survey, reported, schools, fieldReferences);
  const map = new Map(reported.map(group => [group.topic.id, group]));
  const verified = maximalCores(options).map(reference);
  const confirmed = new Set(options.map(({ school }) => school.name));
  const candidates = [...schools, ...fieldReferences]
    .map(school => preliminaryFit(school, map, survey)).filter(Boolean);
  const references = maximalCores(candidates).filter(({ school }) => !confirmed.has(school.name)).map(reference);
  const sources = [...evidence].map(([id, item]) => ({
    id, title: item.row.card.title, question: item.row.card.q, answer: item.row.answer.text,
    domain: domainOf.get(id), confirmed: Boolean(map.get(id).clarified?.confirmed),
    side: item.side, conditional: map.get(id).status === 'conditional',
    pending: !item.side || (item.kind === 'approval' && !item.endorsement.accepted),
    position: item.position,
    endorsement: item.endorsement, check: prompts[id],
    specific: item.specific && { question: item.specific.card.q, answer: item.specific.answer.text },
  }));
  const fields = result.fields.map(({ id, title, match }) => ({
    id, title, name: match?.name, topics: sources.filter(item => item.domain === id).map(item => item.id),
  }));
  const answered = new Set(rows.map(row => row.card.id)).size;
  const overall = sources.filter(item => !item.pending && !item.conditional).length * 2 >= answered
    ? result.overall : null;
  const score = { special: groups, answered, comparable: sources.filter(item => !item.pending).length, sources, fields, verified, references, overall: overall?.name || null, match: result.match?.name || null };
  return { score, position: { ...result, groups: reported, overall } };
}

export function scoreAdaptive(rows, checks = {}, endorsements = {}, special = {}) {
  return evaluateAdaptive(rows, checks, endorsements, special).score;
}
