import assert from 'node:assert/strict';
import openings from './fixtures/survey-openings.json' with { type: 'json' };
import current from './fixtures/survey-openings-2.1.json' with { type: 'json' };
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import { availableCase, cases, topics } from '../src/lib/surveyBank.js';
import { schools } from '../src/data/surveySchools.js';
import { fieldReferences } from '../src/data/fieldReferences.js';
import { matchSchools } from '../src/lib/surveyMatch.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey, roundRows } from '../src/lib/surveyState.js';
import { profile, reportGroups, surveyText } from '../src/lib/surveyReport.js';
import { reportDocuments, searchReport } from '../src/lib/reportSearch.js';
import { endorsement } from '../src/lib/surveyFindings.js';
import { describeSubjects } from '../src/lib/reportSubjects.js';
import {
  decodeReport, encodeReport, headlineParts, publicReport, savedSummary, fieldSummary, siteAddress, validPublicReport,
} from '../src/lib/reportSnapshot.js';
import { legacyHash, legacyReport, mixedEconomyReport, recordedInitial, reportFixture, submitChoice } from './lib/survey/report-fixtures.mjs';

const subjectsOf = survey => describeSubjects(profile(survey).groups);
const reportSubjects = subjectsOf(newSurvey('proposition'));
const sides = id => reportSubjects.find(row => row.id === id).tones;
assert.deepEqual(sides('market'), ['left', 'right']);
assert.deepEqual(sides('assembly'), ['liberty', 'authority']);
assert.deepEqual(sides('property'), ['authority', 'liberty']);
assert.deepEqual(sides('parental'), ['authority', 'liberty']);
assert.deepEqual(sides('records'), ['liberty', 'authority']);
assert.deepEqual(sides('transparency'), ['liberty', 'authority']);
assert.deepEqual(sides('carbon'), ['right', 'left']);
for (const id of ['executive', 'world', 'ecosystem']) assert.deepEqual(sides(id), ['authority', 'liberty']);
for (const item of reportSubjects) {
  assert.match(item.tones.join('/'), /^(left\/right|right\/left|liberty\/authority|authority\/liberty)$/, item.id);
  assert.equal(item.tone, 'empty', item.id);
}
assert.deepEqual(reportSubjects.map(row => row.id).sort(), topics.map(topic => topic.id).sort());
assert.equal(reportSubjects.length, new Set(reportSubjects.map(row => row.label)).size);
const privateText = '我的个人补充“甲”\n含有空格、表情🧭、? & # 和 <b>标签</b>。';
const note = privateText.repeat(18);
let count = 0;
let longest = 0;
function check(state) {
  const card = publicReport(state);
  const { overall, fields: domains, groups, coverage, match } = profile(state);
  const reordered = matchSchools(state, groups, schools.toReversed(), fieldReferences.toReversed());
  assert.deepEqual(reordered, { overall, fields: domains, coverage, match }, '参照目录倒序后结论发生变化');
  const visible = domains.find(field => field.match) || domains.find(field => field.signals.length);
  const neutral = { headline: '还没有明确的流派', agreement: '' };
  for (const field of domains) {
    const { id } = field;
    const excerpt = fieldSummary(field, groups);
    const signal = field.signals[0];
    const name = field.match?.name || signal?.direction;
    if (name) {
      assert.deepEqual(headlineParts(excerpt.headline), { title: field.title, name });
      const expected = field.match?.agreement[0].text ||
        '支持「' + endorsement(groups.find(group => group.topic.id === signal.id)).item.short + '」';
      assert.equal(excerpt.agreement, expected);
    } else {
      assert.deepEqual(excerpt, neutral);
    }
    assert(!JSON.stringify(excerpt).includes('我的个人补充'), id);
    assert.deepEqual(decodeReport(encodeReport(excerpt)), excerpt, id);
  }
  if (overall) assert.deepEqual(card, { headline: overall.name, agreement: overall.agreement[0].text });
  else assert.deepEqual(card, visible ? fieldSummary(visible, groups) : neutral);
  assert(!JSON.stringify(card).includes('我的个人补充'));
  const hash = encodeReport(card);
  assert.deepEqual(decodeReport(hash), card);
  assert.match(hash, /^#report=2\.[\w-]+$/);
  const fields = JSON.parse(Buffer.from(hash.split('.')[1], 'base64url').toString());
  assert.deepEqual(fields, [card.headline, card.agreement]);
  assert(describeSubjects(groups).every(({ title, label, direction, kind }) => title && label && direction && kind));
  longest = Math.max(longest, hash.length);
  count++;
  return card;
}

for (const [version, data] of [['2.0.1', openings], ['2.1.0', current]]) {
  for (const sequence of Object.values(data)) {
    const state = reduceSurvey(recordedInitial(sequence, version), { type: 'report' });
    check(state);
  }
}
for (const choice of ['yes', 'no', 'unsure']) {
  let state = newSurvey('proposition');
  while (currentPrompt(state)) {
    const partial = reduceSurvey(state, { type: 'report' });
    check(reduceSurvey(partial, { type: 'report' }));
    if (!state.initialIds.length) assert(subjectsOf(partial).every(row => row.kind === 'empty'));
    state = submitChoice(state, choice, '');
  }
  const finished = check(reduceSurvey(state, { type: 'report' }));
  if (choice === 'unsure') {
    assert.deepEqual(finished, { headline: '还没有明确的流派', agreement: '' });
    assert(subjectsOf(state).every(row => row.direction === (row.kind === 'empty' ? '未答' : '未定')));
  }
}
const personal = reportFixture('own', note);
const answers = reportFixture('no', note);
const mixed = profile(answers);
assert.equal(mixed.overall, null);
assert.equal(mixed.fields.find(row => row.id === 'government').match.name, '开明专制');
assert.equal(mixed.fields.find(row => row.id === 'international').match.name, '世界主义');
assert.equal(mixed.fields.find(row => row.id === 'economy').summary, '市场竞争 · 集体议价 · 保留所得');
assert.equal(mixed.fields.find(row => row.id === 'government').summary, '精英治理 · 法院终决 · 开明专制');
assert.match(surveyText(answers), /^立场\n\n暂未找到跨领域参照\n/);
assert.match(surveyText(answers), /政治制度 · 精英治理 · 法院终决 · 开明专制/);
assert.match(surveyText(answers), /条件\n政府若禁止公开批评/);
assert.doesNotMatch(surveyText(answers), /分领域立场|四象限|暂未发现明确分歧/);
const change = (state, id, choice) => submitChoice(reduceSurvey(state, { type: 'edit', id }), choice, '');
const economic = mixedEconomyReport(note);
const initialIndex = reportDocuments(economic.initial, { groups: reportGroups(economic.initial, true) }, true);
assert.deepEqual(searchReport(initialIndex, privateText), []);
assert.deepEqual(searchReport(initialIndex, '混合经济'), []);
const answerFound = (index, text, id) => searchReport(index, text).some(hit => hit.page.answers?.includes(id));
for (const item of cases) {
  const original = item.previousStatement || item.statement;
  assert.equal(answerFound(initialIndex, original, item.id), !!economic.initial.answers[item.id], item.id);
  if (item.previousStatement) assert.equal(answerFound(initialIndex, item.statement, item.id), false, item.id);
}
const resultIndex = reportDocuments(economic.result, profile(economic.result), false);
for (const round of Object.values(economic.result.rounds)) {
  for (const row of roundRows(economic.result, round)) {
    assert(answerFound(resultIndex, row.scene + row.question, row.id), row.id);
  }
}
let complete = reduceSurvey(economic.result, { type: 'verify', mode: 'all' });
while (complete.phase === 'verify') complete = submitChoice(complete, 'unsure', '');
assert.equal(complete.phase, 'result');
const fullIndex = reportDocuments(complete, profile(complete), false);
for (const item of cases) {
  const original = item.previousStatement || item.statement;
  assert.equal(answerFound(fullIndex, original, item.id), availableCase(item, complete.version), item.id);
  if (item.previousStatement) assert.equal(answerFound(fullIndex, item.statement, item.id), false, item.id);
}
for (const state of [economic.initial, economic.result]) {
  check(state);
  const { fields, overall } = profile(state);
  assert.equal(overall, null);
  assert.equal(fields.find(field => field.id === 'economy').match.name, '混合经济');
  assert.equal(fields.find(field => field.id === 'society').match.name, '福利国家');
  assert.equal(fieldSummary(fields.find(row => row.id === 'economy'), profile(state).groups).headline, '经济制度 · 混合经济');
}
const partial = change(answers, 'market.2', 'unsure');
const reversed = change(change(partial, 'market.1', 'yes'), 'market.2', 'no');
const market = state => subjectsOf(state).find(row => row.id === 'market').tone;
assert.deepEqual([answers, partial, reversed].map(market), ['right', 'open', 'left']);
assert.equal(market(restoreSurvey(JSON.parse(JSON.stringify(reversed)))), 'left');
const hearing = reduceSurvey(recordedInitial(current.hearingResident, '2.1.0'), { type: 'report' });
const splitRecords = change(hearing, 'records.1', 'yes');
const removal = change(splitRecords, 'records.2', 'no');
const recordReading = state => {
  const record = subjectsOf(state).find(item => item.id === 'records');
  return [record.direction, record.tone];
};
assert.deepEqual([hearing, splitRecords, removal].map(recordReading), [
  ['知情权', 'authority'], ['分情形', 'open'], ['删除权', 'liberty'],
]);
const broadSurvey = reduceSurvey(recordedInitial(current.workersCouncil, '2.1.0'), { type: 'report' });
const broad = profile(broadSurvey);
assert.match(surveyText(broadSurvey), /^立场\n\n跨领域参照 · 社会民主主义\n/);
assert.doesNotMatch(surveyText(broadSurvey), /暂未找到跨领域参照/);
assert.equal(broad.overall.name, '社会民主主义');
assert.deepEqual(broad.coverage, ['政治制度', '经济制度', '社会生活']);
assert.equal(profile(recordedInitial(current.libertyAndAid, '2.1.0')).overall, null);
assert.equal(profile(personal).reflection.label, '原话');
const withheld = check(personal);
assert.deepEqual(withheld, check(reportFixture('own', '另一段完全不同的个人原话')));
const edited = reduceSurvey(personal, { type: 'editRound', key: 'power', index: 0 });
const changed = submitChoice(edited, 'no', '');
const after = reduceSurvey(changed, { type: 'report' });
assert.deepEqual(restoreSurvey(after), after);
assert(JSON.stringify(after.history).includes('我的个人补充'));
assert.deepEqual(check(after), check(reportFixture('no', '')));
const comparison = recordedInitial(openings.self, '2.0.1');
let dilemma = reduceSurvey(comparison, { type: 'pressure', topic: 'power' });
for (const choice of ['b', 'plural']) dilemma = submitChoice(dilemma, choice, '');
for (const [choice, direction] of [['incomparable', '无法比较'], ['equal', '同等重要']]) {
  const result = submitChoice(dilemma, choice, privateText);
  check(result);
  assert.equal(subjectsOf(result).find(row => row.id === 'power').direction, direction);
}
const card = check(reportFixture('no', note));
const hash = encodeReport(card);
const original = { headline: legacyReport.headline, agreement: legacyReport.agreement };
assert.equal(card.headline, '政治制度 · 开明专制');
assert.equal(card.agreement, legacyReport.agreement);
assert.deepEqual(decodeReport(legacyHash), original);
assert.deepEqual(savedSummary(legacyReport), original);
assert.deepEqual(savedSummary(card), card);
assert.equal(savedSummary({ ...legacyReport, codes: '!' }), null);
assert.equal(savedSummary({ ...legacyReport, label: '原话' }), null);
assert.equal(encodeReport(decodeReport(legacyHash)), encodeReport(original));
assert(hash.length < legacyHash.length);
for (const invalid of [
  '', '#report=', '#report=1.', '#report=2.', hash.replace('=2.', '=3.'), hash.slice(0, -1),
  hash.replace('=2.', '=1.'), legacyHash.replace('=1.', '=2.'), legacyHash.slice(0, -1),
  hash + '=', hash + '%', '#report=2.' + 'A'.repeat(5000), '#report=2.' + btoa('[]'),
  '#report=2.' + btoa('{}'), '#report=2._w', null, 23,
]) assert.equal(decodeReport(invalid), null);
for (const invalid of [
  legacyReport, { ...card, answers: personal.answers }, { ...card, codes: legacyReport.codes },
  { ...card, headline: ' '.repeat(2) }, { ...card, headline: '名'.repeat(25) },
  { ...card, agreement: '认同\u202e隐藏内容' }, { ...card, agreement: '文'.repeat(121) },
  { ...card, agreement: 55 }, { ...card, agreement: '私人\n内容' }, { ...card, agreement: '\uFFFC' },
  { ...card, scope: '' }, { ...card, label: '' }, { ...card, idea: '' }, { ...card, limit: '' },
]) {
  assert.equal(validPublicReport(invalid), false);
  assert.throws(() => encodeReport(invalid));
}
const role = { name: '社会自由主义', positions: { power: 'a', speech: 'a', income: 'a', market: 'b' } };
const overview = publicReport(replayAdaptive(role, { note: privateText }));
assert.deepEqual(overview, publicReport(replayAdaptive(role)));
assert.equal(overview.headline, '初步参照 · 社会自由主义');
assert.deepEqual(overview.fields[2], [{ text: '市场竞争', tone: 'right' }, { text: '税收再分配', tone: 'left' }]);
assert.deepEqual(overview.chart[4], [0, 1, 0, 0, 8]);
assert.deepEqual(decodeReport(encodeReport(overview)), overview);
assert.deepEqual(savedSummary(overview), overview);
for (const row of [
  [], [{ text: '', tone: 'left' }], [{ text: '文字', tone: 'other' }],
  [{ text: '私\u202e人', tone: 'right' }], [{ ...overview.fields[0][0], note: privateText }],
  Array(3).fill(overview.fields[0][0]),
]) {
  const invalid = { ...overview, fields: [row, ...overview.fields.slice(1)] };
  assert.throws(() => encodeReport(invalid));
  assert.equal(decodeReport('#report=3.' + Buffer.from(JSON.stringify(Object.values(invalid))).toString('base64url')), null);
}
for (const chart of [
  [], null, overview.chart.slice(1),
  ...[[0, 0], [0, 0, -1, 0, 0], [7, 1, 0, 0, 0], [0, 0, 0, 0, 0.1], [1, 0, 0, 0, privateText]]
    .map(counts => [counts, ...overview.chart.slice(1)]),
]) {
  assert.equal(savedSummary({ ...overview, chart }), null);
  assert.throws(() => encodeReport({ ...overview, chart }));
}
const hosted = 'https://example.org/argument-chain-lab/';
assert.equal(siteAddress(hosted + 'index.html?source=anything#report=other'), hosted);
assert.equal(siteAddress(hosted), hosted);
assert.equal(siteAddress('file:///tmp/private-home.html'), '');
assert.equal(siteAddress('data:text/plain,abc'), '');
assert.equal(siteAddress('invalid'), '');
console.log('分享报告验证通过，覆盖 ' + count + ' 份答卷，旧版最长链接片段 ' + longest + ' 个字符。');
