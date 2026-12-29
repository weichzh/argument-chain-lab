import assert from 'node:assert/strict';
import { surveyAreas } from '../../../src/data/surveyAreas.js';
import { politicalIdeas, referenceKinds, schools } from '../../../src/data/surveySchools.js';
import { referenceReadings } from '../../../src/data/referenceReadings.js';
import { fieldReferences } from '../../../src/data/fieldReferences.js';
import { domainOf } from '../../../src/data/reportDomains.js';
import { additionalCoverage, authorityTopics, reasonPriority, roleFirstTopics } from '../../../src/data/survey/routing.js';
import { probes } from '../../../src/data/survey/probes.js';
import { availableCase, byCase, byTopic, cases, links, primaryTopics, surveyVersion, surveyVersions, topics } from '../../../src/lib/surveyBank.js';
import main from '../../../src/data/survey/main.json' with { type: 'json' };

const legacyFacts = { trial: ['delay', 'authentic', 'defence'], borders: ['shortage', 'quota', 'arrival'] };

function words(label, fields, row) {
  for (const key of fields) {
    const value = row?.[key];
    assert(typeof value === 'string' && value.trim() && value.trim() === value, label + ' 缺少有效文本 ' + key);
  }
}

function unique(items, field) {
  const seen = new Map();
  for (const row of items) {
    const label = row.id || row.title || row.name;
    assert(!seen.has(row[field]), label + ' 与 ' + seen.get(row[field]) + ' 重复 ' + field);
    seen.set(row[field], label);
  }
}

function verifyCriteria(id, criteria) {
  assert(Array.isArray(criteria) && criteria.length >= 2 && criteria.length <= 4, id + ' 应提供 2 至 4 个判断条件');
  assert.equal(new Set(criteria).size, criteria.length, id + ' 的判断条件重复');
  words(id, criteria.keys(), criteria);
}

export function verifyTopic(topic) {
  const { id, criteria, stress, poles, positions, missing } = topic;
  assert.match(id, /^[a-z][a-zA-Z0-9]*$/);
  words(id, ['title', 'short', 'action', 'role', 'fact', 'common', 'distinction', 'roleCondition'], topic);
  assert.equal(poles.length, 2, id);
  assert(poles.every(pole => pole.length >= 2 && pole.length <= 4), id);
  assert.equal(positions.length, 2, id);
  words(id, [0, 1], positions);
  verifyCriteria(id, criteria);
  if (topic.caseCriteria) {
    const rules = topic.caseCriteria;
    assert(Array.isArray(rules) && rules.length, id + ' 的情境条件为空');
    verifyCriteria(id, [...criteria, ...rules.map(rule => rule.text)]);
    for (const { anyOf } of rules) {
      assert(Array.isArray(anyOf) && anyOf.length && anyOf.length === new Set(anyOf).size, id + ' 的条件缺少有效题号');
      for (const key of anyOf) {
        assert(topic.cases.some(item => item.id === key && !item.detail), id + ' 的条件引用无关题目 ' + key);
      }
    }
  }
  assert(missing && Object.keys(missing).length >= 2, id + ' 缺少可选的补充事实');
  for (const [key, values] of Object.entries(missing)) {
    assert(!['own', 'skip', 'open', 'different'].includes(key), id + ' 补充事实与操作重名 ' + key);
    if (!legacyFacts[id]?.includes(key)) assert.match(key, /^fact[1-9][0-9]{0,15}$/, id + ' 补充事实编号无效 ' + key);
    assert(Array.isArray(values) && values.length === 2, id + ' ' + key);
    words(id + ' ' + key, [0, 1], values);
  }
  for (const index of [0, 1]) {
    const entries = Object.values(missing).map(pair => pair[index]);
    assert.equal(new Set(entries).size, entries.length, id + ' 补充事实重复');
  }
  for (const side of ['a', 'b']) {
    const label = id + '.stress.' + side;
    words(label, ['effect', 'change', 'principle', 'cost', 'effectCondition', 'costCondition'], stress[side]);
    for (const variant of ['alternative', 'technical']) {
      if (stress[side][variant]) words(label + '.' + variant, ['reason', 'change', 'condition'], stress[side][variant]);
    }
    if (stress[side].costCriteria) {
      assert.equal(stress[side].costCriteria.length, 2, label);
      verifyCriteria(label, stress[side].costCriteria);
    }
  }
  for (const item of topic.cases) {
    assert(item.since === undefined || surveyVersions.slice(3).includes(item.since), item.id + ' 的起始版本无效');
    assert(availableCase(item, surveyVersion), item.id + ' 还未启用');
    words(item.id, ['statement', 'short', 'context'], item);
    assert(item.statement.endsWith('。') && !item.statement.includes('？'), item.id);
    assert(item.statement.length >= 20 && item.statement.length <= 52 && item.short.length <= 20, item.id);
    if (item.previousStatement !== undefined) {
      words(item.id, ['previousStatement'], item);
      assert(!item.since && item.previousStatement !== item.statement && item.previousStatement.endsWith('。'), item.id + ' 旧题干无效');
    }
  }
  assert(topic.previousOpening.every(item => availableCase(item, '2.2.0')), id + ' 的旧存档引用了新题');
  assert(new Set(topic.cases.filter(item => !item.detail).map(item => item.context)).size >= 2, id + ' 缺少独立情境');
}

function verifyAreaAssignments() {
  const base = new Set(primaryTopics.map(t => t.id));
  const first = new Set(surveyAreas.flatMap(area => [area.base, area.paired]));
  const branches = surveyAreas.flatMap(area => Object.values(area.branches));
  assert.equal(first.size, surveyAreas.length * 2);
  assert.deepEqual([...first, ...branches].sort(), topics.map(topic => topic.id).sort());
  for (const { base: id, next, branches } of surveyAreas) {
    assert.deepEqual(Object.keys(branches).sort(), ['aa', 'ab', 'ba', 'bb', 'open'], id);
    assert.deepEqual(Object.keys(next).sort(), ['a', 'b', 'unsure'], id);
    for (const successor of Object.values(next)) assert(base.has(successor), id + ' 无效的下一议题 ' + successor);
  }
  const reasonTopics = new Set(schools.filter(school => school.reason).map(school => school.reason.topic));
  assert.deepEqual([...reasonPriority].sort(), [...reasonTopics].sort(), '区分理由的追问需要明确顺序');
  for (const { topic, when } of additionalCoverage) {
    assert(branches.includes(topic), topic);
    for (const [id, side] of Object.entries(when)) assert(first.has(id) && ['a', 'b'].includes(side), topic + ' ' + id);
  }
  for (const id of [...authorityTopics, ...roleFirstTopics]) assert(byTopic.has(id), id);
}

function verifyConflict(link) {
  const { title, pair, limited, priority, authority, swap } = link;
  words(title, ['title', 'scene', 'question', 'a', 'b', 'common'], link);
  assert.equal(pair.length, 2, title);
  for (const id of pair) assert(byCase.has(id), title + ' 引用了未知题号 ' + id);
  const related = pair.map(id => byCase.get(id).topic);
  assert.notEqual(related[0], related[1], title);
  assert.equal(link.criteria.length, 2, title);
  verifyCriteria(title, link.criteria);
  assert(link.common.endsWith('。') && related.every(id => byTopic.get(id).common !== link.common), title);
  words(title, ['a', 'b'], link.findings);
  assert.deepEqual(Object.keys(limited).sort(), ['a', 'b'], title);
  const restricted = Object.values(limited).filter(id => id !== null);
  assert(restricted.length && restricted.every(id => related.includes(id)), title);
  assert.equal(new Set(restricted).size, restricted.length, title);
  for (const [choice, topic] of Object.entries(priority || {})) {
    assert(['a', 'b'].includes(choice) && related.includes(topic) && limited[choice] !== topic, title + ' ' + choice);
  }
  assert.equal(authority, Boolean(link.decisions), title);
  if (authority) for (const side of ['a', 'b']) words(title + ' ' + side, ['actor', 'policy'], link.decisions[side]);
  if (swap) {
    assert(related.includes(swap.limited) && !authority, title);
    words(title, ['scene', 'question', 'condition'], swap);
    words(title, ['aa', 'ab', 'ba', 'bb'], swap.findings);
  }
}

function verifySchool(school) {
  const { name, core, related, reason, requires, prerequisite, tradeoff } = school;
  words(name, ['name', 'idea', 'agreement'], school);
  assert(Object.hasOwn(referenceKinds, school.kind), name + ' 必须注明思想传统、制度或政策');
  const reading = referenceReadings.get(name);
  assert(reading?.title && new URL(reading.href).protocol === 'https:', name + ' 缺少相关读物');
  const domains = new Set(Object.keys(core).map(id => domainOf.get(id)));
  assert(!domains.has(undefined), name + ' 核心主张缺少领域');
  if (school.field) assert(domains.has(school.field), name + ' 缺少该领域的直接依据');
  if (domains.size > 1) assert.equal(Boolean(school.field), school.kind !== 'tradition', name + ' 适用范围不明确');
  if (school.requires) {
    const item = byCase.get(school.requires);
    assert(item && !item.detail && core[item.topic] === item.side, name + ' 区分题与核心方向不符');
  }
  if (Object.keys(core).length === 1) assert(requires || school.probe || reason, name + ' 单个议题需要区分题');
  assert(Object.keys(core).length && Object.keys(core).every(id => !(id in related)), name);
  for (const id of [requires, prerequisite].filter(Boolean)) assert(byCase.has(id), name + ' ' + id);
  for (const condition of [school.probe, school.excludes, school.distinction].filter(Boolean)) {
    const [key, choice, topic] = condition;
    assert(probes[key] && ['yes', 'no'].includes(choice), name + ' ' + key);
    if (topic) assert(related[topic], name + ' 未声明关联议题 ' + topic);
  }
  if (reason) assert(core[reason.topic] && ['cost', 'effect'].includes(reason.test), name);
  if (tradeoff) {
    const item = byCase.get(tradeoff.answer);
    assert(item && tradeoff.text && core[item.topic] === item.side, name);
  }
  if (school.otherBasis) {
    const { core: other, agreement } = school.otherBasis;
    assert(agreement?.trim() && school.scope && domains.size === 1 && !school.alternative, name);
    assert(Object.keys(other).every(id => domains.has(domainOf.get(id)) && !(id in related)), name);
    assert(Object.keys(other).every(id => !(id in core) || other[id] === core[id]), name);
    assert(Object.keys(other).some(id => !(id in core)) && Object.keys(core).some(id => !(id in other)), name);
  }
  for (const definition of [school, school.alternative, school.otherBasis].filter(Boolean)) {
    for (const [id, side] of Object.entries({ ...definition.core, ...definition.related })) {
      assert(byTopic.has(id) && ['a', 'b'].includes(side), name + ' ' + id);
    }
    for (const id of definition.declined || []) assert(byCase.has(id), name + ' ' + id);
    for (const detail of definition.details || []) {
      assert(detail.text && (detail.answers?.length || Object.keys(detail.when || {}).length), name);
      for (const [id, side] of Object.entries(detail.when || {})) {
        assert(byTopic.has(id) && ['a', 'b'].includes(side), name + ' ' + id);
        if (core[id]) assert.equal(side, core[id], name + ' ' + id);
      }
      for (const id of detail.answers || []) {
        assert(byCase.has(id), name + ' ' + id);
        const item = byCase.get(id);
        const side = core[item.topic] || detail.when?.[item.topic];
        if (side) assert.equal(item.side, side, name + ' ' + id);
      }
    }
  }
}

function verifyMainQuestions() {
  assert.deepEqual(Object.keys(main.topics).sort(), [...byTopic.keys()].sort());
  unique(topics.map(topic => topic.main), 'statement');
  for (const { id, main: item } of topics) {
    assert.equal(item, byCase.get(id + '.main'));
    assert.equal(item.topic, id);
    assert.deepEqual(Object.keys(item.options).sort(), ['a', 'b', 'unsure']);
    assert.equal(Object.keys(item.options).at(-1), 'unsure');
    assert.equal(item.options.unsure, '我拿不准');
    assert.deepEqual(Object.keys(item.directions).sort(), ['a', 'b']);
    words(id, ['a', 'b'], item.directions);
    assert.notEqual(item.directions.a, item.directions.b, id);
    assert.notEqual(item.directions.a, item.options.b, id);
    assert.notEqual(item.directions.b, item.options.a, id);
    assert(item.alternatives.length >= 1 && item.alternatives.length <= 3, id);
    const choices = [...Object.values(item.options), ...item.alternatives];
    words(id, choices.keys(), choices);
    assert.equal(new Set(choices).size, choices.length, id);
    assert.equal(item.conditions.length, 2);
    unique(item.conditions, 'factor');
    for (const condition of item.conditions) words(id, ['factor', 'question'], condition);
    const questions = [item.statement, ...item.conditions.map(row => row.question)];
    assert.equal(new Set(questions).size, questions.length, id);
    for (const text of questions) assert.match(text, /^[^？\n]+？$/, id);
  }
}

export function verifyCatalog() {
  const references = [...schools, ...fieldReferences];
  verifyAreaAssignments();
  verifyMainQuestions();
  assert.equal(byCase.size, cases.length + topics.length);
  assert.equal(cases.length, topics.reduce((sum, topic) => sum + topic.cases.length, 0));
  unique(cases, 'statement');
  unique(cases, 'short');
  unique(links, 'common');
  unique(links, 'title');
  unique(references, 'name');
  assert.deepEqual([...referenceReadings.keys()].sort(), references.map(row => row.name).sort(), '阅读目录和参照目录不一致');
  const pairs = links.map(link => link.pair.join('/'));
  assert.equal(new Set(pairs).size, pairs.length, '共同情境重复使用同一组题目');
  for (const topic of topics) {
    verifyTopic(topic);
    const { id } = topic;
    assert(politicalIdeas[id] || references.some(school => school.core[id] || school.related[id]), id);
  }
  for (const link of links) verifyConflict(link);
  for (const [key, probe] of Object.entries(probes)) {
    assert(byTopic.has(probe.topic), key + ' ' + probe.topic);
    assert(probe.choices.length === 2 && probe.choices.every(choice => ['yes', 'no'].includes(choice)), key);
    words(key, ['yes', 'no', 'subject', 'scene', 'question', 'common'], probe);
    assert.doesNotMatch(probe.question, /你还支持|刚才|上次|原题/u, key + ' 过早提示了原答');
    if (probe.previous) words(key + '.previous', ['scene', 'question'], probe.previous);
    verifyCriteria(key, probe.criteria);
    if (probe.compare !== undefined) assert([0, 1].includes(probe.compare), key);
    for (const [choice, affected] of Object.entries(probe.suspendPredictions || {})) {
      assert(['yes', 'no'].includes(choice) && affected.length, key + ' ' + choice);
      for (const id of affected) assert(byTopic.has(id) && id !== probe.topic, key + ' ' + id);
    }
  }
  const singleTopics = new Set(Object.values(politicalIdeas).flat());
  for (const id of Object.keys(politicalIdeas)) assert(byTopic.has(id), id);
  for (const school of references) {
    assert(!singleTopics.has(school.name), school.name + ' 可由单一议题绕过流派条件');
    verifySchool(school);
  }
}
