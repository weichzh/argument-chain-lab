import assert from 'node:assert/strict';
import { byCase, byTopic, cases, topics } from '../../../src/lib/surveyBank.js';
import { evidence, predict, progress } from '../../../src/lib/surveyEvidence.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';
import { profile, reportGroups, surveyExcerpt, surveyText } from '../../../src/lib/surveyReport.js';
import { reportDocuments, searchReport } from '../../../src/lib/reportSearch.js';
import { publicReport, fieldSummary } from '../../../src/lib/reportSnapshot.js';
import { openingPlan } from '../../../src/lib/surveySchedule.js';
import { submitChoice } from './report-fixtures.mjs';

const record = choice => ({ choice, note: '' });
const reload = state => restoreSurvey(JSON.parse(JSON.stringify(state)));
const submit = (state, choice) => submitChoice(state, choice, '');
const begin = (state, topic) => reduceSurvey(state, { type: 'pressure', topic });
const find = (state, query) => searchReport(reportDocuments(state, profile(state), false), query);

function response(choices) {
  const answers = Object.fromEntries(Object.entries(choices).map(([id, choice]) => [id, record(choice)]));
  const state = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', answers });
  assert.deepEqual(state.answers, answers);
  return state;
}

function checkEarlyReport() {
  const first = submit(newSurvey('proposition'), 'unsure');
  const partial = reduceSurvey(first, { type: 'report' });
  assert.equal(reportGroups(partial, true).filter(group => group.rows.length).length, 1);
  let state = reduceSurvey(partial, { type: 'verify', mode: 'all' });
  const all = new Set();
  while (state.phase === 'verify') {
    const item = byCase.get(currentPrompt(state).id);
    assert(!all.has(item.id));
    all.add(item.id);
    state = submit(state, byTopic.get(item.topic).openingCases.slice(0, 2).includes(item) ? 'unsure' : 'yes');
  }
  assert.equal(all.size, cases.length - 1);
  const initial = reload(reduceSurvey(state, { type: 'initial' }));
  assert.deepEqual(initial.initialIds, first.initialIds);
  assert.equal(openingPlan(initial).next, undefined);
  const groups = reportGroups(initial, true);
  assert.equal(groups.length, topics.length);
  for (const group of groups) {
    assert.deepEqual(group.rows.map(row => row.item.id), group.topic.openingCases.slice(0, 2).map(item => item.id));
    assert.equal(group.side, null);
  }
  assert.equal(progress(state).inferred.length, 0);
  assert.equal(state.attempts.length, 0);
}

function checkIndependentDetails() {
  const inheritance = byTopic.get('inheritance');
  const direct = { 'inheritance.1': 'yes', 'inheritance.2': 'no', 'inheritance.3': 'yes' };
  for (const choice of ['yes', 'no', 'unsure']) {
    const state = response({ ...direct, 'inheritance.4': choice, 'inheritance.6': choice });
    const group = evidence(state, inheritance, false);
    assert.equal(group.side, 'a');
    assert.equal(group.status, 'aligned');
    assert.equal(group.comparison, undefined);
    assert.equal(group.rows.length, 5);
    assert.equal(group.clear.length, 3);
    assert.equal(currentPrompt(begin(state, 'inheritance')).kind, 'reason');
    assert.deepEqual(find(state, '免税额按人')[0].page.answers, ['inheritance.4']);
  }
  const details = response({ 'inheritance.4': 'yes', 'inheritance.6': 'yes' });
  assert.equal(evidence(details, inheritance, false).side, null);
  assert.equal(profile(details).fields.find(field => field.id === 'economy').match, null);
  const core = { speech: 'a', income: 'a', market: 'b' };
  const balanced = Object.fromEntries(Object.entries(core).flatMap(([id, side]) =>
    byTopic.get(id).cases.slice(0, 2).map(item => [item.id, item.side === side ? 'yes' : 'no'])));
  for (const id of ['trade', 'peace', 'automation']) {
    balanced[id + '.1'] = 'unsure';
    balanced[id + '.2'] = 'unsure';
  }
  const sparse = { ...balanced, 'peace.3': 'unsure' };
  assert.equal(profile(response(balanced)).overall.name, '社会自由主义');
  assert.equal(profile(response(sparse)).overall, null);
  for (const choice of ['yes', 'no', 'unsure']) {
    for (const item of cases.filter(item => item.detail)) {
      assert.equal(profile(response({ ...balanced, [item.id]: choice })).overall.name, '社会自由主义');
      assert.equal(profile(response({ ...sparse, [item.id]: choice })).overall, null);
    }
    const partial = response({ 'income.4': 'unsure', 'income.5': choice });
    const review = begin(partial, 'income');
    assert.deepEqual(review.rounds.income.refs, ['income.5']);
    assert.equal(currentPrompt(review).kind, choice === 'unsure' ? 'unclear' : 'scope');
    assert.deepEqual(reload(review), review);
  }
  const base = response(direct);
  for (const id of ['inheritance.4', 'inheritance.6']) assert.equal(predict(base, byCase.get(id)), null);
  const lock = {
    id: 'inheritance.4', expected: 'no', rule: 'proposition-v2',
    basis: ['inheritance.1', 'inheritance.3'].map(id => ({ id, choice: 'yes' })),
  };
  const check = { ids: [lock.id], index: 0, mode: 'blind', lock };
  const pending = { ...base, phase: 'verify', check };
  assert.equal(reload(pending).check, null);
  const legacy = { ...pending, version: '2.1.0' };
  assert.deepEqual(reload(legacy), legacy);
  const recorded = submit(legacy, 'yes');
  assert.deepEqual(reload(recorded), recorded);
  assert.deepEqual(reload({ ...recorded, version: base.version }).attempts, []);
  const original = response({ 'universal.1': 'yes', 'universal.2': 'no', 'universal.5': 'yes', 'universal.6': 'no' });
  const target = byCase.get('universal.4');
  const current = predict(original, target);
  assert.deepEqual(current.basis.map(row => row.id), ['universal.5', 'universal.6']);
  const wider = { ...current, basis: Object.entries(original.answers).map(([id, row]) => ({ id, choice: row.choice })) };
  const before = { ...original, phase: 'verify', check: { ...check, ids: [target.id], lock: wider } };
  assert.equal(reload(before).check, null);
  const older = { ...before, version: '2.1.0' };
  assert.deepEqual(reload(older), older);
}

function checkComparisons() {
  const pairs = [
    ['borders', 2, 4, 'yes', 'yes', /缺工|招不|本地/],
    ['citizenship', 1, 5, 'no', 'yes', /出生|祖辈/],
    ['peace', 1, 2, 'yes', 'yes', /袭击|交火|攻击/],
    ['speech', 1, 4, 'yes', 'yes', /刊播/],
    ['patents', 1, 3, 'no', 'yes', /公共资助/],
    ['prices', 1, 3, 'no', 'no', /突发需求/],
    ['universal', 2, 4, 'no', 'yes', /同学区别对待/],
    ['universal', 4, 7, 'yes', 'yes', /公共设施/],
    ['automation', 1, 7, 'yes', 'yes', /仲裁/],
    ['access', 2, 3, 'yes', 'yes', /分批配建/],
    ['autonomy', 2, 6, 'no', 'yes', /商家不履约/],
    ['affirmative', 1, 8, 'yes', 'yes', /培养新人/],
  ];
  for (const [id, left, right, a, b, criterion] of pairs) {
    const refs = [id + '.' + left, id + '.' + right];
    const state = response({ [refs[0]]: a, [refs[1]]: b });
    const group = evidence(state, byTopic.get(id), false);
    assert.equal(group.status, 'conditional', id);
    assert.deepEqual(group.comparison, { start: 'parallel', refs });
    const review = begin(state, id);
    const prompt = currentPrompt(review);
    assert.equal(prompt.kind, 'parallel', id);
    assert.deepEqual(Object.keys(prompt.options).slice(0, 7),
      ['independent', 'relevant', 'explore', 'exception', 'incomparable', 'revise', 'reject']);
    const kept = submit(review, 'independent');
    assert.equal(kept.phase, 'result');
    assert.deepEqual(reload(kept), kept);
    const open = submit(review, 'relevant');
    const question = currentPrompt(open);
    assert.equal(question.kind, 'boundary');
    const options = Object.values(question.options).join(' ');
    assert.match(options, criterion, id + ' ' + options);
    if (id === 'universal') assert(!options.includes(left === 2 ? '公共设施' : '餐费'));
    const withAnswer = submit(open, 'first');
    const note = '具体条件取决于' + refs.join('和');
    const edit = reduceSurvey(withAnswer, { type: 'editRound', key: id, index: 0 });
    const written = submitChoice(edit, 'relevant', note);
    assert.equal(written.phase, 'result');
    assert.equal(written.rounds[id].trail.length, 1);
    assert.deepEqual(written.history.at(-1).round.trail, withAnswer.rounds[id].trail);
    assert.equal(surveyExcerpt(written, id).answers.at(-1).note, note);
    assert(find(written, note).some(hit => hit.page.topic === id));
    assert(!JSON.stringify(publicReport(written)).includes(note));
    assert.deepEqual(reload(written), written);
    const reopen = submit(reduceSurvey(written, { type: 'editRound', key: id, index: 0 }), 'relevant');
    assert.deepEqual(currentPrompt(reopen), question);
    assert.deepEqual(reload(reopen), reopen);
  }
  return pairs.length;
}

function checkFields() {
  const positions = { market: 'b', planning: 'b', labour: 'a', wage: 'a', tax: 'a', inheritance: 'a' };
  const answers = Object.fromEntries(Object.entries(positions).flatMap(([key, side]) =>
    byTopic.get(key).cases.slice(0, 2).map(item => [item.id, item.side === side ? 'yes' : 'no'])));
  const state = response({ ...answers, 'inheritance.4': 'yes', 'inheritance.6': 'yes' });
  const economy = survey => profile(survey).fields.find(field => field.id === 'economy');
  const field = economy(state);
  assert.equal(field.match.name, '混合经济');
  assert.deepEqual(field.signals.map(row => row.direction), ['让企业竞标经营权', '集体协商待遇', '实行累进税率']);
  assert.match(field.match.agreement[0].text, /市场竞争.*集体议价.*最低工资.*累进税率/);
  assert.equal(profile(state).overall, null);
  assert(field.references.some(ref => ref.name === '累进税制'));
  const proof = find(state, '累进税制').find(hit => hit.page.kind === 'finding').page.row;
  assert(proof.evidence.some(row => row.id === 'inheritance.1'));
  assert(surveyText(state).includes('累进税制'));
  const fieldCard = (result, id) => {
    const { fields, groups } = profile(result);
    return fieldSummary(fields.find(field => field.id === id), groups);
  };
  const card = fieldCard(state, 'economy');
  assert.equal(card.headline, '经济制度 · 混合经济');
  assert.equal(card.agreement, field.match.agreement[0].text);
  const changed = submit(reduceSurvey(state, { type: 'edit', id: 'wage.1' }), 'unsure');
  assert.equal(economy(changed).match.name, '市场经济');
  assert.deepEqual(economy(changed).signals, field.signals);
  assert(!fieldCard(changed, 'economy').agreement.includes('最低工资'));
  const background = { 'planning.1': 'yes', 'planning.2': 'no' };
  const trade = response({ ...background, 'trade.1': 'yes', 'trade.2': 'no', 'trade.4': 'yes' });
  const tradeCard = fieldCard(trade, 'international');
  assert.equal(tradeCard.headline, '国际与边界 · 自由贸易主义');
  assert.match(tradeCard.agreement, /关税.*配额/);
  assert(!tradeCard.agreement.includes('投资'));
  const narrower = submit(reduceSurvey(trade, { type: 'edit', id: 'trade.4' }), 'unsure');
  assert(!fieldCard(narrower, 'international').agreement.includes('配额'));
  const tradeEvidence = profile(narrower).fields.find(field => field.id === 'international').match.agreement[0].evidence;
  assert.deepEqual(tradeEvidence.map(row => [row.id, row.answer]), [['trade.1', '支持'], ['trade.2', '不支持']]);
}

export function verifyCoverageRegressions() {
  checkEarlyReport();
  checkIndependentDetails();
  checkFields();
  return { comparisons: checkComparisons() };
}
