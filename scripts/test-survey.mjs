import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { expectedSupplement, inferableIds } from './lib/survey/prediction-spec.mjs';
import { surveyAreas } from '../src/data/surveyAreas.js';
import { schools } from '../src/data/surveySchools.js';
import { links } from '../src/lib/surveyBank.js';
import {
  byCase, byTopic, cases, discrepancy, evidence, inferenceBlocked, linkedCase, linkOutcome, planPressure, predict, pressureKeys, primaryTopics, progress, topics,
} from '../src/lib/surveyEvidence.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';
import { openingPlan } from '../src/lib/surveySchedule.js';
import { probes } from '../src/lib/surveyProbes.js';
import { pressureSummary } from '../src/lib/surveySummary.js';
import { profile, reportGroups, surveyExcerpt, surveyText } from '../src/lib/surveyReport.js';

const saved = value => JSON.parse(JSON.stringify(value));
const event = (survey, type, detail = {}) => reduceSurvey(survey, { type, ...detail });
const checkRestore = survey => assert.deepEqual(restoreSurvey(saved(survey)), survey);
function choose(survey, choice, note = '') {
  const prompt = currentPrompt(survey);
  assert(prompt && choice);
  const next = event(survey, 'submit', { id: prompt.id, choice, note });
  assert.notEqual(next, survey, `${prompt.id} refused ${choice}`);
  return next;
}

function finishOpening(select) {
  let survey = newSurvey('proposition');
  let previous = -1;
  while (survey.phase === 'opening') {
    const prompt = currentPrompt(survey);
    const item = byCase.get(prompt.id);
    const plan = openingPlan(survey);
    assert(plan.completed > previous && plan.completed < plan.total);
    previous = plan.completed;
    assert.equal(survey.answers[item.id], undefined);
    assert(!item.detail && byTopic.get(item.topic).openingCases.includes(item));
    assert.equal(prompt.question, '你支持吗？');
    assert.deepEqual(prompt.options, { yes: '支持', no: '不支持', unsure: '我拿不准' });
    survey = choose(survey, select(item));
  }
  const plan = openingPlan(survey);
  assert.equal(plan.completed, plan.total);
  assert.equal(survey.phase, 'initial');
  assert.deepEqual(survey.initialIds, Object.keys(survey.answers));
  return survey;
}

function supplement(survey, mode, select) {
  let state = event(survey, 'verify', { mode });
  while (state.phase === 'verify') {
    const item = byCase.get(currentPrompt(state).id);
    assert.equal(state.answers[item.id], undefined);
    if (mode === 'needs') assert.equal(state.check.lock, null);
    if (state.check.index % 40 === 0) checkRestore(state);
    state = choose(state, select(item));
  }
  assert.equal(state.phase, 'result');
  checkRestore(state);
  return state;
}

for (const [key, predicate] of Object.entries({
  court: /法院(应|认定|也应)/, executive: /议会.*(多数|推选)/,
  lobby: /公共广播|公款|公共经费/, service: /政治中立|不能把政治立场/,
  participation: /自行决定|允许他们直接不参加/,
})) {
  for (const item of byTopic.get(key).cases) {
    assert.equal(predicate.test(item.statement), item.side === 'a', item.statement);
  }
}
for (const item of byTopic.get('wage').cases) {
  assert.equal(/低于法定/.test(item.statement), item.side === 'b', item.id);
  assert.equal(/低于法定/.test(item.short), item.side === 'b', item.id);
}
for (const item of byTopic.get('welfare').cases.filter(row => row.side === 'b')) {
  assert.match(item.short, /政府无须出资/);
}
const access = byTopic.get('access');
assert.match(access.action, /先改造.*无障碍需求/);
assert.doesNotMatch(JSON.stringify(access), /只改造|客流量|全线同步/);
assert.match(byTopic.get('speech').action, /市政府允许/);
assert.match(byTopic.get('information').action, /未经.*同意.*隐去姓名/);
assert.match(byCase.get('market.3').short, /托育补贴/);
assert.match(byCase.get('assembly.6').statement, /通知.*无须先获批准/);
const support = (item, side) => item.side === side ? 'yes' : 'no';
const oppose = choice => choice === 'yes' ? 'no' : 'yes';
const liberal = item => support(item, 'a');
const conservative = item => support(item, 'b');
const route = exceptions => finishOpening(item => support(item, exceptions.includes(item.topic) ? 'b' : 'a'));
for (const area of surveyAreas) {
  for (const [pair, branch] of Object.entries(area.branches)) {
    const state = finishOpening(item => {
      if (item.topic === branch) return 'yes';
      if (![area.base, area.paired].includes(item.topic)) return 'unsure';
      if (pair === 'open') return 'yes';
      return support(item, pair[item.topic === area.base ? 0 : 1]);
    });
    assert(planPressure(state).includes(branch), branch);
  }
}
const jointRecords = new Map();
for (const link of links) {
  const pair = link.pair.map(id => byCase.get(id));
  const topic = pair[0].topic;
  let state = event(event(newSurvey('proposition'), 'report'), 'report');
  state = event(state, 'verify', { mode: 'all' });
  while (state.phase === 'verify' && pair.some(item => !state.answers[item.id])) {
    const item = byCase.get(currentPrompt(state).id);
    const target = pair.find(row => row.topic === item.topic);
    state = choose(state, target ? support(item, target.side) : 'unsure');
  }
  state = event(event(state, 'report'), 'pressure', { topic });
  assert.equal(linkedCase(state.rounds[topic]), link);
  const missing = choose(choose(state, 'unsure'), 'facts');
  const criteria = currentPrompt(missing);
  assert.deepEqual([criteria.options.first, criteria.options.second], link.criteria);
  assert.equal(choose(missing, 'first').phase, 'result');
  for (const choice of ['a', 'b']) {
    let next = choose(state, choice);
    assert.equal(surveyExcerpt(next, topic).answers.at(-1).label, link[choice]);
    checkRestore(next);
    if (link.swap) {
      assert.equal(currentPrompt(next).kind, 'swap');
      assert.equal(linkOutcome(next.rounds[topic]), null);
      const other = choose(next, choice === 'a' ? 'b' : 'a');
      assert.equal(currentPrompt(other).kind, 'difference');
      assert.equal(currentPrompt(other).options.condition, link.swap.condition);
      assert.equal(linkOutcome(other.rounds[topic]).limited, 'migration');
      assert.equal(inferenceBlocked(other, byTopic.get('migration')), true);
      checkRestore(other);
      jointRecords.set('swap-different-' + choice, surveyExcerpt(choose(other, 'condition'), topic));
      next = choose(next, choice);
      assert.equal(inferenceBlocked(next, byTopic.get('migration')), false);
      assert.equal(inferenceBlocked(next, byTopic.get('housing')), choice === 'b');
      checkRestore(next);
    }
    assert.equal(currentPrompt(next).kind, link.authority ? 'authority' : 'comparison');
    assert.equal(linkOutcome(next.rounds[topic]).limited, link.limited[choice]);
    if (link.authority) {
      next = choose(next, 'plural');
      const { options } = currentPrompt(next);
      assert(options.decision && options.policy);
      assert.doesNotMatch(options.equal, /只好选一个/);
    }
    assert.equal(currentPrompt(next).kind, 'comparison');
    const common = choose(next, 'explore');
    assert.equal(currentPrompt(common).scene, link.common);
    const end = choose(common, 'guides');
    assert.equal(end.phase, 'result');
    for (const item of pair) {
      assert.equal(inferenceBlocked(end, byTopic.get(item.topic)), link.limited[choice] === item.topic, link.pair.join('/'));
    }
    checkRestore(end);
    jointRecords.set(link.pair.join('/') + choice, surveyExcerpt(end, topic));
  }
}
for (const { name, core, probe, reason, prerequisite, confirmation } of schools) {
  const respond = item => item.id === prerequisite ? 'yes' : core[item.topic] ? support(item, core[item.topic]) : 'unsure';
  let state = finishOpening(respond);
  for (const topic of Object.keys(core)) assert(byTopic.get(topic).openingCases.slice(0, 2).every(item => state.answers[item.id]), name + ' ' + topic);
  if (probe) {
    state = event(state, 'pressure', { topic: probes[probe[0]].topic });
    assert.equal(currentPrompt(state).kind, probe[0], name);
    state = choose(state, probe[1]);
  }
  if (reason) {
    assert.notEqual(profile(state).headline, name);
    state = event(state, 'pressure', { topic: reason.topic });
    assert.equal(currentPrompt(state).kind, 'reason');
    state = choose(state, reason.choice);
    assert.equal(currentPrompt(state).kind, reason.test);
    assert.notEqual(profile(state).headline, name);
    assert.notEqual(profile(choose(state, oppose(reason.answer))).headline, name);
    state = choose(state, reason.answer);
  }
  if (confirmation) state = choose(state, confirmation);
  const { match } = profile(state);
  assert.equal(match?.name, name);
  assert(match.agreement[0].evidence.length >= 2, name);
  checkRestore(state);
}
const starts = ['yes', 'no', 'unsure'].map(choice => currentPrompt(choose(newSurvey('proposition'), choice)).id);
assert.deepEqual(starts, ['speech.1', 'local.1', 'income.1']);
const stable = finishOpening(liberal);
const empty = finishOpening(() => 'unsure');
const mixed = finishOpening(() => 'yes');
const refused = finishOpening(() => 'no');
const opposite = finishOpening(conservative);
const varied = finishOpening(item => byTopic.get(item.topic).openingCases[1] === item ? 'unsure' : liberal(item));
const electives = [stable, opposite, mixed, route(surveyAreas.map(a => a.base)), route(surveyAreas.map(a => a.paired))];
const visited = new Set(electives.flatMap(s => s.initialIds.map(id => byCase.get(id).topic)));
assert.equal(visited.size, topics.length);
for (const sample of [...electives, empty, refused, varied]) {
  checkRestore(sample);
  assert.equal(new Set(sample.initialIds).size, sample.initialIds.length);
  const first = sample.initialIds.slice(0, primaryTopics.length).map(id => byCase.get(id).topic);
  assert.deepEqual(new Set(first), new Set(primaryTopics.map(topic => topic.id)));
  const pass = sample.initialIds.slice(0, topics.length);
  assert.deepEqual(new Set(pass), new Set(topics.map(topic => topic.cases[0].id)));
  for (const { openingCases } of topics) assert(openingCases.slice(0, 2).every(item => sample.initialIds.includes(item.id)));
}
assert.equal(stable.initialIds.length, topics.length * 2);
assert.equal(mixed.initialIds.length, topics.length * 3);
assert.equal(empty.initialIds.length, topics.length * 2);
assert.deepEqual(progress(stable).inferred.map(item => item.id), inferableIds(stable.answers));
for (const id of ['world.4', 'world.8', 'referendum.6', 'term.4']) assert.equal(predict(stable, byCase.get(id)), null);
assert.equal(progress(stable).covered, topics.length);
assert.equal(progress(empty).covered, topics.length);
assert.equal(progress(empty).compared, 0);
assert.equal(progress(empty).inferred.length, 0);
for (const sample of [empty, refused, mixed]) assert.equal(profile(sample).match, null);
assert(reportGroups(stable, true).filter(group => group.rows.length).every(group => group.status === 'aligned'));
assert.equal(planPressure(stable).length, 6);
assert.equal(pressureKeys(stable).filter(key => key.endsWith('/inquiry')).length, 2);
assert(planPressure(stable).some(id => !primaryTopics.includes(byTopic.get(id))));
assert.equal(planPressure(mixed).length, 5);
assert(pressureKeys(mixed).every(key => key.endsWith('/inquiry')));
assert(!surveyText(stable).includes('社会民主主义'));
assert.equal(profile(stable).overall, null);
assert.equal(profile(stable).match, null);
assert.equal(profile(stable).fields.find(field => field.id === 'government').match.name, '联邦主义');
const environment = profile(stable).fields.find(field => field.id === 'future');
assert.equal(environment.match, null);
assert.deepEqual(new Set(environment.references.map(item => item.name)), new Set(['生态主义', '风险预防原则', '污染者付费原则', '数字权利']));
const continued = choose(event(stable, 'edit', { id: 'power.1' }), 'yes');
assert(openingPlan(continued).next);
assert.equal(continued.initialIds.length, stable.initialIds.length);
checkRestore(continued);
const previousFormat = saved(stable);
delete previousFormat.initialIds;
assert.deepEqual(restoreSurvey(previousFormat).answers, stable.answers);
let survey = event(stable, 'verify', { mode: 'blind' });
const lock = saved(survey.check.lock);
assert.equal(lock.basis.length, 2);
assert(lock.basis.every(row => survey.answers[row.id].choice === row.choice));
assert.equal(survey.answers[lock.id], undefined);
assert(!surveyText(survey).includes(byCase.get(lock.id).statement));
checkRestore(survey);
assert.equal(event(survey, 'submit', { id: lock.id, choice: 'own', note: ' ' }), survey);
assert.equal(event(survey, 'submit', { id: lock.id, choice: 'yes', note: '1'.repeat(1001) }), survey);
assert.equal(event(survey, 'submit', { id: 'other', choice: 'yes', note: '' }), survey);
assert.equal(event(survey, 'submit', { id: lock.id, choice: 'toString', note: '' }), survey);
const afterChallenge = progress(stable).inferred.filter(item => item.topic !== byCase.get(lock.id).topic).length;
survey = choose(survey, oppose(lock.expected));
assert.equal(survey.phase, 'reveal');
checkRestore(survey);
assert(discrepancy(survey.attempts[0]));
assert.deepEqual(survey.attempts[0], { ...lock, answer: { choice: oppose(lock.expected), note: '' } });
assert.equal(progress(survey).inferred.length, afterChallenge);
assert.equal(reportGroups(survey, false).find(g => g.topic.id === byCase.get(lock.id).topic).status, 'varied');
survey = event(survey, 'next', { correction: 'grouping', note: '我区分具体风险和一般风险。', stop: true });
assert.equal(survey.phase, 'result');
assert(surveyText(survey).includes('我区分具体风险和一般风险。'));
const challengedTopic = byCase.get(lock.id).topic;
const objection = { topic: challengedTopic, challenge: true };
const critiqueKey = challengedTopic + '/critique';
const originalCritique = event(event(survey, 'initial'), 'pressure', objection);
const fullCritique = event(survey, 'pressure', objection);
assert.deepEqual(originalCritique.rounds[critiqueKey].refs, lock.basis.map(row => row.id));
assert.deepEqual(fullCritique.rounds[critiqueKey].refs, [...originalCritique.rounds[critiqueKey].refs, lock.id]);
assert.equal(surveyExcerpt(originalCritique, critiqueKey).answers.length, lock.basis.length);
assert.equal(surveyExcerpt(choose(originalCritique, 'qualify'), critiqueKey).answers.length, lock.basis.length + 1);
checkRestore(originalCritique);
checkRestore(fullCritique);
const originalAttempt = saved(survey.attempts[0]);
survey = choose(event(survey, 'edit', { id: lock.id }), lock.expected);
assert.deepEqual(survey.attempts[0], originalAttempt);
assert.equal(progress(survey).inferred.length, afterChallenge);
assert(surveyText(survey).includes('后来修改过回答'));
checkRestore(survey);

const verify = event(stable, 'verify', { mode: 'blind' });
const unsure = choose(verify, 'unsure');
assert(!discrepancy(unsure.attempts[0]));
assert.equal(progress(unsure).inferred.length, afterChallenge);
assert.equal(event(verify, 'submit', { id: lock.id, choice: 'skip', note: '' }), verify);
assert.equal(event(verify, 'submit', { id: lock.id, choice: 'own', note: '看身份' }), verify);
assert.equal(event(verify, 'submit', { id: lock.id, choice: 'yes', note: '理由' }), verify);

const checked = supplement(stable, 'all', item => item.id === lock.id ? oppose(lock.expected) : liberal(item));
assert.equal(progress(checked).direct.length, cases.length);
assert.equal(progress(checked).missing.length, 0);
assert.deepEqual(checked.attempts, expectedSupplement(stable, checked));
assert.deepEqual(checked.attempts.filter(row => row.id.startsWith('platform.')).map(row => row.id), ['platform.6', 'platform.8']);
assert.equal(checked.attempts.filter(discrepancy).length, 1);
const sameTopic = checked.attempts.filter(item => byCase.get(item.id).topic === byCase.get(lock.id).topic);
assert.equal(sameTopic.at(-1).id, lock.id);
assert(sameTopic.slice(0, -1).every(item => !discrepancy(item)));
assert.equal(reportGroups(checked, true).flatMap(group => group.rows).length, stable.initialIds.length);
assert.equal(surveyExcerpt(checked, 'privacy').answers.length, byTopic.get('privacy').cases.length);
const needs = supplement(stable, 'needs', liberal);
const remaining = inferableIds(needs.answers);
assert.deepEqual(progress(needs).inferred.map(item => item.id), remaining);
assert.equal(progress(needs).direct.length, cases.length - remaining.length);
assert.equal(needs.attempts.length, 0);
assert.equal(profile(needs).headline, profile(event(needs, 'report')).headline);
let partial = newSurvey('proposition');
for (let i = 0; i < 16; i++) partial = choose(partial, liberal(byCase.get(currentPrompt(partial).id)));
partial = event(partial, 'report');
assert.equal(partial.phase, 'initial');
assert.equal(event(partial, 'opening').phase, 'opening');
const split = finishOpening(item => support(item, item.topic === 'power' ? 'b' : 'a'));
assert.equal(reportGroups(split, true)[0].direction, '政府可不经选举留任');
assert.equal(reportGroups(split, true)[1].direction, '保障公开表达');
const power = event(split, 'pressure', { topic: 'power' });
assert.equal(currentPrompt(power).kind, 'mandate');
const constrained = choose(power, 'no');
assert.equal(currentPrompt(constrained).kind, 'difference');
assert.equal(profile(constrained).headline, '开明专制');
assert.equal(profile(constrained).match.limits[0].text, '政府若禁止公开批评，我就不支持它免于定期改选');
assert.match(currentPrompt(constrained).options.condition, /公开批评政府/);
assert.equal(currentPrompt(constrained).options.incomparable, undefined);
assert.equal(choose(constrained, 'condition').phase, 'result');
assert.notEqual(profile(choose(constrained, 'revise')).headline, '开明专制');
assert.equal(profile(choose(power, 'yes')).headline, '技术官僚主义');
assert.equal(constrained.answers['power.1'].choice, 'yes');
assert.equal(predict(constrained, byCase.get('power.4')), null);
const marketWorker = event(route(['market', 'planning']), 'pressure');
assert.notEqual(profile(choose(marketWorker, 'yes')).headline, '市场社会主义');
assert.equal(profile(choose(choose(marketWorker, 'yes'), 'required')).headline, '市场社会主义');
assert.equal(profile(choose(marketWorker, 'no')).headline, '社会民主主义');
const authority = event(route(['power', 'speech']), 'pressure');
assert.equal(profile(choose(authority, 'yes')).headline, '威权主义');
assert.equal(profile(choose(authority, 'no')).headline, '开明专制');
const ownership = event(stable, 'pressure', { topic: 'labour' });
assert.equal(currentPrompt(ownership).kind, 'ownership');
assert.notEqual(profile(choose(ownership, 'yes')).headline, '民主社会主义');
assert.equal(profile(choose(choose(ownership, 'yes'), 'required')).headline, '民主社会主义');
assert.equal(profile(choose(ownership, 'no')).headline, '社会民主主义');
const agenda = event(stable, 'pressure');
const subsequent = choose(choose(agenda, 'yes'), 'required');
assert.equal(subsequent.run.index, 1);
const back = event(subsequent, 'editRound', { key: agenda.run.keys[0], index: 1 });
const revised = choose(back, 'personal');
assert.deepEqual(revised.run, subsequent.run);
assert.equal(currentPrompt(revised).id, currentPrompt(subsequent).id);
checkRestore(revised);
const paused = event(revised, 'report');
const editing = choose(event(paused, 'editRound', { key: 'labour', index: 0 }), 'no');
assert.equal(currentPrompt(editing).kind, 'scope');
checkRestore(editing);
const finishedEdit = choose(restoreSurvey(saved(editing)), 'permission');
assert.equal(finishedEdit.phase, 'result');
assert.deepEqual(finishedEdit.run, subsequent.run);
const resumed = event(finishedEdit, 'pressure');
assert.equal(currentPrompt(resumed).id, currentPrompt(subsequent).id);
checkRestore(resumed);
const uncertainMandate = choose(choose(power, 'unsure'), 'facts');
assert.equal(currentPrompt(uncertainMandate).kind, 'boundary');
assert.equal(currentPrompt(uncertainMandate).options.second, probes.mandate.criteria[1]);
const question = event(choose(newSurvey('proposition'), 'yes'), 'report');
const single = currentPrompt(event(question, 'pressure', { topic: 'power', challenge: true }));
assert.match(single.scene, /这个回答/);
assert.equal(single.options.different, undefined);
assert.equal(restoreSurvey({ ...stable, version: '2.0.0' }), null);
const powerException = finishOpening(item => item.id === 'power.3' ? 'no' : support(item, item.topic === 'power' ? 'b' : 'a'));
assert(powerException.answers['sortition.1'] && powerException.answers['service.1']);

let conflict = event(stable, 'pressure', { topic: 'power' });
assert.equal(currentPrompt(conflict).kind, 'conflict');
assert.match(currentPrompt(conflict).scene, /禁止/);
assert.deepEqual(conflict.rounds.power.refs, ['power.2', 'speech.1']);
conflict = choose(conflict, 'a');
assert.equal(currentPrompt(conflict).kind, 'authority');
conflict = choose(conflict, 'right');
assert.equal(conflict.phase, 'result');
assert.equal(conflict.answers['speech.1'].choice, 'yes');
const court = choose(choose(event(stable, 'pressure', { topic: 'power' }), 'b'), 'right');
assert.equal(inferenceBlocked(court, byTopic.get('power')), false);
const after = choose(event(conflict, 'edit', { id: 'income.1' }), 'no');
assert.deepEqual(after.rounds, conflict.rounds);
assert.deepEqual(choose(event(after, 'edit', { id: 'speech.1' }), 'no').rounds, {});
checkRestore(after);

const written = choose(event(stable, 'pressure', { topic: 'income' }), 'own', '我只认同基本保障。');
assert.equal(written.rounds.income.trail.length, 1);
assert.equal(predict(written, byCase.get('income.4')), null);
assert.equal(surveyExcerpt(written, 'income').answers.at(-1).note, '我只认同基本保障。');
assert.equal(profile(written).headline, profile(stable).headline);
assert.equal(profile(written).reflection.entries[0].text, '“我只认同基本保障。”');
assert.equal(surveyText(written).split('我只认同基本保障。').length, 2);
assert(!surveyText(event(written, 'initial')).includes('我只认同基本保障。'));

assert.equal(progress(mixed).inferred.length, 0);
assert(reportGroups(mixed, true).every(group => group.status === 'varied' || group.status === 'conditional'));
const closed = choose(event(mixed, 'pressure', { topic: 'power' }), 'incomparable');
assert.equal(closed.phase, 'result');
assert.match(profile(closed).reflection.entries[0].text, /无法比较/);
assert.equal(reportGroups(closed, false)[0].status, 'open');
assert(!planPressure(closed).includes('power'));
const critique = choose(event(stable, 'pressure', { topic: 'income', challenge: true }), 'inference');
assert.equal(predict(critique, byCase.get('income.4')), null);
assert.equal(reportGroups(critique, false)[2].status, 'disputed');
assert.equal(reportGroups(critique, false)[2].direction, null);

const corrupt = saved(verify);
corrupt.check.lock.expected = oppose(lock.expected);
assert.equal(restoreSurvey(corrupt).check, null);
assert.equal(restoreSurvey(corrupt).phase, 'result');
const malformed = saved(conflict);
malformed.rounds.power.trail[0].choice = 'bad';
assert.deepEqual(restoreSurvey(malformed).rounds, {});
assert.equal(restoreSurvey(null), null);

const seeds = [
  needs, split, mixed, empty, opposite, refused, varied,
  finishOpening(item => item.index === 0 ? 'unsure' : liberal(item)),
];
const kinds = new Set();
const excerpts = new Map(jointRecords);
let examined = 0;
function explore(survey, key, depth) {
  const round = survey.rounds[key];
  const excerpt = surveyExcerpt(survey, key);
  const signature = round.start + '/' + round.trail.map(r => r.kind + ':' + r.choice).join('/');
  assert(depth <= 6, signature);
  if (!excerpts.has(signature)) excerpts.set(signature, excerpt);
  if (survey.phase === 'result') {
    examined++;
    assert(!['explore', 'plural', 'facts'].includes(round.trail.at(-1).choice), signature);
    checkRestore(survey);
    assert.doesNotMatch(surveyText(survey), /undefined|\[object Object\]/);
    if (!key.endsWith('/critique')) {
      const group = reportGroups(survey, false).find(g => g.topic.id === key);
      const summary = pressureSummary(group);
      if (group.trail.length) {
        assert(summary?.trim(), signature);
        assert.doesNotMatch(summary, /undefined|\[object Object\]/);
        const fact = group.trail.find(row => row.kind === 'fact' && ['yes', 'no'].includes(row.choice));
        if (fact) {
          assert(summary.includes(fact.scene), signature);
          assert(summary.includes(fact.options[fact.choice] + '「' + group.topic.action + '」'), signature);
        }
        const scope = group.trail.find(row => row.kind === 'scope' && ['permission', 'personal', 'open'].includes(row.choice));
        if (scope) assert(summary.includes(scope.options[scope.choice]), signature);
        const last = group.trail.at(-1);
        if (last.kind === 'shared' && ['guides', 'explains', 'reject', 'open'].includes(last.choice)) {
          assert(summary.includes(last.scene.replace(/。$/, '')), signature);
        }
      } else assert.equal(summary, null);
    }
    return;
  }
  const prompt = currentPrompt(survey);
  assert(prompt && prompt.question && prompt.topic === round.topic);
  kinds.add(prompt.kind);
  for (const choice of [...Object.keys(prompt.options), 'own', 'skip']) {
    const next = choose(survey, choice, choice === 'own' ? '我有自己的条件。' : '');
    if (['skip', 'incomparable', 'exception', 'independent', 'keep', 'equal', 'own'].includes(choice)) assert.equal(next.phase, 'result');
    explore(next, key, depth + 1);
  }
}
for (const seed of seeds) {
  for (const topic of topics) {
    assert.equal(evidence(seed, topic, false).topic, topic);
    if (!evidence(seed, topic, false).rows.length) continue;
    explore(event(seed, 'pressure', { topic: topic.id }), topic.id, 0);
    explore(event(seed, 'pressure', { topic: topic.id, challenge: true }), topic.id + '/critique', 0);
  }
}
assert(kinds.size >= 15);
const undecidedBank = supplement(empty, 'all', () => 'unsure');
for (const topic of topics) {
  const start = event(undecidedBank, 'pressure', { topic: topic.id });
  const missing = choose(start, 'facts');
  for (const [key, [label, scene]] of Object.entries(topic.missing)) {
    const name = topic.id + '/' + key;
    const fact = choose(missing, key);
    assert.equal(surveyExcerpt(fact, topic.id).answers.at(-1).label, label);
    assert.equal(currentPrompt(fact).scene, scene, name);
    excerpts.set(name, surveyExcerpt(fact, topic.id));
    excerpts.set(name + '/different', surveyExcerpt(choose(fact, 'different'), topic.id));
  }
}
excerpts.set('complete-topic', surveyExcerpt(checked, 'privacy'));
const result = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, 'public/skills/stance-interview/scripts')
from web_record import from_web
from routing import current
for line in sys.stdin.buffer:
    data = json.loads(line)
    try:
        state = from_web("trial", data)
        task = current(state)
        if data["answers"][-1]["choice"] == "skip":
            assert state["topics"][0]["quote"] != data["answers"][-1]["label"]
        if data["answers"][-1]["choice"] in {"skip", "keep", "independent", "incomparable", "exception", "equal"}:
            assert task["status"] == "complete"
    except Exception:
        print([(row["kind"], row["choice"]) for row in data["answers"]])
        raise
`], { input: [...excerpts.values()].map(row => JSON.stringify(row)).join('\n'), encoding: 'utf8' });
assert.equal(result.status, 0, result.stdout + result.stderr);
console.log(`Survey: ${examined} pressure paths, ${kinds.size} question types, ${excerpts.size} web-to-Skill paths and all ${cases.length} cases verified.`);
