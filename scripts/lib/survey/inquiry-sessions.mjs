import assert from 'node:assert/strict';
import { domainOf } from '../../../src/data/reportDomains.js';
import { byCase, byTopic, cases, topics } from '../../../src/lib/surveyBank.js';
import { planPressure, pressureKeys, progress } from '../../../src/lib/surveyEvidence.js';
import { inquiries, inquiryKey, inquiryRoute, isScenario, startInquiry } from '../../../src/lib/surveyInquiries.js';
import { profile, reportGroup, surveyExcerpt, surveyText, tendency } from '../../../src/lib/surveyReport.js';
import { probes } from '../../../src/lib/surveyProbes.js';
import { answerPages, reviewPages } from '../../../src/lib/surveyReview.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey, roundKey } from '../../../src/lib/surveyState.js';
import { additionalSummary, pressureSummary } from '../../../src/lib/surveySummary.js';
import { publicReport } from '../../../src/lib/reportSnapshot.js';
import { reportDocuments, searchReport } from '../../../src/lib/reportSearch.js';
import { verifyInquiryCatalog } from './inquiry-catalog.mjs';
import { inquiryState, submitInquiry } from './inquiry-states.mjs';

const submit = (survey, choice) => submitInquiry(survey, choice, '');
const apply = (survey, choices) => choices.reduce(submit, survey);

function reload(survey) {
  const restored = restoreSurvey(JSON.parse(JSON.stringify(survey)));
  assert.deepEqual(restored, survey);
  assert.deepEqual(currentPrompt(restored), currentPrompt(survey));
  return restored;
}

function verifyChanges() {
  const mutations = [
    bank => bank.delete('power'),
    bank => { delete bank.get('education').grid.control; },
    bank => { bank.get('education').a.yes.no = bank.get('education').b.yes.no; },
    bank => { bank.get('education').b.no.scene = byCase.get('education.1').statement; },
    bank => { bank.get('education').a.yes.scene = '有这样一项提议。' + byCase.get('education.1').statement; },
    bank => { bank.get('education').b.yes.scene = '有这样一项提议。' + byCase.get('tuition.2').previousStatement; },
    bank => { bank.get('education').a.no.scene = bank.get('education').a.scene.replaceAll('，', '、'); },
    bank => { bank.get('education').a.no.yes = '“' + bank.get('education').a.yes.no + '”'; },
    bank => { bank.get('education').a.scene = bank.get('speech').a.scene; },
    bank => { bank.get('education').a.question = '你还支持上次选的主张吗？'; },
    bank => { bank.get('education').a.yes.yes = '说明你有一条无人能理解的准则'; },
    bank => { bank.get('education').assumption.ref = 'speech.1'; },
    bank => { bank.get('education').assumption.assumeB = bank.get('education').assumption.assumeA; },
    bank => { bank.get('education').directions.a = bank.get('education').directions.b; },
    bank => { bank.get('education').directions.a = '甲'; },
    bank => { bank.get('education').a.yes.unknown = true; },
    bank => { delete bank.get('privacy').mixed; },
    bank => { delete bank.get('privacy').mixed.no.yes; },
    bank => { bank.get('privacy').mixed.yes.no = bank.get('privacy').mixed.yes.yes; },
    bank => { bank.get('education').mixed = bank.get('privacy').mixed; },
  ];
  for (const change of mutations) {
    const bank = structuredClone(inquiries);
    change(bank);
    assert.throws(() => verifyInquiryCatalog(bank), assert.AssertionError);
  }
  return mutations.length;
}

function opening(choose, version) {
  let survey = { ...newSurvey('proposition'), version };
  while (survey.phase === 'opening') survey = submit(survey, choose(byCase.get(currentPrompt(survey).id)));
  assert.equal(survey.phase, 'initial');
  assert.equal(progress(survey).covered, topics.length);
  return reload(survey);
}

function fullSurvey(survey) {
  let state = reduceSurvey(survey, { type: 'verify', mode: 'all' });
  while (state.phase === 'verify') state = submit(state, 'yes');
  assert.equal(state.phase, 'result');
  return reload(state);
}

function verifyCoverage() {
  for (const [kind, probe] of Object.entries(probes)) {
    if (!probe.previous) continue;
    const topic = byTopic.get(probe.topic);
    const initialIds = topic.cases.slice(0, 2).map(item => item.id);
    const answers = Object.fromEntries(initialIds.map((id, i) => [id, { choice: probe.choices[i], note: '' }]));
    for (const version of ['2.1.0', '2.2.0', newSurvey().version]) {
      const source = restoreSurvey({ ...newSurvey('proposition'), version, phase: 'result', initialIds, answers });
      const survey = reload(reduceSurvey(source, { type: 'pressure', topic: topic.id }));
      const prompt = currentPrompt(survey);
      const expected = version === newSurvey().version ? probe : probe.previous;
      assert.equal(prompt.kind, kind);
      assert.equal(prompt.scene, expected.scene);
      assert.equal(prompt.question, expected.question);
    }
  }
  const old = opening(() => 'yes', '2.2.0');
  const legacy = fullSurvey(old);
  assert(pressureKeys(legacy).every(key => !key.includes('/inquiry')));
  assert.equal(Object.keys(legacy.answers).length, 672);
  for (const item of cases) assert.equal(Boolean(legacy.answers[item.id]), !item.since);
  assert.deepEqual(restoreSurvey({ ...legacy, answers: { ...legacy.answers, 'education.9': { choice: 'yes', note: '' } } }), legacy);
  const current = opening(item => item.side === 'a' ? 'yes' : 'no', newSurvey().version);
  const result = fullSurvey(current);
  assert.equal(Object.keys(result.answers).length, cases.length);
  const legacyPages = answerPages(legacy);
  for (const item of cases.filter(item => item.previousStatement)) {
    const { id, previousStatement, statement, topic } = item;
    const target = { type: 'edit', id };
    assert.equal(currentPrompt(reduceSurvey(legacy, target)).scene, previousStatement);
    assert.equal(currentPrompt(reduceSurvey(result, target)).scene, statement);
    assert(reviewPages(legacyPages, previousStatement).some(section => section.rows.some(row => row.target.id === id)));
    const excerpt = state => surveyExcerpt(state, topic).answers.map(row => row.situation);
    assert(excerpt(legacy).includes(previousStatement) && !excerpt(legacy).includes(statement), id);
    assert(excerpt(result).includes(statement) && !excerpt(result).includes(previousStatement), id);
  }
  const docs = reportDocuments(result, profile(result), false);
  assert.equal(docs.filter(row => row.page.kind === 'topic').length, topics.length);
  for (const item of cases) {
    const hits = searchReport(docs, item.statement);
    assert(hits.some(hit => hit.id === item.topic && hit.page.answers.includes(item.id)), item.id);
  }
  const refused = opening(() => 'no', newSurvey().version);
  assert(pressureKeys(refused).every(key => !key.includes('/inquiry')));
  for (const topic of topics) {
    assert.equal(startInquiry(refused, topic), null);
    assert.equal(reduceSurvey(refused, { type: 'pressure', topic: topic.id, inquiry: true }), refused);
    assert.equal(reportGroup(refused, topic, true).side, null);
    const neutral = reduceSurvey(refused, { type: 'pressure', topic: topic.id });
    assert.match(currentPrompt(neutral).question, /这两项你都不支持/);
  }
  const uncertain = opening(() => 'unsure', newSurvey().version);
  assert(pressureKeys(uncertain).every(key => !key.includes('/inquiry')));
  assert.equal(Object.keys(uncertain.answers).length, 2 * topics.length);
  return cases.length;
}

function verifyInterleaving() {
  const initial = opening(() => 'yes', newSurvey().version);
  const scheduled = pressureKeys(initial);
  assert.deepEqual(planPressure(initial), scheduled.map(key => key.split('/')[0]));
  let survey = reduceSurvey(initial, { type: 'pressure' });
  const original = survey.answers;
  const order = [];
  const pending = new Set();
  const seen = new Set();
  let edits = 0;
  while (survey.phase === 'pressure') {
    const key = roundKey(survey);
    const prompt = currentPrompt(survey);
    if (prompt.kind === 'scenario') {
      assert(!seen.has(key));
      seen.add(key);
      pending.add(key);
      assert(pending.size <= 3);
    }
    survey = reload(submit(survey, Object.keys(prompt.options)[0]));
    order.push(key);
    assert.deepEqual(survey.answers, original);
    assert.deepEqual(answerPages(survey).find(page => page.id === 'rounds').rows.map(row => row.target.key), order);
    if (survey.phase !== 'pressure') break;
    const next = currentPrompt(survey);
    if (!isScenario(next.kind)) assert.equal(roundKey(survey), key);
    if (prompt.kind === 'interpret' || prompt.kind === 'unresolved') pending.delete(key);
    const paused = reload(reduceSurvey(survey, { type: 'report' }));
    assert.deepEqual(reduceSurvey(paused, { type: 'pressure' }), survey);
    if (order.length === 1) {
      assert.notEqual(roundKey(survey), key);
      const edit = reduceSurvey(survey, { type: 'editRound', key, index: 0 });
      const revised = reload(submit(edit, 'no'));
      assert.equal(roundKey(revised), roundKey(survey));
      assert.equal(revised.rounds[key].trail[0].choice, 'no');
      assert.deepEqual(revised.history[0].round.trail, survey.rounds[key].trail);
      survey = revised;
      edits++;
    }
    assert(order.length < 64);
  }
  assert.equal(survey.phase, 'result');
  assert.deepEqual(seen, new Set(scheduled));
  assert.deepEqual(survey.roundOrder, order);
  assert.deepEqual(reduceSurvey(survey, { type: 'restart' }), newSurvey());
  return { groups: seen.size, steps: order.length, edits };
}

function verifyCrowdedPlan() {
  const support = new Set([
    'speech.1', 'climate.1', 'ecosystem.1', 'peace.1', 'transport.1', 'power.2', 'culture.2', 'conscription.5',
  ]);
  const oppose = new Set([
    'power.1', 'local.1', 'culture.1', 'intervention.1', 'conscription.1', 'climate.2', 'peace.2', 'transport.9',
    'local.6', 'ecosystem.6',
  ]);
  const initial = opening(item => support.has(item.id) ? 'yes' : oppose.has(item.id) ? 'no' : 'unsure', newSurvey().version);
  const keys = pressureKeys(initial);
  assert.equal(keys.length, 6);
  const independent = keys.filter(key => key.endsWith('/inquiry'));
  assert.equal(independent.length, 2);
  for (const id of ['culture', 'local', 'peace', 'climate']) assert(keys.includes(id), id);
  let state = reduceSurvey(initial, { type: 'pressure' });
  const started = [];
  while (state.phase === 'pressure') {
    if (currentPrompt(state).kind === 'scenario') started.push(roundKey(state));
    state = reload(submit(state, 'skip'));
  }
  assert.deepEqual(started, independent);
  assert.equal(state.phase, 'result');
}

function verifySelection() {
  verifyCrowdedPlan();
  const scenarios = new Set();
  const crossings = new Set();
  const samples = 400;
  let areas = 0;
  let steps = 0;
  let seed = 654398;
  function openingChoice(size) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return ['yes', 'no', 'unsure'][Math.floor(seed * size / 2 ** 32)];
  }
  for (let sample = 0; sample < samples; sample++) {
    const initial = opening(() => openingChoice(sample % 2 ? 2 : 3), newSurvey().version);
    const scheduled = pressureKeys(initial);
    const topics = scheduled.map(key => key.split('/')[0]);
    assert.equal(new Set(topics).size, scheduled.length);
    assert(scheduled.length >= 4 && scheduled.length <= 6);
    assert(scheduled.filter(key => key.endsWith('/inquiry')).length >= 2);
    areas += new Set(topics.map(id => domainOf.get(id))).size;
    const seen = new Set();
    let survey = reduceSurvey(initial, { type: 'pressure' });
    assert.deepEqual(survey.run.keys, scheduled);
    for (let index = 0; survey.phase === 'pressure'; index++) {
      assert(index < scheduled.length * 7);
      const key = roundKey(survey);
      const prompt = currentPrompt(survey);
      seen.add(key);
      if (prompt.kind === 'scenario') {
        scenarios.add(prompt.topic);
        if (inquiryRoute(survey.rounds[key], survey) === 'grid') crossings.add(prompt.topic);
      }
      const choices = Object.keys(prompt.options);
      survey = submit(survey, choices[(sample + index) % choices.length]);
      steps++;
    }
    assert.equal(survey.phase, 'result');
    assert.deepEqual(seen, new Set(scheduled));
    assert.deepEqual(survey.answers, initial.answers);
    reload(survey);
  }
  assert.deepEqual(scenarios, new Set(inquiries.keys()));
  assert.deepEqual(crossings, new Set([...inquiries.keys()].filter(id => inquiries.get(id).grid)));
  return { samples, steps, topics: scenarios.size, grids: crossings.size, areas };
}

function verifyGrid() {
  for (const [id, entry] of inquiries) {
    if (!entry.grid) continue;
    const initial = inquiryState(id, 'grid');
    for (const [choices, pattern] of [
      [['yes', 'no', 'yes', 'no'], 'context'],
      [['yes', 'no', 'no', 'yes'], 'condition'],
      [['no', 'yes', 'no', 'yes'], 'context'],
      [['no', 'yes', 'yes', 'no'], 'condition'],
      [['yes', 'no', 'yes', 'yes'], null],
    ]) {
      const survey = apply(initial, entry.assumption ? [...choices, 'neutral'] : choices);
      const prompt = currentPrompt(survey);
      assert.equal(prompt.kind, pattern ? 'interpret' : 'unresolved');
      if (pattern) assert.equal(prompt.scene, entry.grid[pattern][choices[0]] + '。');
      const result = submit(survey, pattern ? 'applies' : 'incomparable');
      const group = reportGroup(result, byTopic.get(id), false);
      assert.equal(group.principle, pattern ? prompt.scene : null);
      assert.equal(group.side, null);
      assert.equal(group.status, reportGroup(initial, byTopic.get(id), false).status);
      assert.equal(tendency(group), '分情形');
    }
  }
}

function verifyMixedAnswers() {
  const privacy = byTopic.get('privacy');
  const answers = { 'privacy.1': 'yes', 'privacy.2': 'yes', 'privacy.4': 'no', 'privacy.3': 'yes' };
  const entries = Object.entries(answers).map(([id, choice]) => [id, { choice, note: '' }]);
  for (const ordering of [entries, entries.toReversed()]) {
    const initial = restoreSurvey({
      ...newSurvey('proposition'), phase: 'result', answers: Object.fromEntries(ordering), initialIds: ordering.map(([id]) => id),
    });
    const round = startInquiry(initial, privacy);
    assert.equal(inquiryRoute(round, initial), 'mixed');
    assert.equal(inquiryRoute({ ...round, refs: round.refs.toReversed() }, initial), 'mixed');
    const start = reduceSurvey(initial, { type: 'pressure', topic: 'privacy', inquiry: true });
    const program = inquiries.get('privacy');
    assert.equal(currentPrompt(start).scene, program.a.scene);
    const second = submit(start, 'yes');
    assert.equal(currentPrompt(second).scene, program.b.scene);
    const check = apply(second, ['yes', 'neutral']);
    assert.equal(currentPrompt(check).scene, program.mixed.yes.yes + '。');
    const final = reload(submit(check, 'mismatch'));
    const group = reportGroup(final, privacy, false);
    assert.equal(group.side, null);
    assert.equal(tendency(group), '分情形');
    assert.equal(group.principle, null);
  }
  const housing = inquiryState('housing', 'b');
  assert(profile(housing).idea.includes(inquiries.get('housing').directions.b));
  const platform = inquiryState('platform', 'b');
  assert.match(currentPrompt(platform).question, /领养信息下/);
  assert.match(currentPrompt(apply(platform, ['yes', 'no'])).scene, /平台如何分账/);
  const automation = submit(inquiryState('automation', 'a'), 'yes');
  assert.match(currentPrompt(automation).scene, /失去唯一的收入/);
  assert.match(currentPrompt(submit(automation, 'no')).scene, /失去全部收入/);
  const borders = inquiryState('borders', 'b');
  assert.match(currentPrompt(borders).scene, /空地/);
  assert.match(currentPrompt(submit(borders, 'no')).scene, /空工作台/);
  for (const [id, route, accepting, declining] of [
    ['planning', 'mixed', /安排时间的余地/, /一起安排先后/],
    ['prices', 'mixed', /按供求定价/, /防止借短缺抬价/],
    ['finance', 'mixed', /自行决定能承担多大风险/, /拖累其他机构收款/],
    ['alliance', 'b', /完全中断/, /共同调度/],
    ['solidarity', 'b', /同样急迫/, /承担全部损失/],
    ['borders', 'b', /取消原先的预约/, /取消已经答应/],
    ['election', 'b', /各类用电户/, /直接对当地人负责/],
  ]) {
    const second = submit(inquiryState(id, route), 'no');
    for (const [choice, expected] of [['yes', accepting], ['no', declining]]) {
      const answer = submit(second, choice);
      const check = currentPrompt(answer).kind === 'assumption' ? submit(answer, 'neutral') : answer;
      assert.match(currentPrompt(check).scene, expected, id + ' no/' + choice);
    }
  }
}

function verifyNewEvidence() {
  let changes = 0;
  for (const topic of topics) {
    const id = topic.id;
    const key = inquiryKey(id);
    const entry = inquiries.get(id);
    const missing = topic.cases[0];
    const known = topic.openingCases.filter(item => item !== missing && !item.detail).slice(0, 2);
    const side = known[0].side;
    const prior = Object.fromEntries(known.map(item => [item.id, { choice: item.side === side ? 'yes' : 'no', note: '' }]));
    const answers = { ...prior, [missing.id]: { choice: 'unsure', note: '' } };
    const base = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', answers, initialIds: Object.keys(answers) });
    const pending = reduceSurvey(base, { type: 'pressure', topic: id, inquiry: true });
    const confirmed = reload(apply(pending, ['yes', 'yes', 'applies']));
    assert(reportGroup(confirmed, topic, false).principle, id);
    const check = { ids: [missing.id], index: 0, mode: 'all', lock: null };
    const supplement = restoreSurvey({ ...confirmed, phase: 'verify', check, answers: prior, initialIds: Object.keys(prior) });
    assert.equal(currentPrompt(supplement).id, missing.id);
    for (const choice of ['yes', 'no']) {
      const opposite = (choice === 'yes') !== (missing.side === side);
      const requiresUpdate = opposite || Boolean(entry.assumption);
      const edited = reload(submit(reduceSurvey(confirmed, { type: 'edit', id: missing.id }), choice));
      const added = reload(submit(supplement, choice));
      const restored = reload(restoreSurvey({ ...confirmed, answers: edited.answers }));
      for (const survey of [edited, added, restored]) {
        assert.equal(Boolean(survey.rounds[key]), !requiresUpdate, id);
        assert.equal(Boolean(reportGroup(survey, topic, false).principle), !requiresUpdate, id);
        if (requiresUpdate) {
          assert.deepEqual(survey.history[0].round, confirmed.rounds[key]);
          assert.deepEqual(survey.roundOrder, []);
          const next = reload(reduceSurvey(survey, { type: 'pressure', topic: id, inquiry: true }));
          assert.equal(inquiryRoute(next.rounds[key], next), opposite ? entry.grid ? 'grid' : 'mixed' : side);
          const paired = apply(next, ['yes', 'yes']);
          const comparison = currentPrompt(paired).kind === 'cross' ? submit(paired, 'yes') : paired;
          assert.equal(currentPrompt(comparison).kind, entry.assumption ? 'assumption' : 'interpret');
        }
        changes++;
      }
    }
  }
  return changes;
}

function verifyConfirmation() {
  const key = inquiryKey('labour');
  const topic = byTopic.get('labour');
  const initial = inquiryState('labour', 'b');
  const pending = apply(initial, ['yes', 'no']);
  const prompt = currentPrompt(pending);
  const note = '这句话只留在我自己的记录里。';
  const survey = reload(submitInquiry(pending, 'applies', note));
  const position = profile(survey);
  const group = reportGroup(survey, topic, false);
  assert.equal(group.status, 'explained');
  assert.equal(group.principle, prompt.scene);
  assert.equal(group.direction, inquiries.get('labour').directions.b);
  const finding = position.match.limits.find(row => row.text === prompt.scene);
  assert(finding.evidence.some(row => row.id === prompt.id && row.note === note));
  assert.equal(additionalSummary(group, new Set([finding.text])), '“' + note + '”');
  assert(!JSON.stringify(publicReport(survey)).includes(note));
  assert(!JSON.stringify(publicReport(survey)).includes(prompt.scene));
  const documents = reportDocuments(survey, position, false);
  assert(searchReport(documents, note).some(hit => hit.page.answers?.includes(prompt.id)));
  assert(searchReport(documents, prompt.scene).some(hit => hit.page.answers?.includes(prompt.id)));
  const excerpt = surveyExcerpt(survey, key);
  assert.equal(excerpt.answers.at(-1).situation, prompt.scene);
  assert.equal(excerpt.answers.at(-1).choice, 'applies');
  assert(surveyText(survey).includes('本人确认的判断依据'));
  assert.equal(reviewPages(answerPages(survey), note)[0].rows[0].target.index, 2);
  for (const choice of ['limited', 'mismatch', 'incomparable', 'independent', 'separate', 'open', 'skip']) {
    const declined = submit(pending, choice);
    assert(!reportGroup(declined, topic, false).principle);
    assert(!surveyText(declined).includes('本人确认的判断依据'));
  }
  for (const alter of [
    round => { round.trail[0].choice = 'no'; },
    round => { round.trail[1].choice = 'yes'; },
    round => { round.trail[2].explanation = '我从未认可过的理由。'; },
    round => { delete round.trail[2].explanation; },
  ]) {
    const invalid = structuredClone(survey);
    alter(invalid.rounds[key]);
    const restored = restoreSurvey(invalid);
    assert(!reportGroup(restored, topic, false).principle);
    assert(restored.rounds[key].trail.length < 3);
    assert.equal(restored.roundOrder.length, restored.rounds[key].trail.length);
  }
  const revised = submit(reduceSurvey(survey, { type: 'editRound', key, index: 1 }), 'yes');
  assert.equal(currentPrompt(revised).kind, 'interpret');
  assert.notEqual(currentPrompt(revised).id, prompt.id);
  assert.notEqual(currentPrompt(revised).scene, prompt.scene);
  assert.equal(reduceSurvey(revised, { type: 'submit', id: prompt.id, choice: 'applies', note: '' }), revised);
  assert(!reportGroup(revised, topic, false).principle);
  assert.equal(reload(revised).history.length, 1);
  const corrected = reload(submit(reduceSurvey(survey, { type: 'edit', id: 'labour.1' }), 'yes'));
  assert(!corrected.rounds[key]);
  assert.equal(corrected.history[0].round.trail.at(-1).explanation, prompt.scene);
  assert.equal(searchReport(reportDocuments(corrected, profile(corrected), false), note).length, 0);
  assert(surveyText(corrected).includes('修改前的追问'));
}

function verifyAssumptions() {
  let checks = 0;
  for (const [id, entry] of inquiries) {
    if (!entry.assumption) continue;
    for (const side of ['a', 'b']) {
      const initial = inquiryState(id, side);
      const topic = byTopic.get(id);
      const pending = apply(initial, ['yes', 'no']);
      const original = initial.answers[entry.assumption.ref].choice;
      assert.equal(currentPrompt(pending).original, original);
      const candidate = currentPrompt(submit(pending, 'neutral')).scene;
      for (const [prior, other] of [['assumeA', 'assumeB'], ['assumeB', 'assumeA']]) {
        const given = submit(pending, prior);
        assert.equal(currentPrompt(given).original, original);
        for (const choice of ['yes', 'no', 'unsure', 'reject']) {
          const explained = submit(given, choice);
          assert.equal(currentPrompt(explained).scene, candidate);
          const result = reload(submit(explained, 'applies'));
          const group = reportGroup(result, topic, false);
          assert.equal(group.principle, candidate);
          const fact = entry.assumption[other];
          assert(pressureSummary(group).includes(fact));
          assert.equal(result.answers[entry.assumption.ref].choice, original);
          assert.equal(reportGroup(result, topic, true).direction, entry.directions[side]);
          if (choice === 'reject' || choice === 'unsure') {
            assert.equal(group.status, 'open');
            assert.equal(group.effect, choice === 'reject' ? 'rejected' : 'uncertain');
          } else if (choice !== original) {
            assert.equal(tendency(group), '分情形');
            assert.equal(group.side, null);
            assert.equal(group.effect, 'changed');
            assert(profile(result).idea.includes(fact), topic.id);
          } else {
            assert.equal(group.direction, entry.directions[side]);
            assert.equal(group.effect, 'same');
          }
          checks++;
        }
      }
    }
  }
  return checks;
}

export function verifyInquirySessions() {
  const invalid = verifyChanges();
  const covered = verifyCoverage();
  const mixed = verifyInterleaving();
  const selection = verifySelection();
  verifyGrid();
  verifyMixedAnswers();
  const changes = verifyNewEvidence();
  verifyConfirmation();
  const assumptions = verifyAssumptions();
  return { invalid, covered, ...mixed, assumptions, changes, selection };
}
