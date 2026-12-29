import assert from 'node:assert/strict';
import { byCase, byTopic, links } from '../../../src/lib/surveyBank.js';
import { inferenceBlocked, linkedCase } from '../../../src/lib/surveyEvidence.js';
import { pressureSummary } from '../../../src/lib/surveySummary.js';
import { probeResponse, probes } from '../../../src/lib/surveyProbes.js';
import { kindNames, profile, reportGroup, surveyExcerpt } from '../../../src/lib/surveyReport.js';
import { decodeReport, encodeReport, publicReport } from '../../../src/lib/reportSnapshot.js';
import { subjectKind, subjectTone } from '../../../src/lib/reportSubjects.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../../src/lib/surveyState.js';
import { checkEdge, verifyChoices } from './pressure-transitions.mjs';
import { inquiryKinds } from '../../../src/lib/surveyInquiries.js';
import { clarificationKinds } from '../../../src/lib/surveyClarification.js';

const input = (id, choice, note) => ({ type: 'submit', id, choice, note: choice === 'own' ? '我的判断取决于当事人能否退出。' : note });

function* startingPoints(entries) {
  for (const link of links) {
    const topic = byTopic.get(byCase.get(link.pair[0]).topic);
    const answers = Object.fromEntries(link.pair.map(id => [id, { choice: 'yes', note: '' }]));
    entries.set(link.pair.join('/'), { topic, start: 'conflict', answers });
  }
  for (const [id, { topic, start, answers }] of entries) {
    const initial = restoreSurvey({ ...newSurvey('proposition'), phase: 'result', answers, initialIds: Object.keys(answers) });
    const challenge = start === 'critique';
    const state = reduceSurvey(initial, { type: 'pressure', topic: topic.id, challenge });
    const key = topic.id + (challenge ? '/critique' : '');
    assert.equal(state.rounds[key]?.start, start, id);
    assert.deepEqual(restoreSurvey(state), state, id);
    yield { state, key, id };
  }
}

function checkConclusion(state, key) {
  const round = state.rounds[key];
  assert.equal(state.phase, 'result');
  const group = reportGroup(state, byTopic.get(round.topic), false);
  if (['disputed', 'revised'].includes(group.status)) {
    assert.equal(subjectKind(group), 'open');
    assert.equal(subjectTone(group), 'open');
  }
  const last = round.trail.at(-1);
  const { answers } = surveyExcerpt(state, key);
  const excerpt = answers.slice(round.refs.length).map(({ kind, choice, note }) => ({ kind, choice, note }));
  assert.deepEqual(excerpt, round.trail);
  if (key.endsWith('/critique')) {
    if (round.trail[0].choice !== 'skip') {
      assert.equal(group.status, 'disputed');
      assert.equal(group.side, null);
      assert(inferenceBlocked(state, group.topic));
    }
    return;
  }
  if (['own', 'personal', 'exception', 'incomparable', 'independent', 'equal', 'revise', 'unsure', 'reject'].includes(last.choice)) {
    assert(inferenceBlocked(state, group.topic));
  }
  const text = pressureSummary(group);
  if (!group.trail.length) return assert.equal(text, null);
  assert(text?.trim());
  assert.doesNotMatch(text, /undefined|\[object Object\]|NaN/);
  const lines = text.split('\n').map(line => line.replace(/[。，]$/, ''));
  assert.equal(new Set(lines).size, lines.length);
  const fact = group.trail.find(row => row.kind === 'fact');
  if (fact) assert(text.includes(fact.scene), text);
  const final = group.trail.at(-1);
  assert.equal(text.includes('（已停止追问）'), last.choice === 'skip');
  if (final.kind === 'reason' || final.kind === 'missing') assert(text.includes(byCase.get(round.refs[0]).short), text);
  const reason = group.trail.find(row => row.kind === 'reason' && row.choice === 'both');
  if (reason) {
    const saved = answers.find(row => row.kind === 'reason').label;
    for (const detail of [reason.options.principle, reason.options.outcome]) {
      assert(saved.includes(detail), saved);
      if (final === reason) assert(text.includes(detail), text);
    }
  }
  if (final.choice === 'reject' && ['cost', 'effect', 'role'].includes(final.kind)) {
    assert(text.includes(final.scene) && text.includes(final.options.reject), text);
  }
  if (final.choice === 'reject' && final.kind === 'difference') assert(text.includes(final.options.reject), text);
  if (final.choice === 'reject' && final.kind === 'shared') assert.doesNotMatch(text, /我不认同|我反对/);
  if (['difference', 'parallel'].includes(round.start) && group.trail.every(row => [round.start, 'shared'].includes(row.kind))
    && !['revise', 'consent'].includes(group.trail[0].choice)) {
    for (const ref of round.refs) assert(text.includes(byCase.get(ref).short), text);
  }
  if (final.choice === 'reject' && ['conflict', 'swap'].includes(final.kind)) {
    assert(text.includes(final.options.a) && text.includes(final.options.b), text);
  }
  if (final.kind === 'shared' && probes[round.start] && ['yes', 'no'].includes(group.trail[0].choice)) {
    assert.equal(probeResponse(state, round.start), group.trail[0].choice);
  }
  if (final.note && ['comparison', 'authority'].includes(final.kind)) assert(text.includes(final.note), text);
  if (probes[round.start] && group.trail[0].choice === 'unsure') assert(text.includes(probes[round.start].subject), text);
  const link = linkedCase(round);
  const first = round.trail[0].choice;
  if (link && !link.swap && ['a', 'b'].includes(first) && ['equal', 'incomparable'].includes(last.choice)) {
    assert(text.includes(link[first]), text);
  }
  const notes = group.trail.filter(row => row.note && text.includes(row.note));
  assert(notes.length <= 1, text);
  const change = group.trail.findLastIndex(row => ['association', 'cooperation', 'production'].includes(row.kind));
  if (change > 0) assert(notes.every(row => group.trail.indexOf(row) >= change), text);
}

function checkResult(state, annotated) {
  const overview = survey => {
    const { headline, idea, match } = profile(survey);
    return [headline, idea, match?.agreement.map(item => item.text)];
  };
  assert.deepEqual(overview(annotated), overview(state));
}

export function verifyPressure(entries) {
  const totals = { roots: 0, edges: 0, paths: 0, edits: 0, depth: 0 };
  const used = new Set();
  const coverage = new Set();
  const facts = new Set();
  function visit(state, key, annotated) {
    const { trail, start } = state.rounds[key];
    totals.depth = Math.max(totals.depth, trail.length);
    if (state.phase === 'result') {
      totals.paths++;
      const card = publicReport(annotated);
      assert.deepEqual(Object.keys(card), ['headline', 'agreement']);
      assert.deepEqual(decodeReport(encodeReport(card)), card);
      assert.doesNotMatch(JSON.stringify(card), /步的个人说明|我的判断取决于当事人能否退出/);
      checkConclusion(annotated, key);
      return checkConclusion(state, key);
    }
    assert(trail.length < 6);
    const prompt = currentPrompt(state);
    const annotatedPrompt = currentPrompt(annotated);
    assert.equal(annotatedPrompt.id, prompt.id);
    assert.deepEqual(Object.keys(annotatedPrompt.options).sort(), Object.keys(prompt.options).sort());
    assert(kindNames[prompt.kind] && prompt.question?.trim());
    assert.equal(prompt.topic, state.rounds[key].topic);
    assert(Object.keys(prompt.options).length);
    assert(new Set(Object.values(prompt.options)).size === Object.keys(prompt.options).length);
    const choices = verifyChoices(state.answers, state.rounds[key], prompt);
    if (prompt.kind === 'missing') {
      const options = Object.keys(byTopic.get(prompt.topic).missing);
      for (const option of options) facts.add(prompt.topic + '/' + option);
    }
    used.add(prompt.kind);
    const signature = [start, ...trail.map(row => row.kind + '-' + row.choice), prompt.kind, ...Object.keys(prompt.options)].join('/');
    const first = !coverage.has(signature);
    coverage.add(signature);
    const alternatives = [...Object.keys(prompt.options), 'own', 'skip'];
    const selected = reduceSurvey(state, input(prompt.id, alternatives[0], ''));
    const edit = reduceSurvey(selected, { type: 'editRound', key, index: trail.length });
    for (const choice of alternatives) {
      try {
        const event = input(prompt.id, choice, '');
        const after = reduceSurvey(state, event);
        const supplied = reduceSurvey(annotated, input(prompt.id, choice, choice === 'skip' ? '' : '第' + trail.length + '步的个人说明'));
        if (choice === 'relevant') {
          assert.equal(supplied.phase, 'result');
          assert.equal(currentPrompt(supplied), null);
          checkConclusion(supplied, key);
          if (first) assert.deepEqual(restoreSurvey(supplied), supplied);
        }
        const withNote = choice === 'relevant' ? reduceSurvey(annotated, event) : supplied;
        assert.equal(withNote.phase, after.phase);
        assert.notEqual(after, state);
        assert.equal(after.rounds[key].trail.length, trail.length + 1);
        assert.equal(after.answers, state.answers);
        const next = currentPrompt(after);
        checkEdge(choices, prompt, choice, next);
        totals.edges++;
        if (first) {
          assert.deepEqual(restoreSurvey(JSON.parse(JSON.stringify(after))), after);
          const replay = reduceSurvey(edit, event);
          assert.equal(replay.phase, after.phase);
          assert.deepEqual(replay.rounds, after.rounds);
          assert.deepEqual(currentPrompt(replay), next);
          assert.deepEqual(restoreSurvey(replay), replay);
          assert.deepEqual(restoreSurvey(withNote), withNote);
          checkResult(after, withNote);
          totals.edits++;
        }
        visit(after, key, withNote);
      } catch (error) {
        throw Error(prompt.id + '=' + choice, { cause: error });
      }
    }
  }
  for (const { state, key, id } of startingPoints(entries)) {
    totals.roots++;
    try {
      visit(state, key, state);
    } catch (error) {
      throw Error('追问入口 ' + id + ' ' + JSON.stringify(state.answers), { cause: error });
    }
  }
  const separate = new Set(['opening', ...Object.keys(inquiryKinds), ...Object.keys(clarificationKinds)]);
  assert.deepEqual([...used].sort(), Object.keys(kindNames).filter(kind => !separate.has(kind)).sort());
  assert.equal(facts.size, [...byTopic.values()].reduce((sum, topic) => sum + Object.keys(topic.missing).length, 0));
  return { ...totals, facts: facts.size, kinds: used.size, decisionPoints: coverage.size };
}
