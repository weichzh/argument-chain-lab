import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  admitsReference, allowsOverall, hasDirection, prefer, retainsOverall, selectField, selectOverall, selectSignal, shareSummary, supportsClaim, uniqueCover,
} from '../src/lib/referencePolicy.js';
import { reportDomains } from '../src/data/reportDomains.js';
import { topics } from '../src/lib/surveyBank.js';
import { inquiryPlaces } from '../src/lib/surveyAgenda.js';
import { evidence } from '../src/lib/surveyEvidence.js';
import { scheduleRound } from '../src/lib/surveyRecords.js';
import { expressed } from '../src/lib/surveySupport.js';
import { forEachAnswerState } from './lib/survey/answer-states.mjs';
import { verifyCoverageModel } from './lib/survey/coverage-model.mjs';
import {
  checkedDirection, classifyPattern, conditionEffect, explanationScope, inquiries, inquiryRoute, mayStartInquiry,
  permitsExplanation, retainsInquiry, routeForEvidence, startInquiry,
} from '../src/lib/surveyInquiries.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const version = readFileSync(resolve(root, 'lean-toolchain'), 'utf8').trim().split(':v')[1];
const local = resolve(root, '.tmp/lean-' + version + '-linux/bin/lean');
const lean = process.env.LEAN || (existsSync(local) ? local : 'lean');
const proofs = ['Coverage', 'References', 'Inquiries'].map(name => resolve(root, 'formal', name + '.lean'));
const source = proofs.map(path => readFileSync(path, 'utf8')).join('\n');
assert.doesNotMatch(source, /\b(sorry|admit|axiom|unsafe|native_decide|set_option)\b/);
const run = args => execFileSync(lean, args, { encoding: 'utf8', cwd: root });
assert(run(['--version']).includes('version ' + version + ','), '请安装 lean-toolchain 指定的 Lean 版本 ' + version);
const maxCases = Math.max(...topics.map(topic => topic.cases.length));
const output = proofs.flatMap(path => run(['-DwarningAsError=true', '--run', path, String(maxCases), String(topics.length)]).trim().split('\n'));
const model = new Map(output.map(row => {
  const space = row.indexOf(' ');
  return [row.slice(0, space), row.slice(space + 1)];
}));
assert.equal(output.length, model.size);
let checked = 0;

function compare(name, actual, size) {
  const expected = model.get(name);
  assert.equal(actual.length, expected?.length, name);
  const mismatch = [...actual].findIndex((value, i) => value !== expected[i]);
  assert.equal(mismatch, -1, name + ' 的第 ' + mismatch + ' 项与 Lean 不一致');
  model.delete(name);
  checked += size;
}

const bit = (n, i) => Boolean(n & (1 << i));
const range = size => Array.from({ length: size }, (_, i) => i);
const flag = value => value ? '1' : '0';

function table(name, keys, evaluate) {
  const size = 2 ** keys.length;
  const values = range(size).map(n => flag(evaluate(Object.fromEntries(keys.map((key, i) => [key, bit(n, i)])))));
  compare(name, values.join(''), size);
}

verifyCoverageModel(model, compare, maxCases);
const replies = ['yes', 'no', 'unsure', 'reject', 'skip', 'own'];
const decisions = n => n ? replies.flatMap(choice => decisions(n - 1).map(tail => [choice, ...tail])) : [[]];
const starts = range(maxCases + 1).flatMap(n => [false, true].map(yes => flag(mayStartInquiry(n, yes))));
compare('inquiryStarts', starts.join(''), starts.length);
const routeCodes = { a: 'a', b: 'b', grid: 'g', mixed: 'm' };
const routeCode = route => route === null ? '-' : routeCodes[route];
const routes = range((maxCases + 1) * 16).map(i => routeCode(routeForEvidence(
  Math.floor(i / 16), bit(i, 3), bit(i, 2), bit(i, 1), bit(i, 0),
)));
compare('inquiryRoutes', routes.join(''), routes.length);
const paths = [null, 'a', 'b', 'mixed', 'grid'];
const retained = paths.flatMap(before => paths.flatMap(after => [false, true].flatMap(was =>
  [false, true].map(now => flag(retainsInquiry(before, after, was, now))))));
compare('retainInquiry', retained.join(''), retained.length);
const reservations = range(7).flatMap(n => range(n + 1).flatMap(s => range(topics.length + 1).flatMap(m =>
  [4, 5, 6].map(limit => {
    const { add, remove } = inquiryPlaces(n, s, m, limit);
    return String(add) + String(remove);
  }))));
compare('inquiryPlaces', reservations.join(''), reservations.length);
const schedules = range(7).flatMap(n => range(Math.max(1, n)).flatMap(index => range(n + 1).map(key => {
  const run = n ? { keys: range(n).map(String), index } : null;
  const scheduled = scheduleRound(run, String(key));
  assert.equal(new Set(scheduled.keys).size, scheduled.keys.length);
  return scheduled.keys.slice(scheduled.index).join('') + '.';
})));
compare('reschedule', schedules.join(''), schedules.length);
const effects = { changed: 'c', same: 's', rejected: 'r', uncertain: 'u', none: '-' };
const changes = decisions(2).map(rows => effects[conditionEffect(...rows)]);
compare('condition', changes.join(''), changes.length);
const directions = ['a', 'b', null].flatMap(side => [false, true].flatMap(withdrawn =>
  Object.keys(effects).map(effect => checkedDirection(side, withdrawn, effect) || '-')));
compare('checkedDirection', directions.join(''), directions.length);
const patterns = { context: 'x', condition: 'y', complex: 'z', pending: '-' };
const outcomes = decisions(4).map(rows => patterns[classifyPattern(...rows)]);
compare('pattern', outcomes.join(''), outcomes.length);
const permits = [2, 3, 4].flatMap(decisions).map(rows => flag(permitsExplanation(rows)));
compare('permits', permits.join(''), permits.length);
const scopes = { general: 'g', local: 'l', none: '-' };
const consent = [false, true].flatMap(candidate =>
  ['applies', 'limited', 'other'].map(choice => scopes[explanationScope(candidate, choice)]));
compare('scope', consent.join(''), consent.length);
const base = maxCases + 1;
const direct = model.get('answers');
assert.equal(direct?.length, base ** 4);
assert.match(direct, /^[ab-]+$/);
model.delete('answers');
const places = { a: { yes: 1, no: base, unsure: 0 }, b: { yes: base ** 2, no: base ** 3, unsure: 0 } };
let states = 0;
for (const topic of topics) {
  const grid = Number(Boolean(inquiries.get(topic.id).grid));
  forEachAnswerState(topic, survey => {
    let index = 0;
    for (const item of topic.cases) {
      const answer = survey.answers[item.id];
      if (answer && !item.detail) index += places[item.side][answer.choice];
    }
    const expected = direct[index];
    const group = evidence(survey, topic, false);
    assert.equal(group.substantive.length, group.rows.length - group.rows.filter(row => row.item.detail).length);
    assert.equal(group.pressureRows, group.substantive.length ? group.substantive : group.rows);
    assert.equal(group.side ?? '-', expected);
    assert.equal(expressed(group, 'a'), expected === 'a');
    assert.equal(expressed(group, 'b'), expected === 'b');
    const offset = group.clear.length * 2 + Number(group.clear.some(row => row.choice === 'yes'));
    const round = startInquiry(survey, topic);
    assert.equal(flag(round), starts[offset]);
    const a = Number(group.clear.some(row => row.side === 'a'));
    const b = Number(group.clear.some(row => row.side === 'b'));
    const route = round && inquiryRoute(round, survey);
    assert.equal(routeCode(route), routes[offset * 8 + a * 4 + b * 2 + grid]);
    states++;
  });
}
assert.equal(states, topics.reduce((sum, topic) => sum + 4 ** topic.cases.length, 0));
console.log('原答与核心主张验证通过。' + topics.length + ' 个议题的 ' + states + ' 种单议题状态均与 Lean 一致。');
const counts = range(3 * base ** 2).map(i => flag(hasDirection({
  endorsements: Math.floor(i / base ** 2), agreeing: Math.floor(i / base) % base, opposing: i % base,
})));
compare('direction', counts.join(''), counts.length);
table('claim', ['sameDirection', 'endorsed', 'corroborated', 'withdrawn'], supportsClaim);
table('admission', ['supported', 'distinguished', 'excluded', 'rejected'], admitsReference);
assert(topics.length <= 84 && reportDomains.length <= 6, '请同步扩充 Lean 与网页的议题数和领域数对照范围');
const overall = range(85 * 7 * 32).map(i => flag(allowsOverall({
  tradition: bit(i, 0), topics: Math.floor(i / 224), domains: Math.floor(i / 32) % 7,
  settled: bit(i, 1), counterexample: bit(i, 2), sparse: bit(i, 3), challenged: bit(i, 4),
})));
compare('overall', overall.join(''), overall.length);
table('retention', ['settled', 'withheld', 'limited'], retainsOverall);

const candidates = (n, count, width, stride) => range(count).map(id => ({
  id, core: range(width).filter(k => bit(n, stride * id + k)),
}));
for (const count of range(5)) {
  const cases = range(8 ** count).map(i => uniqueCover(candidates(i, count, 3, 3))?.id ?? '-');
  compare('cover' + count, cases.join(''), cases.length);
}
const preference = range(8 ** 4).map(i => {
  const options = candidates(i, 4, 0, 0);
  const selected = prefer(options, range(3).map(n => x => bit(i, 3 * x.id + n)));
  return options.map(option => flag(selected.includes(option))).join('');
});
compare('preference', preference.join(''), preference.length);
const field = range(32 ** 3).map(i => {
  const options = candidates(i, 3, 2, 5).map(x => ({
    ...x, supports: range(2).filter(k => bit(i, 5 * x.id + 2 + k)),
  }));
  return selectField(options, [x => bit(i, 5 * x.id + 4)])?.id ?? '-';
});
compare('field', field.join(''), field.length);
const signals = range(16 ** 3).map(i => {
  const flag = n => x => bit(i, 4 * x.id + n);
  return selectSignal(candidates(i, 3, 0, 0), flag(0), flag(1), flag(2), flag(3))?.id ?? '-';
});
compare('signal', signals.join(''), signals.length);
const selection = range(16 ** 3).map(i => selectOverall(candidates(i, 3, 2, 4),
  x => bit(i, 4 * x.id + 2), x => bit(i, 4 * x.id + 3)));
compare('reference', selection.map(row => row.reference?.id ?? '-').join(''), selection.length);
compare('selection', selection.map(row => row.overall?.id ?? '-').join(''), selection.length);
for (const i of range(8)) {
  const card = shareSummary({
    selected: bit(i, 0),
    overall: bit(i, 1) && { name: '总参照', agreement: '跨领域依据' },
    field: bit(i, 2) && { title: '领域', name: '局部参照', agreement: '领域依据' },
  });
  assert.deepEqual(Object.keys(card).sort(), ['agreement', 'headline']);
  compare('share' + i, card.headline + '|' + card.agreement, 1);
}
assert.equal(model.size, 0, [...model.keys()].join('、'));
console.log('Lean ' + version + ' 已验证 ' + source.match(/^theorem /gm).length + ' 条定理，网页判定函数与 ' + checked + ' 组模型输出一致。');
