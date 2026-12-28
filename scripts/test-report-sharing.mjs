import assert from 'node:assert/strict';
import openings from './fixtures/survey-openings.json' with { type: 'json' };
import current from './fixtures/survey-openings-2.1.json' with { type: 'json' };
import { primaryTopics } from '../src/lib/surveyBank.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';
import { profile } from '../src/lib/surveyReport.js';
import { describeSubjects } from '../src/lib/reportSubjects.js';
import {
  decodeReport, encodeReport, publicReport, savedSummary, siteAddress, validPublicReport,
} from '../src/lib/reportSnapshot.js';
import { legacyHash, legacyReport, recordedInitial, reportFixture, submitChoice } from './lib/survey/report-fixtures.mjs';

const subjectsOf = survey => describeSubjects(profile(survey).groups);
const reportSubjects = subjectsOf(newSurvey());
assert.deepEqual(reportSubjects.map(row => row.id), primaryTopics.map(topic => topic.id));
assert.equal(reportSubjects.length, new Set(reportSubjects.map(row => row.label)).size);
const privateText = '我的个人补充“甲”\n含有空格、表情🧭、? & # 和 <b>标签</b>。';
const note = privateText.repeat(18);
let count = 0;
let longest = 0;
function check(state) {
  const card = publicReport(state);
  const { headline, match, groups } = profile(state);
  assert.deepEqual(card, { headline, agreement: match?.agreement[0]?.text || '' });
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
  let state = newSurvey();
  while (currentPrompt(state)) {
    const partial = reduceSurvey(state, { type: 'report' });
    check(reduceSurvey(partial, { type: 'report' }));
    if (!state.initialIds.length) assert(subjectsOf(partial).every(row => row.kind === 'empty'));
    state = submitChoice(state, choice, '');
  }
  const finished = check(reduceSurvey(state, { type: 'report' }));
  if (choice === 'unsure') {
    assert.deepEqual(finished, { headline: '还没有明确的流派', agreement: '' });
    assert(subjectsOf(state).every(row => row.direction === '未定'));
  }
}
const personal = reportFixture('own', note);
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
assert.deepEqual(decodeReport(legacyHash), card);
assert.deepEqual(savedSummary(legacyReport), card);
assert.deepEqual(savedSummary(card), card);
assert.equal(savedSummary({ ...legacyReport, codes: '!' }), null);
assert.equal(savedSummary({ ...legacyReport, label: '原话' }), null);
assert.equal(encodeReport(decodeReport(legacyHash)), hash);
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
const hosted = 'https://example.org/argument-chain-lab/';
assert.equal(siteAddress(hosted + 'index.html?source=anything#report=other'), hosted);
assert.equal(siteAddress(hosted), hosted);
assert.equal(siteAddress('file:///tmp/private-home.html'), '');
assert.equal(siteAddress('data:text/plain,abc'), '');
assert.equal(siteAddress('invalid'), '');
console.log('分享报告验证通过，覆盖 ' + count + ' 份答卷，最长链接片段 ' + longest + ' 个字符。');
