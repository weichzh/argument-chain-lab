import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { runnerImport } from 'vite';
import openings from './fixtures/survey-openings.json' with { type: 'json' };
import currentOpenings from './fixtures/survey-openings-2.1.json' with { type: 'json' };
import { byCase, byTopic, inferenceBlocked, planPressure, predict, progress } from '../src/lib/surveyEvidence.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../src/lib/surveyState.js';
import { profile, reportGroups, surveyExcerpt, surveyText } from '../src/lib/surveyReport.js';
import { readingFindings } from '../src/lib/reportReading.js';
import { pressureSummary } from '../src/lib/surveySummary.js';

const { module: { default: SurveyReport } } = await runnerImport('./src/components/SurveyReport.jsx', { configFile: false });
const { module: { ReportReference } } = await runnerImport('./src/components/ReportReader.jsx', { configFile: false });
function referenceText(survey) {
  const position = profile(survey);
  const { rows } = readingFindings(position);
  const overview = renderToStaticMarkup(createElement(SurveyReport, { survey }));
  const basis = renderToStaticMarkup(createElement(ReportReference, { position, rows }));
  return (overview + basis).replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');
}
function answer(state, choice, note = '') {
  const { id } = currentPrompt(state);
  const next = reduceSurvey(state, { type: 'submit', id, choice, note });
  assert.notEqual(next, state, id + ' ' + choice);
  return next;
}
function replay(opening, version) {
  let state = restoreSurvey({ ...newSurvey('proposition'), version });
  for (const code of opening) state = answer(state, { Y: 'yes', N: 'no', '?': 'unsure' }[code]);
  assert.equal(state.phase, 'initial');
  return reduceSurvey(state, { type: 'report' });
}
const surveys = Object.fromEntries([
  ...Object.entries(openings).map(([key, data]) => [key, replay(data, '2.0.1')]),
  ...Object.entries(currentOpenings).map(([key, data]) => [key, replay(data, '2.1.0')]),
]);
function ask(state, topic, ...inputs) {
  let next = reduceSurvey(state, { type: 'pressure', topic });
  for (const row of inputs) next = Array.isArray(row) ? answer(next, ...row) : answer(next, row);
  assert.deepEqual(restoreSurvey(JSON.parse(JSON.stringify(next))), next);
  return next;
}
const { incomparable, self, workerVoice, cooperative, ecology, localAuthority, outcome, procedure } = surveys;
const undecided = ask(incomparable, 'power', 'b', 'plural', 'incomparable');
assert.match(referenceText(undecided), /演讲禁令.*无法比较/);
const finding = profile(undecided).match.limits[0];
assert(finding.evidence.some(row => row.statement.includes('市长高票连任') && row.answer.includes('撤销禁令')));
assert.doesNotMatch(finding.text, /执政者的去留/);
const comparison = ask(self, 'power', 'b', 'plural');
for (const choice of ['equal', 'incomparable', 'open']) {
  const noNote = answer(comparison, choice);
  const duplicate = answer(comparison, choice, currentPrompt(comparison).options[choice]);
  for (const topic of ['power', 'speech']) assert(inferenceBlocked(noNote, byTopic.get(topic)));
  assert.deepEqual(progress(duplicate).inferred, progress(noNote).inferred);
}
const annotate = answer(reduceSurvey(undecided, { type: 'editRound', key: 'power', index: 0 }), 'b', '我支持法院撤销这次禁令。');
assert.equal(annotate.phase, 'result');
assert.deepEqual(annotate.rounds.power.trail.slice(1), undecided.rounds.power.trail.slice(1));
assert.deepEqual(restoreSurvey(annotate), annotate);
assert.equal(referenceText(annotate), referenceText(undecided));
assert.equal(annotate.rounds.power.trail[0].note, '我支持法院撤销这次禁令。');
const press = ask(surveys.limitedExecutive, 'press', 'relevant');
for (const note of ['', '事实纠错和干预版面不同，关键在于是否干涉编辑独立。']) {
  const state = answer(press, 'second', note);
  assert.equal(state.rounds.press.start, 'parallel');
  assert.equal(reportGroups(state, false).find(g => g.topic.id === 'press').status, 'conditional');
}
const withHistory = ask(ask(surveys.elected, 'press', 'relevant', 'second'), 'justice', 'plural', 'explore', 'guides');
const changed = answer(reduceSurvey(withHistory, { type: 'edit', id: 'justice.6' }), 'yes');
assert.deepEqual(changed.rounds.press, withHistory.rounds.press);
assert.deepEqual(restoreSurvey(JSON.parse(JSON.stringify(changed))), changed);
assert(planPressure(changed).includes('justice'));
assert.deepEqual(ask(changed, 'justice').rounds.justice.refs, ['justice.1', 'justice.6']);
assert.match(surveyText(changed), /修改前的追问/);
assert(planPressure(ecology).some(key => ['climate', 'ecosystem'].includes(key)));
assert(planPressure(workerVoice).some(key => ['workplace', 'welfare'].includes(key)));
assert(planPressure(localAuthority).some(key => ['court', 'referendum'].includes(key)));
assert.equal(profile(ask(ecology, 'climate', 'principle', 'yes', 'required')).headline, '绿色政治');
assert.match(referenceText(ask(workerVoice, 'welfare', 'a', 'stronger')), /取暖|供暖/);
const conflict = ask(ask(ecology, 'power', 'b', 'right'), 'ecosystem', 'a', 'outcome');
assert.equal(profile(conflict).headline, '绿色政治');
assert.match(referenceText(conflict), /湿地/);
assert.match(referenceText(ask(surveys.performance, 'power', 'yes', 'required')), /禁止公开批评/);
assert.deepEqual(localAuthority, outcome);
const local = ask(localAuthority, 'court', 'b', 'right');
const specific = ask(outcome, 'court', 'a', 'outcome');
assert.match(referenceText(local), /市民.*决定权|决定权.*市民/);
assert.match(referenceText(specific), /只赞成.*取消.*限制/);
const civic = ask(ask(ask(localAuthority, 'labour', 'no', 'required'), 'court', 'b', 'right'), 'power', 'a', 'right');
const protection = ask(ask(ask(outcome, 'labour', 'no', 'required'), 'court', 'a', 'outcome'), 'power', 'b', 'outcome');
assert.match(referenceText(civic), /市长的决定权/);
assert.match(referenceText(protection), /只赞成.*撤销演讲禁令/);
const variants = ['right', 'outcome', 'open'].map(option => ask(self, 'power', 'b', option));
assert.equal(new Set(variants.map(state => profile(state).headline)).size, 1);
assert.equal(new Set(variants.map(referenceText)).size, 3);
assert.notEqual(profile(ask(cooperative, 'labour', 'yes', 'personal')).headline, '市场社会主义');
assert.notEqual(profile(ask(workerVoice, 'labour', 'yes', 'personal')).headline, '民主社会主义');
assert.equal(profile(ask(cooperative, 'labour', 'yes', 'required')).headline, '市场社会主义');
const exempt = ask(ask(surveys.voluntary, 'income', 'no', 'required'), 'power', 'b', 'right');
const tax = ask(ask(surveys.safetyNet, 'income', 'yes', 'condition'), 'power', 'b', 'right');
assert.equal(profile(exempt).headline, '自由意志主义');
assert.equal(profile(tax).headline, '古典自由主义');
assert.match(referenceText(exempt), /即使为保障基本生活，也不支持这次加税/);
assert.match(referenceText(tax), /为保障基本生活，支持向高收入家庭加税/);
assert.deepEqual(surveys.desert, surveys.deterrence);
const punishment = profile(ask(surveys.desert, 'justice', 'principle', 'no', 'required'));
const deterrence = profile(ask(surveys.deterrence, 'justice', 'outcome', 'yes', 'condition'));
assert.equal(punishment.fields.find(field => field.id === 'rights').match.name, '报应主义');
assert.equal(deterrence.fields.find(field => field.id === 'rights').match.name, '刑罚威慑论');
assert.equal(punishment.overall.name, '自由民主主义');
assert.equal(deterrence.overall.name, punishment.overall.name);
assert.match(referenceText(ask(procedure, 'court', 'principle', 'no', 'required')), /司法|审判|程序.*上/);
assert.match(referenceText(ask(procedure, 'court', 'principle', 'no', 'required')), /其他|其余/);
for (const [key, topic, condition, content] of [
  ['custom', 'trial', 'delay', /洪水.*截止日后/],
  ['desert', 'borders', 'shortage', /招不到|招不够/],
  ['deterrence', 'borders', 'quota', /限额.*调整|调整.*限额/],
]) {
  const state = ask(surveys[key], topic, 'facts');
  assert.equal(currentPrompt(state).kind, 'missing');
  const targeted = answer(state, condition);
  assert.match(currentPrompt(targeted).scene, content);
  assert.equal(currentPrompt(targeted).kind, 'fact');
  assert.deepEqual(restoreSurvey(targeted), targeted);
}
const planned = ask(surveys.planned, 'labour', 'yes', 'required');
const cooperativeMarket = ask(surveys.employeeOwnership, 'labour', 'yes', 'required');
const individualLoan = ask(surveys.employeeOwnership, 'labour', 'yes', 'personal');
const participation = ask(ask(surveys.workplaceVote, 'labour', 'no', 'required'), 'workplace', 'both', 'no', 'required');
assert.match(referenceText(planned), /民主社会主义.*公共基金控股.*统筹生产/);
assert.match(referenceText(cooperativeMarket), /市场社会主义.*职工合作社控股.*自主决定投资/);
assert.doesNotMatch(referenceText(individualLoan), /民主社会主义|市场社会主义/);
assert.match(referenceText(participation), /社会市场经济.*职工参与/);
const secular = ask(ask(surveys.secularTradition, 'culture', 'yes', 'required'), 'workplace', 'both', 'no', 'required');
const traditional = ask(ask(surveys.nationalTradition, 'culture', 'yes', 'required'), 'local', 'both', 'yes', 'required');
assert.match(referenceText(secular), /自由保守主义.*政教分离.*公共保障.*书面指定/);
assert.match(referenceText(traditional), /民族保守主义.*宗教仪式.*本国公民/);
const reviseReligion = answer(reduceSurvey(secular, { type: 'edit', id: 'religion.1' }), 'unsure');
assert.doesNotMatch(referenceText(reviseReligion), /政教分离|信仰上保持中立/);
const guard = ask(surveys.oversight, 'power', 'no', 'condition');
assert.match(referenceText(guard), /开明专制.*法院审查.*禁止公开批评/);
const green = ask(ask(surveys.habitat, 'ecosystem', 'a', 'plural', 'policy'), 'climate', 'both', 'yes', 'required');
assert.match(referenceText(green), /绿色政治.*关矿减排.*保留湿地/);
assert.doesNotMatch(referenceText(green), /社会公平|地方参与|居民.*表决/);
const justTransition = ask(surveys.livelihood, 'labour', 'yes', 'required');
assert.match(referenceText(justTransition), /公众持股.*推迟禁捕/);
const pressFreedom = ask(surveys.pressFreedom, 'press', 'relevant', 'second');
assert.match(referenceText(pressFreedom), /已明确表态.*新闻版面由编辑部决定/);
assert.doesNotMatch(referenceText(pressFreedom), /政务公开/);
const refuse = ask(surveys.associations, 'court', ['reject', '我希望受影响的人重新协商']);
const multiple = ask(refuse, 'local', 'both', 'reject');
assert.match(referenceText(multiple), /原话.*受影响的人重新协商/);
assert.doesNotMatch(referenceText(multiple), /无政府主义|自由民主主义/);
const dissent = ask(surveys.associations, 'court', 'consent', 'voluntary');
assert.notEqual(profile(dissent).headline, '无政府主义');
const voluntary = answer(dissent, 'yes');
assert.match(referenceText(voluntary), /无政府主义.*取代政府.*下游.*缺水/);
assert.equal(profile(answer(dissent, 'no')).headline === '无政府主义', false);
const { floor, libertyAndAid, workersCouncil, communes, trustee, civilResistance, publicOrder, habitatAndLivelihood } = surveys;
const noPrinciple = ask(floor, 'trial', 'undecided');
assert.equal(noPrinciple.phase, 'result');
assert.equal(noPrinciple.rounds.trial.trail.length, 1);
assert(inferenceBlocked(noPrinciple, byTopic.get('trial')));
const equalRights = ask(libertyAndAid, 'power', 'b', 'right');
assert.match(referenceText(equalRights), /自由民主主义.*集会自由.*取暖费.*取舍.*法院的决定权/);
assert.doesNotMatch(referenceText(answer(reduceSurvey(equalRights, { type: 'edit', id: 'income.1' }), 'unsure')), /课外活动费/);
const workerPower = ask(ask(workersCouncil, 'labour', 'yes', 'required'), 'power', 'consent', 'delegates');
assert.match(referenceText(workerPower), /民主社会主义.*随时撤换代表/);
const qualifiedPower = ask(workersCouncil, 'power', 'consent', ['limited', '我主张工人委员会可以承担公共职能']);
assert.match(referenceText(qualifiedPower), /原话.*工人委员会/);
const common = ask(communes, 'power', 'consent', 'voluntary', 'yes');
assert.equal(currentPrompt(common).kind, 'production');
assert.equal(profile(common).headline, '无政府主义');
const shared = answer(common, 'commons');
const water = ask(communes, 'power', 'consent', 'voluntary', 'unsure');
const missingWater = answer(water, 'facts');
assert.match(currentPrompt(missingWater).options.first, /下游.*饮用水源/);
const waterRule = answer(answer(water, 'plural'), 'explore');
assert.match(currentPrompt(waterRule).scene, /上下游居民.*饮用水/);
const acceptedWater = answer(waterRule, 'guides');
assert.equal(acceptedWater.phase, 'result');
assert.equal(acceptedWater.rounds.power.trail.length, 6);
assert.deepEqual(restoreSurvey(acceptedWater), acceptedWater);
assert.equal(predict(communes, byCase.get('referendum.3')), null);
assert.equal(predict(shared, byCase.get('referendum.3')), null);
assert(predict(communes, byCase.get('federal.3')));
assert.equal(predict(shared, byCase.get('federal.3')), null);
assert.match(referenceText(shared), /无政府共产主义.*按需要分配.*坚持.*下游/);
assert.equal(surveyExcerpt(shared, 'power').subject, '自治组织的生产与分配');
const privateMarkets = answer(reduceSurvey(shared, { type: 'editRound', key: 'power', index: 3 }), 'private');
assert.match(referenceText(privateMarkets), /无政府资本主义.*私人产权/);
assert.doesNotMatch(referenceText(privateMarkets), /按需要分配/);
for (const choice of ['diverse', 'open', 'reject', 'skip']) assert.equal(profile(answer(common, choice)).headline, '无政府主义');
const repeated = ask(ask(shared, 'religion', 'consent'), 'court', 'consent');
assert.equal(repeated.phase, 'result');
assert.equal(Object.values(repeated.rounds).flatMap(r => r.trail).filter(r => r.kind === 'cooperation').length, 1);
const rejectEarlier = answer(reduceSurvey(repeated, { type: 'editRound', key: 'power', index: 0 }), 'reject');
assert.doesNotMatch(referenceText(rejectEarlier), /无政府/);
assert.equal(currentPrompt(ask(rejectEarlier, 'court')).kind, 'association');
assert(planPressure(trustee).includes('referendum'));
assert.match(referenceText(ask(trustee, 'referendum', 'principle', 'no', 'required')), /传统保守主义.*自主定薪/);
assert.notEqual(profile(ask(trustee, 'referendum', 'outcome', 'no', 'other')).headline, '传统保守主义');
assert.match(referenceText(ask(publicOrder, 'culture', 'yes', 'required')), /定期选举.*广场集会须先获批/);
assert.equal(planPressure(civilResistance)[0], 'disobedience');
const resistance = ask(civilResistance, 'disobedience', 'yes');
assert.equal(currentPrompt(resistance).kind, 'motive');
assert.match(referenceText(answer(resistance, 'nonviolence')), /公民抵抗.*非暴力主义.*地方自治.*坚持.*强迁/);
for (const choice of ['personal', 'risk', 'neitherMotive', 'open', 'skip']) {
  assert.notEqual(profile(answer(resistance, choice)).headline, '非暴力主义');
}
assert(planPressure(habitatAndLivelihood).includes('climate'));
const greenJobs = ask(habitatAndLivelihood, 'climate', 'outcome', 'yes', 'condition');
assert.match(referenceText(greenJobs), /环境保护主义.*保留湿地.*条件.*全额工资补偿.*五年后有新岗位/);
assert.doesNotMatch(profile(greenJobs).match.agreement[0].text, /推迟禁捕/);
const fishing = profile(greenJobs).match.limits.find(entry => entry.text.includes('推迟禁捕'));
assert.equal(fishing.label, '取舍');
assert.deepEqual(fishing.evidence.map(row => row.id), ['climate.2']);
const fishingReport = referenceText(greenJobs);
assert.doesNotMatch(fishingReport, /社会公平/);
assert.equal(fishingReport.match(/联邦主义/g)?.length, 1);
assert.equal(profile(greenJobs).fields.find(row => row.id === 'government').match.name, '联邦主义');
assert.equal(profile(greenJobs).overall, null);
for (const id of ['records.3', 'records.4', 'records.6', 'records.7']) assert.equal(predict(surveys.audit, byCase.get(id)), null);
assert.equal(predict(surveys.audit, byCase.get('records.8')).expected, 'yes');
let peace = newSurvey('proposition');
while (peace.phase === 'opening') {
  const { id } = currentPrompt(peace);
  const item = byCase.get(id);
  const supplied = surveys.nonviolence.answers[id]?.choice;
  const military = ['peace', 'conscription'].includes(item.topic);
  peace = answer(peace, supplied || (military ? item.side === 'a' ? 'yes' : 'no' : 'unsure'));
}
for (const topic of ['peace', 'conscription', 'disobedience', 'alliance', 'aid']) {
  for (const item of byTopic.get(topic).openingCases.slice(0, 2)) assert(peace.answers[item.id], item.id);
}
assert(planPressure(peace).includes('peace'));
assert.notEqual(profile(peace).headline, '和平主义');
const defend = ask(peace, 'peace', 'yes', 'condition');
assert.notEqual(profile(defend).headline, '和平主义');
assert(inferenceBlocked(defend, byTopic.get('peace')));
assert.notEqual(profile(ask(peace, 'peace', 'no', 'personal')).headline, '和平主义');
const confirmedPeace = ask(peace, 'peace', 'no', 'required');
assert.match(referenceText(confirmedPeace), /和平主义.*反对强制服役.*村民正遭袭/);
const voluntaryService = restoreSurvey({ ...confirmedPeace, answers: { ...confirmedPeace.answers, 'conscription.2': { choice: 'yes', note: '' } } });
assert.match(referenceText(voluntaryService), /和平主义.*自愿服役.*村民正遭袭/);
const { negotiation, neutralLoan, professionalAdvice, publicCeremony, criticism, compensation, noConscription, partialFreedom } = surveys;
assert(planPressure(professionalAdvice).includes('referendum'));
assert(planPressure(compensation).includes('climate'));
assert.equal(predict(criticism, byCase.get('platform.3')), null);
const caseNote = '公共规则由受影响的人协商，我不把这个决定交给多数表决。';
const refusal = ask(ask(ask(negotiation, 'court', ['reject', caseNote]), 'income', 'reject'), 'local', 'both', 'no', 'condition');
assert.match(referenceText(refusal), /地方自治.*教育委员会.*原话.*受影响的人协商/);
const neutral = ask(ask(neutralLoan, 'labour', 'no', 'required'), 'workplace', 'principle', 'no', 'required');
assert.match(referenceText(neutral), /社会市场经济.*不支持政府为这次职工收购提供低息贷款/);
assert.match(currentPrompt(ask(neutralLoan, 'access', 'relevant')).options.factor, /分批改造.*新建/);
assert.match(currentPrompt(ask(publicCeremony, 'property', 'relevant')).options.factor, /公共安全.*日常便利/);
const advice = ask(professionalAdvice, 'referendum', 'technical');
assert.match(currentPrompt(advice).scene, /交通.*造价.*长期运营/);
const advised = answer(answer(advice, 'yes'), 'condition');
assert.match(referenceText(advised), /专业评估确认交通影响和成本都相近/);
assert.doesNotMatch(referenceText(advised), /专家治国|技术官僚主义/);
const renewal = ask(neutralLoan, 'workplace', 'principle', 'unsure', 'facts');
assert.match(currentPrompt(renewal).scene, /续租/);
assert.match(currentPrompt(renewal).options.impact, /损失/);
assert.match(currentPrompt(renewal).options.avoid, /延长续租期限/);
const delay = ask(professionalAdvice, 'reparations', 'principle', 'unsure', 'facts');
assert.match(currentPrompt(delay).options.impact, /基本用水/);
assert.match(currentPrompt(delay).options.avoid, /分期补偿/);
const work = ask(compensation, 'climate', 'outcome', 'yes');
assert.notEqual(profile(work).headline, '公正转型');
assert.match(referenceText(answer(work, 'condition')), /就业与减排.*公正转型.*矿工.*全额工资补偿.*五年后有新岗位/);
for (const decision of ['exception', 'open', 'reject', 'revise', 'skip']) assert.notEqual(profile(answer(work, decision)).headline, '公正转型');
const withoutForce = ask(ask(noConscription, 'peace', 'no', 'required'), 'conscription', 'reject');
assert.match(referenceText(withoutForce), /和平主义.*反对强制服役/);
assert.doesNotMatch(referenceText(withoutForce), /主张自愿服役/);
const qualifier = '即便现在关矿，也必须同时保障矿工转岗期间的生活。';
const stopMining = ask(habitatAndLivelihood, 'climate', 'both', ['yes', qualifier], 'condition');
assert(!referenceText(stopMining).includes(qualifier));
assert(surveyText(stopMining).includes(qualifier));
assert.equal(profile(stopMining).headline, profile(ask(habitatAndLivelihood, 'climate', 'both', 'yes', 'condition')).headline);
assert.match(referenceText(ask(trustee, 'referendum', 'both', 'no', 'required')), /传统保守主义.*代议制/);
let freedom = ask(partialFreedom, 'speech', 'yes', 'required');
for (const [id, choice] of [['power.4', 'yes'], ['term.4', 'unsure'], ['court.8', 'unsure']]) {
  freedom = restoreSurvey({ ...freedom, answers: { ...freedom.answers, [id]: { choice, note: '' } } });
  assert.equal(profile(freedom).headline, '自由民主主义');
}
assert.equal(predict(freedom, byCase.get('court.4')), null);
const { mutualArbitration, civilDefense, editorialFreedom, publicSafety, incomeInsurance, communityConditions, protectCivilians, pluralValues } = surveys;
const summary = (state, id) => pressureSummary(reportGroups(state, false).find(group => group.topic.id === id));
const previousLock = {
  id: 'integration.6', expected: 'yes', rule: 'proposition-v2',
  basis: [{ id: 'integration.1', choice: 'yes' }, { id: 'integration.2', choice: 'no' }],
};
const oldCheck = { ids: ['conscription.7', 'integration.6', 'punishment.8'], index: 1, mode: 'blind', lock: previousLock };
assert.equal(restoreSurvey({ ...pluralValues, phase: 'verify', check: oldCheck }).check, null);
const exhibition = { choice: 'no', note: '' };
const priorAnswer = restoreSurvey({
  ...pluralValues, phase: 'reveal', check: oldCheck, attempts: [{ ...previousLock, answer: exhibition }],
  answers: { ...pluralValues.answers, 'integration.6': exhibition },
});
assert.deepEqual(priorAnswer.check, oldCheck);
assert.deepEqual(priorAnswer.attempts, [{ ...previousLock, answer: exhibition }]);
assert.match(surveyText(priorAnswer), /这次猜错了[\s\S]*文物巡回展/);
assert.deepEqual(restoreSurvey(priorAnswer), priorAnswer);
for (const state of [mutualArbitration, publicSafety]) {
  assert.equal(predict(state, byCase.get('alliance.3')), null);
  assert.equal(predict(state, byCase.get('alliance.8')), null);
}
for (const [state, disputed, comparable] of [
  [editorialFreedom, 'disobedience.8', 'disobedience.4'],
  [incomeInsurance, 'asylum.8', 'housing.3'],
  [incomeInsurance, 'referendum.4', 'court.3'],
  [pluralValues, 'integration.6', 'integration.7'],
  [pluralValues, 'workplace.3', 'workplace.8'],
]) {
  assert.equal(predict(state, byCase.get(disputed)), null);
  assert(predict(state, byCase.get(comparable)));
}
for (const id of ['asylum.5', 'referendum.3']) assert.equal(predict(incomeInsurance, byCase.get(id)), null);
for (const choice of ['permission', 'personal', 'open', 'skip']) {
  assert.notEqual(profile(ask(workersCouncil, 'labour', 'yes', choice)).headline, '民主社会主义');
  assert.notEqual(profile(ask(cooperative, 'labour', 'yes', choice)).headline, '市场社会主义');
}
for (const choice of ['required', 'permission']) {
  const mixedLoan = ask(communityConditions, 'labour', 'yes', choice);
  assert.doesNotMatch(referenceText(mixedLoan), /民主社会主义|市场社会主义|保留 由私人持有/);
}
const neutralFinancing = ask(ask(protectCivilians, 'labour', 'yes', 'permission'), 'workplace', 'both', 'no', 'required');
assert.match(referenceText(neutralFinancing), /社会市场经济.*支持政府用低息贷款.*也能接受其他安排/);
assert.match(summary(neutralFinancing, 'labour'), /支持政府用低息贷款.*也能接受其他做法/);
const termNote = '长期连任容易让权力集中在个人手里。';
const oversight = ask(mutualArbitration, 'term');
assert.match(currentPrompt(oversight).options.alternative, /长期连任.*监督/);
assert.match(currentPrompt(answer(oversight, 'alternative')).scene, /独立审计.*罢免/);
const term = ask(mutualArbitration, 'term', ['neither', termNote]);
assert.equal(Object.keys(currentPrompt(term).options)[0], 'keep');
assert.match(currentPrompt(term).options.factor, /权力过度集中/);
const kept = answer(term, 'keep');
assert.equal(kept.phase, 'result');
assert(summary(kept, 'term').includes(termNote));
const erase = answer(reduceSurvey(kept, { type: 'editRound', key: 'term', index: 0 }), 'neither');
assert.deepEqual(restoreSurvey(erase), erase);
assert(!summary(erase, 'term').includes(termNote));
const civil = ask(civilDefense, 'disobedience', 'yes', 'nonviolence');
assert.match(referenceText(civil), /公民抵抗.*非暴力主义.*允许自卫/);
assert.doesNotMatch(referenceText(answer(reduceSurvey(civil, { type: 'edit', id: 'peace.2' }), 'unsure')), /允许自卫/);
const editor = ask(ask(ask(editorialFreedom, 'ecosystem', 'a', 'plural', 'policy'), 'speech', 'yes', 'required'), 'press', 'relevant', 'factor');
assert.match(referenceText(editor), /自由民主主义.*事实有误.*版面由编辑部决定/);
assert.doesNotMatch(referenceText(answer(reduceSurvey(editor, { type: 'edit', id: 'press.1' }), 'unsure')), /事实有误/);
const taxNote = '支持为基本生活保障加税。';
const localTax = ask(publicSafety, 'income', ['yes', taxNote], 'condition');
assert.match(referenceText(localTax), /联邦主义/);
assert(!referenceText(localTax).includes(taxNote));
assert(summary(localTax, 'income').includes(taxNote));
const contractNote = '无论我能多拿多少钱，个人都可以选择单独协商。';
const contract = ask(localTax, 'labour', ['no', contractNote], 'required');
assert.equal(profile(contract).headline, '经济自由主义');
assert(!referenceText(contract).includes(contractNote));
assert.match(referenceText(contract), /经济自由主义.*市场竞争和自愿契约/);
assert.match(summary(contract, 'labour'), /自己能单独谈到更高工资.*\n.*无论我能多拿多少钱/);
assert(surveyText(contract).includes(contractNote));
assert.match(profile(contract).match.limits[0].text, /保障基本生活.*加税/);
assert(!referenceText(contract).includes(taxNote));
assert.equal(referenceText(ask(localTax, 'labour', 'no', 'required')), referenceText(contract));
const risk = ask(localTax, 'assembly', 'relevant', 'additional');
assert.match(summary(risk, 'assembly'), /集会规模.*冲突/);
assert.match(surveyText(risk), /集会规模.*冲突/);
const safety = '小型集会无需许可，有明显冲突风险时才应当审批。';
const scheduling = '还需要协调同一场地的使用时间。';
const detailed = ask(publicSafety, 'assembly', ['relevant', safety], ['first', scheduling]);
assert(summary(detailed, 'assembly').includes(safety));
assert(!summary(detailed, 'assembly').includes(scheduling));
assert(surveyText(detailed).includes(scheduling));
assert(summary(detailed, 'assembly').indexOf(safety) < summary(detailed, 'assembly').indexOf('考虑的条件'));
const uncertainResistance = ask(pluralValues, 'disobedience', 'unsure', ['facts', '强迁程序是否合法？'], 'keep');
assert.match(summary(uncertainResistance, 'disobedience'), /还拿不准.*事实\n“强迁程序是否合法？/);
const restitution = '应归还原有土地，不该向第三方加税。';
assert(summary(ask(mutualArbitration, 'reparations', ['reject', restitution]), 'reparations').includes(restitution));
const irreversible = '关闭煤矿可以保住湿地，我愿意承担短期的收入损失，但当地能否在过渡期维持学校和公共交通的正常运作，仍然会影响我最终的决定。';
const incomeFloor = '还要给失业者提供生活保障。';
const protectedLand = ask(communityConditions, 'climate', 'both', ['yes', irreversible], ['condition', incomeFloor]);
assert.match(referenceText(protectedLand), /条件.*湿地.*支持/);
assert(summary(protectedLand, 'climate').includes(irreversible));
assert(!summary(protectedLand, 'climate').includes(incomeFloor));
assert(surveyText(protectedLand).includes(incomeFloor));
assert(!summary(protectedLand, 'climate').includes('…'));
const guarantee = '能否提供收入保障并落实转岗方案';
const insured = ask(incomeInsurance, 'climate', 'both', 'unsure', 'facts', ['second', guarantee]);
const collectiveBargaining = ask(incomeInsurance, 'labour', 'no', 'required');
const baseline = profile(collectiveBargaining).match;
assert.equal(baseline.name, '社会民主主义');
assert(baseline.agreement[0].evidence.some(row => row.id.startsWith('workplace.')));
let supplemental = reduceSurvey(collectiveBargaining, { type: 'verify', mode: 'all' });
while (supplemental.phase === 'verify') supplemental = answer(supplemental, 'unsure');
assert.equal(supplemental.answers['workplace.3'].choice, 'unsure');
assert.equal(profile(supplemental).headline, baseline.name);
assert.deepEqual(profile(supplemental).match.agreement, baseline.agreement);
assert(summary(insured, 'climate').includes(guarantee));
const services = '矿区学校和后续岗位是否落实，以及生态损失能否挽回';
const depend = ask(ask(communityConditions, 'ecosystem', 'a', 'outcome'), 'climate', ['neither', services]);
assert.match(currentPrompt(depend).options.factor, /学校.*公共服务/);
assert(referenceText(answer(depend, 'own', services)).includes(services));
assert(planPressure(protectCivilians).includes('peace'));
const retaliate = ask(protectCivilians, 'disobedience', 'yes', 'risk');
assert.match(summary(retaliate, 'disobedience'), /报复/);
assert.notEqual(profile(retaliate).headline, '非暴力主义');
assert.match(summary(ask(protectCivilians, 'aid', 'relevant', 'factor'), 'aid'), /哪一方的需要更紧迫/);
const plural = ask(ask(pluralValues, 'climate', 'both', 'unsure', 'plural', 'incomparable'), 'planning', 'undecided');
assert.match(summary(plural, 'climate'), /无法比较/);
assert.match(summary(plural, 'planning'), /原则还不足以判断/);
const seeking = ask(civilDefense, 'climate', 'both', 'unsure', 'plural', 'explore');
assert.equal(currentPrompt(seeking).kind, 'shared');
assert.match(summary(seeking, 'climate'), /湿地将永久消失.*还拿不准是否支持「现在就关闭这座煤矿」/);
const principle = answer(seeking, 'guides');
assert.equal(principle.phase, 'result');
assert.match(summary(principle, 'climate'), /环境损失一旦不可逆.*转型的代价由更多人分担.*其他情形/);
assert.deepEqual(restoreSurvey(principle), principle);
const doubting = ask(publicSafety, 'reparations', 'unsure', 'plural', 'explore', 'guides');
assert.match(summary(doubting, 'reparations'), /支付补偿.*拿不准。\n.*补偿过去的不公时，也要考虑今天由谁承担这笔费用/);
const wetland = ask(civilDefense, 'ecosystem', 'unsure', 'plural', 'explore', 'guides');
assert.match(summary(wetland, 'ecosystem'), /保留湿地.*建设保障房.*拿不准。\n.*共同约束/);
assert.doesNotMatch(summary(doubting, 'reparations'), /能，我也愿意用它/);
assert.match(summary(ask(publicSafety, 'labour', 'no', 'required'), 'labour'), /能单独谈到更高工资，不支持/);
assert.match(summary(ask(incomeInsurance, 'migration', 'yes', 'required'), 'migration'), /自己属于外籍家庭，支持/);
const { expertReview, orderFirst, religiousTeacher, portUnion } = surveys;
for (const [state, openMandate] of [[expertReview, '技术官僚主义'], [orderFirst, '威权主义']]) {
  assert.equal(planPressure(state)[0], 'power');
  const limited = ask(state, 'power', 'no', 'condition');
  assert.match(referenceText(limited), /开明专制.*禁止公开批评/);
  const revised = reduceSurvey(limited, { type: 'editRound', key: 'power', index: 0 });
  const allowed = answer(answer(revised, 'yes'), 'required');
  assert.deepEqual(allowed.answers, limited.answers);
  assert.equal(profile(allowed).headline, openMandate);
  assert.match(referenceText(allowed), /禁止公开批评后，仍可免于定期改选/);
  assert.doesNotMatch(referenceText(allowed), /不支持它免于定期改选/);
  assert.deepEqual(restoreSurvey(allowed), allowed);
  for (const undecided of [answer(revised, 'skip'), answer(answer(revised, 'unsure'), 'undecided')]) {
    assert.doesNotMatch(referenceText(undecided), /开明专制|威权主义|禁止公开批评后/);
  }
}
assert.match(referenceText(religiousTeacher), /已明确表态的议题.*代议民主/);
assert.equal(predict(religiousTeacher, byCase.get('religion.4')).expected, 'no');
assert.equal(predict(religiousTeacher, byCase.get('religion.3')), null);
const union = ask(ask(ask(portUnion, 'labour', 'no', 'required'), 'power', 'b', 'right'), 'workplace', 'principle', 'no', 'required');
assert.match(referenceText(union), /社会市场经济.*职工参与决策.*不支持政府为这次职工收购提供低息贷款/);
const irrigation = ask(surveys.irrigation, 'power', 'consent', 'voluntary', 'unsure', 'plural', 'incomparable');
assert.match(referenceText(irrigation), /自愿结社.*取代政府.*下游可能缺水.*拿不准/);
assert.doesNotMatch(referenceText(irrigation), /认同 定期选举政府|无政府主义/);
assert.equal(summary(irrigation, 'power').match(/缺水/g).length, 1);
assert.match(summary(irrigation, 'power'), /拿不准.*\n.*无法比较/);
assert.match(surveyText(irrigation), /由市民定期投票决定市长去留/);
const speechBan = '是否举行演讲应由演讲者决定。';
const waterOnly = ask(surveys.irrigation, 'power', ['consent', speechBan], 'voluntary', 'unsure', 'plural', 'incomparable');
assert.equal(summary(waterOnly, 'power'), summary(irrigation, 'power'));
assert(surveyText(waterOnly).includes(speechBan));
const divided = { 'power.1': 'yes', 'power.2': 'no', 'power.3': 'no', 'welfare.1': 'yes', 'welfare.2': 'no' };
const partial = restoreSurvey({
  ...newSurvey('proposition'), phase: 'result', initialIds: Object.keys(divided),
  answers: Object.fromEntries(Object.entries(divided).map(([id, choice]) => [id, { choice, note: '' }])),
});
assert.equal(profile(partial).headline, '基本生活保障');
for (const choice of ['incomparable', 'exception', 'open']) {
  const retained = profile(ask(partial, 'power', choice));
  assert.equal(retained.headline, '基本生活保障');
  assert.equal(retained.groups.find(group => group.topic.id === 'power').responseStatus, 'varied');
}
const station = ask(surveys.coastalShop, 'court', 'a', 'plural', 'equal');
assert.match(summary(station, 'court'), /按法院判决，取消居住地限制.*决定权与结果同样重要/);
const freeSpeechNote = '家人的立场不会改变我对表达自由的判断。';
const family = ask(surveys.dataLawyer, 'speech', ['yes', freeSpeechNote], 'required');
assert(!referenceText(family).includes(freeSpeechNote));
assert(summary(family, 'speech').includes(freeSpeechNote));
const familyScope = ask(surveys.dataLawyer, 'speech', ['yes', freeSpeechNote], 'permission');
assert.match(summary(familyScope, 'speech'), /支持「.*演讲.*」\n“家人的立场.*”\n条件相同时/);
const personalRule = '议会开听证会，再由议员具名表决。';
const objection = '参与机会还不能解决议员的问责问题。';
const proposed = ask(surveys.dataLawyer, 'referendum', 'plural', ['explore', personalRule]);
assert.equal(currentPrompt(proposed).stopLabel, '保留我的说法，先到这里');
const limitedRule = answer(proposed, 'reject', objection);
assert.match(summary(limitedRule, 'referendum'), /议员具名表决.*\n.*解释不了我的取舍/);
assert.doesNotMatch(summary(limitedRule, 'referendum'), /不认同|不支持/);
assert(surveyText(limitedRule).includes(objection));
assert(summary(answer(proposed, 'skip'), 'referendum').includes(personalRule));
const costs = '要先知道贷款的财政成本、违约风险和对公共服务的影响。';
const financing = ask(surveys.ruralNurse, 'labour', ['unsure', costs], 'facts');
assert.equal(currentPrompt(financing).options.keep, '保留刚才写的理由，先到这里');
assert.match(summary(answer(financing, 'first'), 'labour'), /财政成本、违约风险.*\n.*损失由谁承担/);
const coat = byCase.get('welfare.7');
const subsistence = ask(surveys.coastalShop, 'income', 'yes', 'condition');
assert.equal(predict(surveys.coastalShop, coat).expected, 'no');
assert(!progress(subsistence).inferred.some(item => item.topic === 'welfare'));
assert.equal(predict(restoreSurvey(subsistence), coat), null);
assert.equal(predict(ask(surveys.coastalShop, 'income', 'no', 'required'), coat).expected, 'no');
assert.equal(predict(answer(reduceSurvey(subsistence, { type: 'editRound', key: 'income', index: 0 }), 'no'), coat).expected, 'no');
const { hearingResident, selfEmployed, theatreUnion, waterEngineer } = surveys;
const council = ask(hearingResident, 'income', 'yes', 'condition');
const negotiator = ask(selfEmployed, 'income', 'yes', 'condition');
assert.equal(profile(council).headline, '古典自由主义');
assert.equal(profile(negotiator).headline, profile(council).headline);
assert.match(referenceText(council), /医院预算由民选议员表决/);
assert.match(referenceText(negotiator), /骑手单独议价/);
assert.doesNotMatch(referenceText(council) + referenceText(negotiator), /少征税/);
assert.doesNotMatch(referenceText(answer(reduceSurvey(council, { type: 'edit', id: 'referendum.2' }), 'unsure')), /医院预算/);
assert.equal(predict(council, byCase.get('future.6')), null);
const changedMind = '没有失业补助时，需要先有过渡保障。';
const miningObjection = '无法比较污染风险和家庭一时支付不起房租的后果。';
const mine = ask(waterEngineer, 'climate', 'both', ['no', changedMind], ['reject', miningObjection]);
assert.match(summary(mine, 'climate'), /付不起房租.*不支持.*关.*煤矿.*\n.*过渡保障.*\n.*不能直接比较/);
assert(surveyText(mine).includes(miningObjection));
const course = ask(theatreUnion, 'local', 'both', 'reject');
assert.match(summary(course, 'local'), /删去课程.*少数族群历史.*不接受这个前提/);
const decision = ask(selfEmployed, 'power', ['b', '选票不能授权市长限制表达'], 'plural', ['policy', '撤销禁令才能保护表达自由']);
assert.match(summary(decision, 'power'), /更看重撤销演讲禁令.*\n.*撤销禁令才能保护表达自由/);
assert(surveyText(decision).includes('选票不能授权市长限制表达'));
const surveillance = ask(waterEngineer, 'privacy', 'facts', 'fact3');
assert.match(currentPrompt(surveillance).scene, /法院已批准.*独立机构/);
assert.match(summary(answer(answer(surveillance, 'yes'), 'personal'), 'privacy'), /法院已批准.*支持「.*人脸比对.*只代表我/);
assert.match(summary(ask(waterEngineer, 'privacy', 'reject'), 'privacy'), /人脸比对.*拿不准.*\n.*没有给我合适的选项/);
assert.match(summary(ask(hearingResident, 'reparations', 'reject'), 'reparations'), /不接受.*提高到两成.*维持一成.*得不到补偿/);
assert.match(summary(ask(waterEngineer, 'local', 'incomparable'), 'local'), /学校课程.*商店.*无法比较/);
assert.match(summary(ask(selfEmployed, 'access', 'reject'), 'access'), /公交站.*低位柜台.*不同意这样比较/);
assert.equal(predict(hearingResident, byCase.get('workplace.7')), null);
assert.equal(predict(hearingResident, byCase.get('workplace.8')).expected, 'yes');
const rule = ask(waterEngineer, 'power', 'no', 'explore');
for (const choice of ['reject', 'open', 'independent', 'explains', 'guides', 'own', 'skip']) {
  const response = answer(rule, choice, choice === 'own' ? '能撤换失职者也很重要。' : '');
  assert.match(referenceText(response), /开明专制.*禁止公开批评/);
  assert.match(summary(response, 'power'), /禁止公开批评.*不支持它免于定期改选/);
  if (choice === 'reject') assert.match(summary(response, 'power'), /解释不了我的取舍/);
}
const amended = answer(reduceSurvey(answer(rule, 'reject'), { type: 'editRound', key: 'power', index: 0 }), 'reject');
assert.notEqual(profile(amended).headline, '开明专制');
const halted = ask(waterEngineer, 'climate', 'both', 'skip');
assert.match(summary(halted, 'climate'), /初答支持.*立即关矿.*\n.*降低未来损失.*义务尽早停止污染.*已停止追问/);
assert.doesNotMatch(summary(halted, 'climate'), /房租|失业补助/);
assert.match(surveyText(halted), /降低未来损失.*义务尽早停止污染/);
const defencePact = ask(selfEmployed, 'alliance', 'both', 'skip');
assert.match(summary(defencePact, 'alliance'), /初答不支持.*军事援助.*\n.*经费.*自行决定.*已停止追问/);
const checks = new Set();
let uncertainChecks = 0;
for (const state of Object.values(surveys)) {
  const start = reduceSurvey(state, { type: 'verify', mode: 'blind' });
  const ids = start.check.ids;
  const eligible = new Set(progress(state).inferred.map(item => item.topic));
  assert.equal(ids.length, Math.min(3, eligible.size));
  assert.equal(new Set(ids.map(id => byCase.get(id).topic)).size, ids.length);
  assert.deepEqual(restoreSurvey(start), start);
  for (const id of ids) checks.add(id);
  let checking = start;
  const { headline, overall, fields } = profile(state);
  while (checking.phase === 'verify') {
    const id = currentPrompt(checking).id;
    const revealed = answer(checking, 'unsure');
    assert.equal(revealed.phase, 'reveal');
    const current = profile(revealed);
    assert.equal(current.headline, headline, id);
    if (current.overall) assert.equal(current.overall.name, overall?.name, id + ' 拿不准不能推出另一个跨领域参照');
    assert.deepEqual(current.fields.map(row => row.match?.name), fields.map(row => row.match?.name), id);
    assert.equal(revealed.attempts.at(-1).answer.choice, 'unsure');
    checking = reduceSurvey(revealed, { type: 'next' });
    uncertainChecks++;
  }
}
assert(checks.size >= 24);
for (const [state, id] of [[localAuthority, 'religion.3'], [cooperative, 'ownership.3'], [procedure, 'trial.7']]) {
  assert.equal(predict(state, byCase.get(id)), null);
}
console.log('Survey contrasts: ' + Object.keys(surveys).length + ' recorded openings, ' + checks.size + ' distinct blind checks, ' + uncertainChecks + ' uncertain answers verified.');
