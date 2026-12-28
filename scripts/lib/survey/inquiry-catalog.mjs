import assert from 'node:assert/strict';
import { domainOf, reportDomains } from '../../../src/data/reportDomains.js';
import { byTopic, cases, topics } from '../../../src/lib/surveyBank.js';
import { inquiries, inquirySections } from '../../../src/lib/surveyInquiries.js';

const sides = ['a', 'b'];
const answers = ['yes', 'no'];
const scenario = ['scene', 'question'];
const gridScenarios = ['first', 'second', 'cross', 'control'];
const gridBranches = ['both', 'neither'];
const gridPatterns = ['context', 'condition'];
const wording = text => text.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
const originals = cases.flatMap(item => [item.statement, item.previousStatement].filter(Boolean)
  .map(text => ({ id: item.id, text: wording(text) })));

function shape(data, required, label) {
  assert(data && typeof data === 'object' && !Array.isArray(data), label);
  assert.deepEqual(Object.keys(data).sort(), required.toSorted(), label + ' 字段不完整或有多余字段');
}

function prose(text, label, min, max) {
  assert(typeof text === 'string' && text === text.trim() && !/[\r\n\t]/.test(text), label);
  assert(text.length >= min && text.length <= max, label + ' 长度不合适 ' + text);
}

function distinct(seen, value, label) {
  const key = wording(value);
  assert(!seen.has(key), label + ' 与 ' + seen.get(key) + ' 重复 ' + value);
  seen.set(key, label);
}

function scenarioCheck(row, seen, label) {
  prose(row.scene, label, 16, 100);
  assert.match(row.scene, /^[^？?]+。$/u, label);
  prose(row.question, label, 8, 36);
  assert.match(row.question, /^你支持[^？?。]+吗？$/u, label);
  assert.doesNotMatch(row.scene + row.question, /原题|上次|之前的回答|刚才|是否双标|改变立场|你还支持|你仍然支持/u, label);
  const text = wording(row.scene + row.question.slice(3, -2));
  const copy = originals.find(original => text.includes(original.text));
  assert(!copy, label + ' 重复原题 ' + copy?.id);
  distinct(seen, row.scene, label);
}

function reasons(row, seen, label) {
  for (const key of answers) {
    const text = row[key];
    prose(text, label, 12, 56);
    assert.doesNotMatch(text, /[。？?！!]$|你是|说明你|可见你|双标|自相矛盾/u, label);
    distinct(seen, text, label + '.' + key);
  }
}

function verifyGrid(grid, scenes, rules, id) {
  shape(grid, [...gridScenarios, ...gridBranches, ...gridPatterns], id);
  for (const key of gridScenarios) {
    shape(grid[key], scenario, id + '.' + key);
    scenarioCheck(grid[key], scenes, id + '.' + key);
  }
  for (const key of [...gridBranches, ...gridPatterns]) {
    const branch = gridBranches.includes(key);
    const label = id + '.' + key;
    shape(grid[key], branch ? [...scenario, ...answers] : answers, label);
    if (branch) scenarioCheck(grid[key], scenes, label);
    reasons(grid[key], rules, label);
  }
}

export function verifyInquiryCatalog(bank) {
  const scenes = new Map();
  const rules = new Map();
  let grids = 0;
  let assumptions = 0;
  assert.deepEqual([...bank.keys()].sort(), topics.map(topic => topic.id).sort(), '追问议题缺失或多余');
  for (const [id, entry] of bank) {
    const required = ['directions', ...sides, entry.grid ? 'grid' : 'mixed'];
    if (entry.assumption) required.push('assumption');
    shape(entry, required, id);
    shape(entry.directions, sides, id + '.directions');
    assert.notEqual(entry.directions.a, entry.directions.b, id + ' 倾向重复');
    for (const side of sides) {
      const label = id + '.' + side;
      prose(entry.directions[side], label, 4, 12);
      const branch = entry[side];
      shape(branch, [...scenario, ...answers], label);
      scenarioCheck(branch, scenes, label);
      for (const choice of answers) {
        const next = branch[choice];
        const key = label + '.' + choice;
        shape(next, [...scenario, ...answers], key);
        scenarioCheck(next, scenes, key);
        reasons(next, rules, key);
      }
    }
    if (entry.grid) {
      verifyGrid(entry.grid, scenes, rules, id + '.grid');
      grids++;
    } else {
      shape(entry.mixed, answers, id + '.mixed');
      for (const choice of answers) {
        const label = id + '.mixed.' + choice;
        shape(entry.mixed[choice], answers, label);
        reasons(entry.mixed[choice], rules, label);
      }
    }
    if (entry.assumption) {
      const value = entry.assumption;
      shape(value, ['ref', 'question', 'assumeA', 'assumeB'], id + '.assumption');
      assert.equal(value.ref, byTopic.get(id).cases[0].id, id + ' 核对假设应引用本议题的原题');
      assert.match(value.question, /^你当时认为[^？]+？$/u);
      for (const text of [value.assumeA, value.assumeB]) prose(text, id, 6, 45);
      assert.notEqual(value.assumeA, value.assumeB, id + ' 两个假设相同');
      assumptions++;
    }
  }
  return { scenes: scenes.size, reasons: rules.size, grids, assumptions };
}

export function verifyInquirySections() {
  for (const [section, entries] of Object.entries(inquirySections)) {
    const domain = ['distribution', 'markets'].includes(section) ? 'economy' : section;
    for (const id of Object.keys(entries)) assert.equal(domainOf.get(id), domain, id + ' 所属领域有误');
  }
  for (const domain of reportDomains) {
    for (const section of domain.sections) {
      const local = Object.keys(section.topics).map(id => inquiries.get(id));
      assert(local.some(entry => entry.grid), section.title + ' 缺少跨情境对照');
      assert(local.some(entry => entry.assumption), section.title + ' 缺少事实假设核对');
    }
  }
  return verifyInquiryCatalog(inquiries);
}
