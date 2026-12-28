import assert from 'node:assert/strict';
import { verifyCatalog } from './lib/survey/catalog.mjs';
import { schools } from '../src/data/surveySchools.js';
import { domainOf, reportDomains } from '../src/data/reportDomains.js';
import { directionNames, directionPairs } from '../src/data/reportDirections.js';
import { markers } from '../src/lib/reportArt.js';
import { byCase, byTopic, topics, cases } from '../src/lib/surveyBank.js';
import { answerLabel, planPressure, predict } from '../src/lib/surveyEvidence.js';
import { probes } from '../src/lib/surveyProbes.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey, roundRows } from '../src/lib/surveyState.js';
import { profile, spoken } from '../src/lib/surveyReport.js';

const choices = ['yes', 'no', 'unsure'];
function answer(survey, choice) {
  const prompt = currentPrompt(survey);
  const next = reduceSurvey(survey, { type: 'submit', id: prompt.id, choice, note: '' });
  assert(next !== survey, prompt.id);
  return next;
}

function verifyDomains() {
  const sections = reportDomains.flatMap(domain => domain.sections);
  const entries = sections.flatMap(section => Object.entries(section.topics));
  for (const domain of reportDomains) assert.equal(domain.sections.length, 2, domain.title);
  for (const rows of [reportDomains, sections]) {
    assert.equal(rows.length, new Set(rows.map(row => row.id)).size);
    assert.equal(rows.length, new Set(rows.map(row => row.title)).size);
  }
  assert.deepEqual(entries.map(([id]) => id).sort(), topics.map(topic => topic.id).sort(), '议题分组存在重复或遗漏');
  const assignments = directionPairs.flatMap(pair => Object.keys(pair.topics));
  assert.deepEqual(assignments.sort(), topics.map(topic => topic.id).sort(), '议题颜色存在重复或遗漏');
  assert.deepEqual(directionPairs.map(pair => pair.directions), [['left', 'right'], ['liberty', 'authority']]);
  for (const { topics } of directionPairs) {
    for (const [id, [anchor, question]] of Object.entries(topics)) {
      assert(byTopic.get(id).poles.includes(anchor), id + ' 的主张已经变化');
      assert(question.endsWith('？') && question !== byTopic.get(id).title, id + ' 需要说明比较角度');
    }
  }
  assert.deepEqual(Object.keys(markers).sort(), Object.keys(directionNames).sort());
  for (const key of ['path', 'ink']) assert.equal(new Set(Object.values(markers).map(marker => marker[key])).size, Object.keys(markers).length);
  assert.equal(entries.length, new Set(entries.map(([, label]) => label)).size, '议题简称重复');
  for (const section of sections) {
    assert(Object.keys(section.topics).length && section.label && section.title, section.id);
    for (const [id, label] of Object.entries(section.topics)) assert(label && label.length <= 3, id);
  }
}

function verifyEvidence(survey) {
  const { match, fields, overall, coverage } = profile(survey);
  if (overall) {
    assert.equal(overall, match);
    assert(!overall.scope && coverage.length > 1, overall.name);
  }
  for (const field of fields) {
    for (const id of field.core) assert.equal(domainOf.get(id), field.id, field.title);
    for (const { id } of field.signals) assert.equal(domainOf.get(id), field.id, field.title);
    assert(field.tendency && field.summary.includes(field.tendency), field.title);
    if (field.match) {
      assert(field.summary.includes(field.match.name) && field.tendency !== field.match.name, field.title);
      if (field.core.length) assert(field.signals.some(signal => field.core.includes(signal.id)), field.title);
    }
  }
  const sources = new Map(Object.entries(survey.answers).map(([id, row]) => [id, [byCase.get(id).statement, answerLabel(row)]]));
  for (const round of Object.values(survey.rounds)) {
    for (const row of roundRows(survey, round)) sources.set(row.id, [row.scene + row.question, spoken(row)]);
  }
  for (const reference of [match, ...fields.map(field => field.match)].filter(Boolean)) {
    for (const entry of [...reference.agreement, ...reference.limits]) {
      assert(entry.text && entry.evidence.length, reference.name);
      assert.equal(new Set(entry.evidence.map(row => row.id)).size, entry.evidence.length, entry.text);
      for (const row of entry.evidence) assert.deepEqual([row.statement, row.answer], sources.get(row.id), entry.text);
    }
  }
}

function verifyPairs(topic) {
  let examined = 0;
  for (const [index, first] of topic.cases.entries()) {
    assert(first.context?.trim(), first.id + ' 缺少可比情境');
    for (const second of topic.cases.slice(index + 1)) {
      for (const left of choices) for (const right of choices) {
        const observations = [[first, left], [second, right]];
        const answers = Object.fromEntries(observations.map(([item, choice]) => [item.id, { choice, note: '' }]));
        const survey = restoreSurvey({ ...newSurvey(), phase: 'result', answers });
        const positive = observations.find(([, choice]) => choice === 'yes')?.[0];
        for (const item of topic.cases.slice(2)) {
          const expected = positive && !answers[item.id] && observations.every(([other, choice]) =>
            other.context === item.context && choice === (other.side === positive.side ? 'yes' : 'no'));
          const lock = predict(survey, item);
          assert.equal(Boolean(lock), Boolean(expected), [first.id, left, second.id, right, item.id].join(' '));
          if (lock) {
            assert.deepEqual(lock.basis.map(row => row.id), [first.id, second.id]);
            assert.equal(lock.expected, item.side === positive.side ? 'yes' : 'no');
          }
          examined++;
        }
      }
    }
  }
  return examined;
}

function verifySchool(school) {
  const { name, core, probe, reason } = school;
  let state = newSurvey();
  while (state.phase === 'opening') {
    const item = byCase.get(currentPrompt(state).id);
    const side = core[item.topic];
    state = answer(state, item.id === school.prerequisite ? 'yes' : !side ? 'unsure' : item.side === side ? 'yes' : 'no');
  }
  for (const id of Object.keys(core)) assert(state.answers[id + '.2'], name + ' 未覆盖 ' + id);
  const topic = probe ? probes[probe[0]].topic : reason?.topic;
  if (topic) {
    assert(planPressure(state).includes(topic), name + ' 缺少区分性追问');
    assert.notEqual(profile(state).headline, name, name + ' 缺少追问证据');
    state = reduceSurvey(state, { type: 'pressure', topic });
    const path = probe ? [probe[1]] : [reason.choice, reason.answer];
    if (school.confirmation) path.push(school.confirmation);
    for (const choice of path) {
      for (const other of Object.keys(currentPrompt(state).options).filter(value => value !== choice)) {
        assert.notEqual(profile(answer(state, other)).headline, name, name + ' ' + other);
      }
      state = answer(state, choice);
    }
  }
  state = reduceSurvey(state, { type: 'report' });
  const { match, fields, coverage } = profile(state);
  assert.equal(match?.name, name);
  const domains = new Set(Object.keys(core).map(id => domainOf.get(id)));
  assert.deepEqual(coverage, reportDomains.filter(domain => domains.has(domain.id)).map(domain => domain.title), name);
  const represented = fields.filter(field => field.match?.name === name);
  assert.equal(represented.length, Number(domains.size === 1), name);
  verifyEvidence(state);
  let supplemented = reduceSurvey(state, { type: 'verify', mode: 'all' });
  while (supplemented.phase === 'verify') supplemented = answer(supplemented, 'unsure');
  assert.equal(Object.keys(supplemented.answers).length, cases.length);
  const retained = profile(supplemented).match;
  assert.equal(retained?.name, name, name + ' 因补答拿不准而改判');
  assert.deepEqual(retained.agreement, match.agreement, name + ' 因补答拿不准而更换依据');
  const proof = match.agreement[0].evidence;
  const required = new Set([school.requires, school.prerequisite].filter(Boolean));
  for (const [id, side] of Object.entries(core)) {
    const yes = proof.find(row => byCase.get(row.id)?.topic === id && byCase.get(row.id).side === side && state.answers[row.id]?.choice === 'yes');
    assert(yes, name + ' 缺少直接认同 ' + id);
    required.add(yes.id);
  }
  if (core.power === 'b') {
    required.add('power.1');
    required.add('power.2');
  }
  for (const id of required) {
    assert(proof.some(row => row.id === id), name + ' 缺少依据 ' + id);
    const edit = reduceSurvey(state, { type: 'edit', id });
    const changed = answer(edit, 'unsure');
    const { match: revised, fields: revisedFields } = profile(changed);
    assert.notEqual(revised?.name, name, name + ' 沿用了撤回的证据 ' + id);
    assert(!revisedFields.some(field => field.match?.name === name), name + ' 的领域结论沿用了撤回的证据 ' + id);
    verifyEvidence(changed);
  }
  return required.size;
}

verifyCatalog();
verifyDomains();
const withdrawn = schools.reduce((count, school) => count + verifySchool(school), 0);
const checked = topics.reduce((count, topic) => count + verifyPairs(topic), 0);
console.log('Survey validation: ' + schools.length + ' schools, ' + withdrawn + ' withdrawals and ' + checked + ' two-answer prediction checks.');
