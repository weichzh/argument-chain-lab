import assert from 'node:assert/strict';
import { model } from './current-bank.mjs';
import { allocationContrasts, decisionTests, dilemmas, mirrorConditions, reasonsByPolicy, stanceCases } from '../src/data/stanceCases.js';
import {
  NOTE_LIMIT, answerStance, extendStance, newStanceTest, openingCount, planRounds, readStanceTest, restoreStanceTest,
} from '../src/lib/stanceTest.js';
import { stanceExcerpt, stanceExport, stanceMarkdown, stanceReport, stepNames } from '../src/lib/stanceReport.js';
import { normalizeCurrentState } from '../src/hooks/useSession.js';

const ids = model.product.defaultPolicyIds;
assert.deepEqual(Object.keys(stanceCases).sort(), [...ids].sort());
assert.deepEqual(Object.keys(reasonsByPolicy).sort(), [...ids].sort());
assert.deepEqual(dilemmas.flatMap(item => item.policies).sort(), [...ids].sort());
for (const pair of dilemmas) assert(pair.policies.includes(pair.mirrorPolicy));

const current = state => readStanceTest(state).current;
const advance = (state, choice, note = '') => {
  const step = current(state);
  assert(step, 'Unexpected end of test');
  const next = answerStance(state, { key: step.key, choice, note });
  assert.notEqual(next, state, `Invalid ${step.kind} answer ${choice}`);
  return next;
};
const run = (choices, initial = newStanceTest()) => choices.reduce((state, choice) => advance(state, choice), initial);
const openings = (...choices) => run(Array.from({ length: openingCount }, (_, i) => choices[i % choices.length]));
const kinds = new Set();
const explicitCount = { matched: 0, unmatched: 0, changedRoles: new Set() };
const pendingRound = (state, type, firstId) => {
  while (current(state) && (current(state).type !== type || current(state).policyIds[0] !== firstId)) state = advance(state, 'skip');
  assert.equal(current(state)?.type, type);
  return state;
};
const seen = new Map();
const decisions = ['yes', 'no', 'unsure', 'skip'];
const combinationCount = decisions.length ** openingCount;
for (let n = 0; n < combinationCount; n++) {
  const state = newStanceTest();
  for (let i = 0; i < openingCount; i++) {
    const step = current(state);
    assert.equal(step.kind, 'opening');
    const choice = decisions[Math.floor(n / decisions.length ** i) % decisions.length];
    state.answers.push({ key: step.key, choice, note: '' });
    state.cursor++;
  }
  const { entries } = readStanceTest(state);
  assert.equal(new Set(entries.map(entry => entry.key)).size, openingCount);
  const rounds = planRounds(entries);
  const topics = rounds.flatMap(round => round.policyIds);
  assert.equal(topics.length, new Set(topics).size);
  assert(rounds.length <= 3);
  const known = entries.every(entry => ['yes', 'no'].includes(entry.choice));
  const byId = Object.fromEntries(entries.map(entry => [entry.policyIds[0], entry.choice]));
  const joint = rounds.find(round => ['conflict', 'allocation'].includes(round.type));
  const matches = dilemmas.filter(pair => {
    const pattern = pair.policies.map(id => byId[id]);
    if (pair.policies[0] === 'education_opportunity_fund') return pattern[0] === pattern[1] && ['yes', 'no'].includes(pattern[0]);
    return pattern.every((choice, i) => choice === pair.tension[i]);
  });
  if (joint) assert(matches.some(pair => pair.policies[0] === joint.policyIds[0]));
  if (known) {
    assert(rounds.length >= 2);
    if (rounds.length === 2) assert.deepEqual(rounds.map(item => item.type), ['cost', 'stake']);
    assert.equal(Boolean(joint), matches.length > 0);
    if (joint) explicitCount.matched++;
    else explicitCount.unmatched++;
    if (byId.speech_restriction === 'no') explicitCount.changedRoles.add(rounds.find(item => item.type === 'mirror')?.policyIds[0]);
  }
  for (const round of rounds) {
    for (const source of round.sources) {
      if (['unclear', 'fact'].includes(round.type)) assert.equal(source.choice, 'unsure');
      else assert(['yes', 'no'].includes(source.choice));
    }
    if (round.type === 'mirror') assert.equal(round.sources[0].choice, mirrorConditions[round.policyIds[0]].when);
    const id = [round.type, ...round.policyIds, ...round.sources.map(source => source.choice)].join('/');
    if (!seen.has(id)) seen.set(id, state);
  }
}
assert.equal(explicitCount.matched + explicitCount.unmatched, 256);
assert(explicitCount.unmatched > 0);
assert.equal(explicitCount.changedRoles.size, Object.keys(mirrorConditions).length);

const checkBranch = (state, round) => {
  const { current: step, entries } = readStanceTest(state);
  if (!step || step.round !== round) return;
  assert(stepNames[step.kind] && step.question);
  assert.deepEqual(restoreStanceTest(state), state);
  const report = stanceReport(entries);
  for (const item of report.rounds) {
    assert(item.summary && !/undefined|null|\[object/.test(item.summary));
    assert(!item.summary.includes('双标'));
    assert(item.trail.length <= 5);
  }
  assert(!entries.some(entry => entry.key === step.key));
  assert.equal(new Set(step.options.map(option => option.id)).size, step.options.length);
  assert(step.options.every(option => option.label?.trim()));
  kinds.add(step.kind);
  for (const pick of [...step.options.map(option => option.id), 'skip', 'own']) {
    const next = advance(state, pick, pick === 'own' ? '还需要考虑别的情况' : '');
    const proposed = current(next);
    if (['skip', 'open', 'exception', 'incomparable', 'decline', 'distinct', 'explains', 'personal'].includes(pick)) {
      assert.notEqual(proposed?.round, round);
    }
    if (pick === 'plural') assert.equal(proposed.kind, 'comparison');
    if (pick === 'explore') assert.equal(proposed.kind, step.kind === 'difference' ? 'impartial' : 'shared');
    if (pick === 'facts') {
      assert.equal(proposed.kind, 'evidence');
      const probe = entries.at(-1);
      if (['cost', 'distribution', 'stake'].includes(probe.kind)) {
        const [question, assumption] = decisionTests[step.target || step.policyIds[0]].additional;
        assert.equal(step.options[0].label, question);
        assert(proposed.situation.startsWith(probe.situation));
        assert(proposed.situation.endsWith(assumption));
      }
    }
    if (pick === 'revise') assert.equal(proposed.kind, 'revisit');
    if (pick === 'guides') assert.equal(proposed.kind, 'reconsider');
    if (['neither', 'qualify'].includes(pick)) assert.equal(proposed.kind, 'detail');
    if (pick === 'other') assert.equal(proposed.kind, 'alternative');
    if (step.kind === 'mirror' && ['yes', 'no'].includes(pick)) {
      const original = entries.find(entry => entry.kind === 'opening' && entry.policyIds[0] === step.policyIds[0]);
      if (pick === original.choice) assert.notEqual(proposed?.round, round);
      else assert.equal(proposed.kind, 'difference');
    }
    if (!proposed || proposed.round !== round) {
      const answered = stanceReport(readStanceTest(next).entries).rounds.at(-1);
      assert(answered.heading && answered.summary && !/undefined|null|\[object/.test(answered.summary));
      const excerpt = stanceExcerpt(answered);
      assert.equal(excerpt.answers.at(-1).choice, pick);
      assert.equal(excerpt.answers.length, answered.sources.length + answered.trail.length);
    }
    checkBranch(next, round);
  }
};

for (const [key, state] of seen) {
  const [type, id] = key.split('/');
  const active = pendingRound(state, type, id);
  checkBranch(active, current(active).round);
}
for (const id of ids) {
  for (const side of ['yes', 'no']) {
    assert.equal(seen.has(`mirror/${id}/${side}`), mirrorConditions[id]?.when === side);
    const key = `cost/${id}/${side}`;
    assert(seen.has(key), key);
    const state = pendingRound(seen.get(key), 'cost', id);
    const outcome = advance(state, 'outcome');
    const rule = advance(state, 'principle');
    assert.equal(current(outcome).situation, reasonsByPolicy[id][side][2]);
    assert.equal(current(rule).situation, stanceCases[id].cost[side]);
    assert.notEqual(current(outcome).situation, current(rule).situation);
    const remaining = advance(outcome, side);
    assert.equal(current(remaining).kind, 'remaining');
    assert.equal(current(advance(remaining, 'other')).situation, decisionTests[id][side][1]);
    for (const chosen of [advance(outcome, side === 'yes' ? 'no' : 'yes'), advance(outcome, side, '我自己解释'), advance(rule, side)]) {
      assert.notEqual(current(chosen)?.round, current(outcome).round);
    }
  }
  assert(seen.has(`unclear/${id}/unsure`));
}
for (const pair of dilemmas) {
  if (pair.policies[0] !== 'education_opportunity_fund') {
    assert(seen.has(['conflict', ...pair.policies, ...pair.tension].join('/')));
  }
}
for (const side of ['yes', 'no']) {
  const initial = openings(side);
  const contrast = allocationContrasts[side];
  const practical = advance(initial, 'practical');
  assert.equal(current(practical).target, contrast.testId);
  assert.equal(current(practical).situation, contrast.change);
  assert.equal(current(advance(initial, 'principle')).situation, stanceCases[contrast.testId].cost[side]);
  const switched = advance(practical, side === 'yes' ? 'no' : 'yes');
  assert.equal(current(switched).kind, 'mirror');
  const report = stanceReport(readStanceTest(switched).entries).rounds[0];
  const data = stanceExcerpt(report);
  assert.equal(data.answers[data.focus].topic, stanceCases[contrast.testId].topic);
  assert(report.summary.includes(contrast.distinction) && report.summary.includes(contrast.condition));
  const continued = run([side, 'other'], practical);
  assert.equal(current(continued).situation, decisionTests[contrast.testId][side][1]);
  assert.equal(current(continued).options[0].label, stanceCases[contrast.testId].yes);
}
const note = '我还在意另外一个理由';
for (const side of ['own', 'yes', 'no', 'unsure']) {
  const written = run(Array(7).fill('skip'), advance(newStanceTest(), side, note));
  assert.equal(current(written).kind, 'expression');
  checkBranch(written, 1);
  const qualified = advance(advance(written, 'qualify'), 'own', '只有在未成年人在场时');
  assert.equal(current(qualified), null);
  assert.match(stanceReport(readStanceTest(qualified).entries).highlight, /未成年人/);
  assert.equal(current(advance(written, 'qualify', '写在这里')), null);
}
assert.deepEqual([...kinds].sort(), Object.keys(stepNames).filter(kind => kind !== 'opening').sort());
assert.equal(current(openings('skip')), null);
assert.equal(current(openings('unsure')).kind, 'unclear');
const uncertain = run(['explore', 'explains', 'skip', 'skip'], openings('unsure'));
assert.equal(current(uncertain), null);
const { entries: undecided } = readStanceTest(uncertain);
assert.match(stanceReport(undecided).highlight, /还不能帮你取舍/);
assert.equal(stanceExport(undecided, true).answers.filter(item => ['yes', 'no'].includes(item.choice)).length, 0);
const undecidedFirst = openings('unsure', ...Array(7).fill('skip'));
for (const picks of [['explore', 'guides', 'yes'], ['facts', 'no']]) {
  const state = run(picks, undecidedFirst);
  const { entries } = readStanceTest(state);
  const summary = stanceReport(entries).highlight;
  assert(summary.includes(entries.at(-1).label));
  assert(!summary.includes('开始犹豫'));
  assert(!current(state));
}
const sample = openings('yes', 'no');
assert.equal(current(sample).kind, 'conflict');
const both = run(['yes', 'plural', 'incomparable'], sample);
assert.equal(current(both).kind, 'mirror');
const changed = run(['no', 'revise', 'unsure'], both);
assert.equal(current(changed).kind, 'reason');
assert.equal(readStanceTest(changed).entries[2].choice, 'yes');
assert.match(stanceReport(readStanceTest(changed).entries).rounds[1].summary, /还没决定/);
assert.match(stanceReport(readStanceTest(run(['no', 'explore', 'yes'], both)).entries).rounds[1].summary, /不预先知道/);
const beforeCost = advance(changed, 'outcome');
assert(!stanceMarkdown(readStanceTest(beforeCost).entries, false).includes('你选择在这里停下'));
const finished = run(['no', 'other', 'yes'], beforeCost);
assert(!current(finished));
const finishedReport = stanceReport(readStanceTest(finished).entries);
assert.match(finishedReport.rounds[2].summary, /仍选「反对今年收费」.*失业.*改选「赞成今年收费」/);
assert.deepEqual(restoreStanceTest(JSON.parse(JSON.stringify(finished))), finished);
const reopened = { ...finished, cursor: 0 };
const identical = advance(reopened, 'yes');
assert.deepEqual(identical.answers, finished.answers);
const addedNote = advance(reopened, 'yes', '前提变了');
assert.equal(current(addedNote).kind, 'expression');
assert(addedNote.answers.slice(8).every(answer => !answer.key.includes('speech_restriction')));
const replacement = advance(reopened, 'no');
assert.deepEqual(replacement.answers.slice(1, openingCount), finished.answers.slice(1, openingCount));
assert.equal(readStanceTest(replacement).next.kind, 'conflict');
assert.deepEqual(restoreStanceTest(replacement), replacement);
assert.equal(answerStance(reopened, { key: current(reopened).key, choice: 'own', note: '' }), reopened);
assert.equal(answerStance(reopened, { key: current(reopened).key, choice: 'yes', note: 'a'.repeat(NOTE_LIMIT + 1) }), reopened);
assert.equal(answerStance(reopened, { key: current(both).key, choice: 'yes', note: '' }), reopened);
assert.equal(extendStance(beforeCost, 'income_floor'), beforeCost);
assert.equal(extendStance(finished, 'speech_restriction'), finished);
let extended = finished;
for (const entry of finishedReport.remaining) {
  const id = entry.policyIds[0];
  extended = extendStance(extended, id);
  assert.equal(current(extended).policyIds[0], id);
  assert.deepEqual(restoreStanceTest(extended), extended);
  extended = advance(extended, 'skip');
}
assert.equal(stanceReport(readStanceTest(extended).entries).remaining.length, 0);
assert.deepEqual(extended.answers.slice(0, finished.answers.length), finished.answers);
const broken = structuredClone(finished);
broken.answers[9].choice = 'invalid';
assert.equal(restoreStanceTest(broken).answers.length, 9);
const state = { storageVersion: 10, modelVersion: model.meta.version, view: 'stance', stanceTest: broken };
assert.equal(normalizeCurrentState(state, model).stanceTest.answers.length, 9);
assert.equal(normalizeCurrentState({ ...state, stanceTest: null }, model).view, 'landing');
assert.equal(normalizeCurrentState({ ...state, stanceTest: finished }, model).view, 'stance_report');
const previous = { version: 1, answers: [], cursor: 0 };
assert.match(current(previous).situation, /你反对的政治团体/);
const legacy = run([...Array(4).fill(['yes', 'no']).flat(), 'yes', 'plural', 'incomparable', 'no', 'revise', 'unsure', 'outcome', 'no', 'required'], previous);
assert.equal(current(legacy), null);
assert.deepEqual(restoreStanceTest(legacy), legacy);
assert.equal(extendStance(legacy, 'income_floor'), legacy);
assert.equal(stanceReport(readStanceTest(legacy).entries).rounds.length, 3);
console.log(`Stance test: ${combinationCount} opening combinations, ${kinds.size} follow-up steps, ${seen.size} reachable case and answer combinations. Explicit choices without a matching pair: ${explicitCount.unmatched}.`);
