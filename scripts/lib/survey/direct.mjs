import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { byCase, byTopic, cases, mainQuestions, topics } from '../../../src/lib/surveyBank.js';
import { clarificationKey, clarificationKinds, pendingClarifications } from '../../../src/lib/surveyClarification.js';
import { progress, pressureKeys, predict } from '../../../src/lib/surveyEvidence.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';
import { openingPlan } from '../../../src/lib/surveySchedule.js';
import { profile, reportGroup, reportGroups, surveyExcerpt, surveyText, tendency } from '../../../src/lib/surveyReport.js';
import { topicAnswers } from '../../../src/lib/reportAnswers.js';
import { answerPages } from '../../../src/lib/surveyReview.js';
import { pressureSummary } from '../../../src/lib/surveySummary.js';
import { directionTone, subjectTone } from '../../../src/lib/reportSubjects.js';
import { expressed } from '../../../src/lib/surveySupport.js';
import { publicReport, shareChoices, validPublicReport } from '../../../src/lib/reportSnapshot.js';
import { submitChoice } from './report-fixtures.mjs';

const privateNote = '这段补充只留在我的答卷中。';
const roundTrip = state => assert.deepEqual(restoreSurvey(JSON.parse(JSON.stringify(state))), state);
const answer = (state, choice) => submitChoice(state, choice, choice === 'own' ? privateNote : '');
const pressure = (state, topic) => reduceSurvey(state, { type: 'pressure', topic });
const question = (topic, choice) => restoreSurvey({
  ...newSurvey(), phase: 'initial', answers: { [topic.main.id]: { choice, note: '' } },
});

function opening(choose) {
  let survey = newSurvey();
  const ids = [];
  while (survey.phase === 'opening') {
    const item = currentPrompt(survey);
    assert(item.main && byCase.get(item.id).main);
    assert.deepEqual(Object.keys(item.options).sort(), ['a', 'b', 'unsure']);
    assert.equal(item.scene, '');
    assert.equal(item.question, byCase.get(item.id).statement);
    assert.equal(openingPlan(survey).completed, ids.length);
    assert(!ids.includes(item.id));
    ids.push(item.id);
    survey = answer(survey, choose(item, ids.length));
    roundTrip(survey);
  }
  assert.equal(survey.phase, 'initial');
  assert.deepEqual(survey.initialIds, ids);
  assert.deepEqual(ids.toSorted(), mainQuestions.map(row => row.id).sort());
  const stats = progress(survey);
  assert.equal(stats.visited, topics.length);
  assert.equal(stats.covered, topics.length);
  assert.equal(stats.direct.length, topics.length);
  assert.deepEqual(stats.missing, cases);
  assert.deepEqual(stats.inferred, []);
  assert.equal(profile(survey).match, null);
  const original = reportGroups(survey, true);
  for (const group of original) {
    const { item, choice } = group.main;
    assert.equal(group.rows.length, 1);
    assert.equal(tendency(group), item.options[choice]);
    if (choice !== 'unsure') {
      assert.equal(directionTone(item.topic, group.direction), subjectTone(group));
      assert.equal(directionTone(item.topic, item.directions[choice]), subjectTone(group));
    }
    assert(!expressed(group, 'a') && !expressed(group, 'b'));
  }
  return survey;
}

function verifyBatches() {
  const initial = opening(() => 'unsure');
  const pending = pendingClarifications(initial);
  assert.equal(pending.length, topics.length);
  assert.equal(publicReport(initial).agreement, '');
  const original = surveyText(initial);
  let survey = initial;
  const seen = [];
  while (pressureKeys(survey).length) {
    survey = pressure(survey);
    while (survey.phase === 'pressure') {
      const item = currentPrompt(survey);
      assert.equal(item.kind, 'clarify');
      assert(!seen.includes(item.topic));
      seen.push(item.topic);
      survey = answer(survey, 'indifferent');
      roundTrip(survey);
    }
  }
  assert.equal(seen.length, topics.length);
  assert.deepEqual(survey.answers, initial.answers);
  assert(profile(survey).groups.every(group => !group.side && tendency(group) === '没有偏好'));
  assert.deepEqual(publicReport(initial), publicReport(survey));
  assert.equal(surveyText(reduceSurvey(survey, { type: 'initial' })), original);
  const mixed = opening((item, index) => index % 6 ? 'b' : 'unsure');
  assert(pressureKeys(mixed).every(key => mixed.answers[byTopic.get(key.split('/')[0]).main.id].choice === 'unsure'));
  for (const choice of ['a', 'b']) {
    let state = opening(() => choice);
    for (const topic of topics) state = answer(pressure(state, topic.id), choice);
    roundTrip(state);
    assert.equal(pendingClarifications(state).length, 0);
    const result = profile(state);
    assert(result.groups.every(group => expressed(group, choice)));
    assert(result.fields.some(field => field.match));
    assert(shareChoices(state).options.every(option => validPublicReport(option.card)));
    const scenes = pressure(state);
    assert.equal(currentPrompt(scenes).kind, 'scenario');
    roundTrip(scenes);
    assert.equal(progress(state).examined, topics.length);
  }
}

function verifyPaths(topic, kinds, records) {
  let paths = 0;
  const item = topic.main;
  for (const main of ['a', 'b', 'unsure']) {
    const original = question(topic, main);
    const mainLabel = item.options[main];
    const card = publicReport(original);
    assert(validPublicReport(card), item.id);
    assert.equal(card.agreement, main === 'unsure' ? '' : item.statement + ' ' + mainLabel);
    const first = pressure(original, topic.id);
    const primary = currentPrompt(first);
    assert.equal(primary.kind, main === 'unsure' ? 'clarify' : 'specific');
    if (main === 'unsure') {
      for (const alternative of item.alternatives) assert(Object.values(primary.options).includes(alternative));
    }
    function visit(survey) {
      roundTrip(survey);
      assert.deepEqual(survey.answers, original.answers);
      const prompt = currentPrompt(survey);
      if (prompt) {
        assert(Object.hasOwn(clarificationKinds, prompt.kind));
        assert(Object.keys(prompt.options).length <= 9);
        kinds.add(prompt.kind);
        for (const choice of [...Object.keys(prompt.options), 'skip', 'own']) visit(answer(survey, choice));
        return;
      }
      const group = reportGroup(survey, topic, false);
      const start = reportGroup(survey, topic, true);
      assert.equal(tendency(start), mainLabel);
      assert.equal(pressureSummary(start), null);
      const { rows, rounds } = topicAnswers(survey, group, false);
      const record = surveyExcerpt(survey, topic.id);
      records.push(JSON.stringify(record));
      assert.equal(rows[0].choice, mainLabel);
      assert.equal(record.answers[0].label, mainLabel);
      assert.equal(record.answers[0].question, item.statement);
      assert.deepEqual(record.answers[0].options, item.options);
      assert.equal(record.answers.length, 1 + rounds[0].rows.length);
      assert.equal(answerPages(survey)[0].rows[0].answer, mainLabel);
      const summary = pressureSummary(group);
      assert(!/undefined|null/.test(summary || ''));
      if (group.details.some(row => row.choice === 'own')) assert(summary.includes(privateNote));
      const example = group.details.find(row => row.kind === 'specific');
      if (example) assert(summary.includes(example.question), item.id);
      if (main === 'unsure') {
        assert.equal(group.side, null);
        assert(!expressed(group, 'a') && !expressed(group, 'b'));
        if (group.details[0]?.choice.startsWith('alternative')) {
          assert(item.alternatives.includes(summary));
          assert.equal(tendency(group), summary);
        }
      } else {
        const specific = group.details[0];
        assert.equal(expressed(group, main), specific?.choice === main);
        assert(!expressed(group, main === 'a' ? 'b' : 'a'));
      }
      paths++;
    }
    visit(first);
  }
  return paths;
}

function verifyImports(records) {
  const checked = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, 'public/skills/stance-interview/scripts')
from web_record import from_web
from routing import current
for line in sys.stdin.buffer:
    data = json.loads(line)
    original = data['answers'][0]
    state = from_web("trial", data)
    topic = state["topics"][0]
    assert topic["web"]["answers"] == data["answers"]
    assert topic["quote"] == original["label"]
    if original["choice"] == "unsure":
        assert "decision" not in topic
    else:
        assert topic["decision"] == original["label"]
    task = current(state)
    if data["answers"][-1]["choice"] == "skip":
        assert task["status"] == "complete"
`], { input: records.join('\n'), encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
}

function verifyOwnership() {
  const topic = byTopic.get('ownership');
  const key = clarificationKey(topic.id);
  const original = question(topic, 'unsure');
  const rejected = restoreSurvey({
    ...original, answers: { ...original.answers, 'ownership.1': { choice: 'no', note: '' }, 'ownership.8': { choice: 'yes', note: '' } },
  });
  assert.equal(reportGroup(rejected, topic, false).side, null);
  assert.equal(publicReport(rejected).agreement, '');
  assert(topic.cases.every(item => !predict(rejected, item)));
  let state = pressure(rejected, topic.id);
  for (const choice of ['depends', 'factor1', 'a']) state = answer(state, choice);
  const result = reportGroup(state, topic, false);
  assert.equal(tendency(result), '分情况');
  assert.match(pressureSummary(result), /城市供水企业应当归谁所有？ 由社会共同所有/);
  assert.equal(result.side, null);
  const changed = answer(reduceSurvey(state, { type: 'editRound', key, index: 0 }), 'alternative1');
  roundTrip(changed);
  assert.equal(changed.history.length, 1);
  assert.equal(changed.rounds[key].trail.length, 1);
  assert.equal(pressureSummary(reportGroup(changed, topic, false)), topic.main.alternatives[0]);
  assert.equal(profile(changed).fields.find(field => field.id === 'economy').tendency, topic.title + ' · ' + topic.main.alternatives[0]);
  const revised = answer(reduceSurvey(changed, { type: 'edit', id: topic.main.id }), 'b');
  roundTrip(revised);
  assert.equal(revised.history.length, 2);
  assert(!revised.rounds[key]);
  const group = reportGroup(revised, topic, false);
  assert.equal(group.direction, topic.main.options.b);
  assert(!expressed(group, 'b'));
  assert.equal(pressureSummary(group), null);
  const own = answer(pressure(original, topic.id), 'own');
  assert(surveyText(own).includes(privateNote));
  assert(!JSON.stringify(shareChoices(own).options).includes(privateNote));
  assert.equal(publicReport(own).agreement, '');
  const pending = pressure(original, topic.id);
  const example = answer(answer(pending, 'depends'), 'factor2');
  const shared = answer(answer(example, 'different'), 'alternative1');
  const mixed = reportGroup(shared, topic, false);
  assert.equal(mixed.side, null);
  assert.equal(tendency(mixed), '分情况');
  assert.match(pressureSummary(mixed), /经济效益相同.*\n由私人和社会共同持股/);
  assert.equal(publicReport(shared).agreement, '');
  const stale = structuredClone(shared);
  stale.rounds[key].trail[1].choice = 'factor1';
  const recovered = restoreSurvey(stale);
  assert.equal(recovered.rounds[key].trail.length, 2);
  assert.equal(currentPrompt(pressure(recovered)).question, topic.main.conditions[0].question);
  const updated = answer(reduceSurvey(example, { type: 'editRound', key, index: 1 }), 'factor1');
  assert.equal(currentPrompt(updated).question, topic.main.conditions[0].question);
  assert.equal(reduceSurvey(updated, { type: 'submit', id: currentPrompt(example).id, choice: 'a', note: '' }), updated);
  roundTrip(updated);
}

function verifySupplements() {
  const initial = opening((item, index) => ['a', 'b', 'unsure'][index % 3]);
  let state = reduceSurvey(initial, { type: 'verify', mode: 'all' });
  const ids = [];
  while (state.phase === 'verify') {
    const prompt = currentPrompt(state);
    assert(!prompt.main && !ids.includes(prompt.id));
    ids.push(prompt.id);
    state = answer(state, 'no');
  }
  assert.deepEqual(ids, cases.map(item => item.id));
  assert.deepEqual(state.initialIds, initial.initialIds);
  roundTrip(state);
  for (const topic of topics) {
    const group = reportGroup(state, topic, false);
    assert.equal(group.side, reportGroup(initial, topic, true).side);
    assert(group.rows.filter(row => !row.item.main).every(row => !row.side));
    const discussion = reduceSurvey(state, { type: 'pressure', topic: topic.id, context: true });
    assert.equal(currentPrompt(discussion).kind, 'scope');
    const next = answer(discussion, 'personal');
    assert.deepEqual(restoreSurvey(next).rounds[topic.id], next.rounds[topic.id]);
    const active = pressure(next, topic.id);
    assert.equal(currentPrompt(active).kind, group.side ? 'specific' : 'clarify');
  }
  return ids.length;
}

function verifyRecords() {
  const first = newSurvey();
  const id = currentPrompt(first).id;
  for (const choice of ['yes', 'no', 'own', 'skip', 'depends', 'indifferent', 'alternative1', 'toString']) {
    assert.equal(reduceSurvey(first, { type: 'submit', id, choice, note: '' }), first);
  }
  assert.equal(reduceSurvey(first, { type: 'submit', id, choice: 'unsure', note: privateNote }), first);
  const state = answer(first, 'b');
  const prior = restoreSurvey({ ...state, format: 'proposition' });
  assert.deepEqual(prior, newSurvey('proposition'));
  assert.equal(restoreSurvey({ ...state, version: '2.2.0' }), null);
  assert.equal(currentPrompt(answer(prior, 'yes')).id, 'speech.1');
  assert.deepEqual(reduceSurvey(prior, { type: 'restart' }), first);
  assert.deepEqual(restoreSurvey({ ...state, initialIds: ['power.1', id, id] }), state);
  const edited = answer(reduceSurvey(state, { type: 'edit', id }), 'unsure');
  assert.equal(currentPrompt(edited).id, 'income.main');
  assert(!edited.rounds[clarificationKey('power')]);
  const firstStep = pressure(reduceSurvey(edited, { type: 'report' }));
  const mid = answer(firstStep, 'depends');
  const paused = reduceSurvey(mid, { type: 'report' });
  assert.deepEqual(pressure(restoreSurvey(paused)), mid);
}

export function verifyDirect() {
  verifyRecords();
  verifyOwnership();
  verifyBatches();
  const supplements = verifySupplements();
  const kinds = new Set();
  const records = [];
  const paths = topics.reduce((sum, topic) => sum + verifyPaths(topic, kinds, records), 0);
  assert.deepEqual([...kinds].sort(), Object.keys(clarificationKinds).sort());
  verifyImports(records);
  return { topics: topics.length, paths, kinds: kinds.size, supplements };
}
