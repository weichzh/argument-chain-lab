import {
  answered, byCase, byTopic, pressureKeys, predict, progress, variedOrder,
} from './surveyEvidence.js';
import { corrections, newSurvey, noteLimit, orderedRounds, readSurvey, scheduleRound, validAnswer } from './surveyRecords.js';
import { firstMissing } from './surveySchedule.js';
import { caseForVersion } from './surveyBank.js';
import { casePrompt, promptAt, roundForKey, roundPrompt, startRound, statedCondition } from './surveyPrompts.js';
import { inquiryKey, inquiryStillApplies, isScenario, startInquiry } from './surveyInquiries.js';
import { clarificationKey, startClarification } from './surveyClarification.js';

export { corrections, newSurvey, noteLimit };

export { firstMissing } from './surveySchedule.js';
export const roundKey = survey => survey.edit?.key || survey.run?.keys[survey.run.index];
export const currentRound = survey => survey.rounds[roundKey(survey)];
export const roundRows = (survey, round) => round.trail.map((row, i) => ({
  ...promptAt({ ...round, trail: round.trail.slice(0, i) }, survey), ...row,
}));

export function currentPrompt(survey) {
  const { phase, edit, check } = survey;
  if (edit?.id) return { ...casePrompt(caseForVersion(edit.id, survey.version)), previous: survey.answers[edit.id] };
  if (edit?.key) {
    const round = survey.rounds[edit.key];
    return { ...promptAt({ ...round, trail: round.trail.slice(0, edit.index) }, survey), previous: round.trail[edit.index] };
  }
  if (phase === 'opening') return casePrompt(caseForVersion(firstMissing(survey).id, survey.version));
  if (phase === 'pressure') return roundPrompt(currentRound(survey), survey);
  if (phase === 'verify') return casePrompt(caseForVersion(check.ids[check.index], survey.version));
  return null;
}

function interleave(survey) {
  if (!isScenario(roundPrompt(currentRound(survey), survey)?.kind)) return survey.run;
  const { keys, index } = survey.run;
  const pending = [];
  for (const key of keys.slice(index + 1)) {
    if (!key.endsWith('/inquiry')) continue;
    const round = survey.rounds[key] || roundForKey(survey, key);
    if (round && isScenario(roundPrompt(round, survey)?.kind)) pending.push(key);
  }
  if (!pending.length) return survey.run;
  const started = pending.filter(key => survey.rounds[key]?.trail.length);
  const limit = pending.length === 3 ? 2 : 3;
  const peers = started.length >= limit - 1 ? started : pending;
  const last = key => survey.roundOrder.lastIndexOf(key);
  const active = peers.reduce((a, b) => last(a) <= last(b) ? a : b);
  const order = keys.filter(key => key !== active);
  order.splice(index, 0, active);
  return { ...survey.run, keys: order };
}

function pendingRound(survey, run, focusedKey) {
  if (!run) return null;
  for (let index = run.index; index < run.keys.length; index++) {
    const key = run.keys[index];
    if (key === focusedKey) continue;
    const round = survey.rounds[key] || roundForKey(survey, key);
    if (round && roundPrompt(round, survey)) {
      return { key, round, run: { keys: run.keys, index } };
    }
  }
  return null;
}

function nextPressure(survey, run) {
  const active = pendingRound(survey, run, null);
  const paused = pendingRound(survey, run.resume, active?.key);
  const rounds = { ...survey.rounds };
  if (paused) rounds[paused.key] = paused.round;
  if (!active) return { ...survey, rounds, phase: 'result', run: paused?.run || null };
  rounds[active.key] = active.round;
  if (paused) active.run.resume = paused.run;
  return { ...survey, rounds, phase: 'pressure', run: active.run };
}

function focusRound(survey, key) {
  const { run } = survey;
  if (run?.keys[run.index] === key) return nextPressure(survey, run);
  const focused = { keys: [key], index: 0 };
  if (run) focused.resume = run.resume || run;
  if (run?.resume) {
    for (const id of run.keys.slice(run.index)) {
      const round = survey.rounds[id];
      if (round?.trail.length && roundPrompt(round, survey)) focused.resume = scheduleRound(focused.resume, id);
    }
    if (focused.resume.keys[focused.resume.index] === key) return nextPressure(survey, focused.resume);
  }
  return nextPressure(survey, focused);
}

function nextCheck(survey, mode, ids, index) {
  while (index < ids.length) {
    const id = ids[index];
    const lock = predict(survey, byCase.get(id));
    if (!answered(survey.answers[id]) && (mode === 'all' || Boolean(lock) === (mode === 'blind'))) {
      return { ...survey, phase: 'verify', check: { ids, index, mode, lock } };
    }
    index++;
  }
  return { ...survey, phase: 'result', check: null };
}

function blindTargets(survey, inferred) {
  const tested = new Set(survey.attempts.map(row => byCase.get(row.id).topic));
  const items = variedOrder(survey, inferred);
  const candidates = new Map();
  for (const item of items) {
    if (!candidates.has(item.topic)) candidates.set(item.topic, item);
  }
  const topics = [...candidates.values()].sort((a, b) => Number(tested.has(a.topic)) - Number(tested.has(b.topic)));
  return topics.slice(0, 3);
}

export const blindCheckSize = (survey, inferred) => blindTargets(survey, inferred).length;

function startCheck(survey, mode) {
  const { missing, inferred } = progress(survey);
  const targets = mode === 'blind' ? blindTargets(survey, inferred) : mode === 'needs' ? missing.filter(item => !inferred.includes(item)) : missing;
  return nextCheck(survey, mode, targets.map(item => item.id), 0);
}

export function dependentRounds(survey, id, answer) {
  const updated = { ...survey, answers: { ...survey.answers, [id]: answer } };
  return Object.entries(survey.rounds).filter(([key, round]) => {
    if (round.refs.includes(id)) return true;
    if (!answer || key.endsWith('/critique') || round.start === 'clarify') return false;
    const topic = byTopic.get(round.topic);
    if (round.start === 'inquiry') return byCase.get(id).topic === topic.id && !inquiryStillApplies(round, updated, topic);
    if (!survey.answers[id]) return false;
    const before = startRound(survey, topic, false);
    const after = startRound(updated, topic, false);
    return before.start !== after.start || before.refs.join() !== after.refs.join();
  }).map(([key]) => key);
}

function pastRound(survey, key) {
  const round = survey.rounds[key];
  const answers = Object.fromEntries(round.refs.map(id => [id, survey.answers[id]]));
  return { key, round, answers };
}

function archive(survey, keys) {
  const history = keys.filter(key => survey.rounds[key].trail.length).map(key => pastRound(survey, key));
  if (!history.length) return survey;
  return { ...survey, history: [...(survey.history || []), ...history] };
}

function refreshRounds(survey) {
  const { phase, run } = survey;
  const next = run ? nextPressure(survey, run) : { ...survey };
  if (survey.roundOrder) next.roundOrder = orderedRounds(next.rounds, survey.roundOrder);
  if (phase !== 'pressure') next.phase = phase;
  return next;
}

function refreshAgenda(survey) {
  const { phase, check } = survey;
  const next = refreshRounds(survey);
  if (phase === 'opening' && !firstMissing(next)) next.phase = 'initial';
  if (!check || phase === 'reveal') return next;
  const verified = nextCheck(next, check.mode, check.ids, check.index);
  return phase === 'verify' ? verified : { ...next, check: verified.check };
}

function recordDirect(survey, id, answer) {
  const answers = { ...survey.answers, [id]: answer };
  if (!survey.answers[id] && !survey.rounds[inquiryKey(byCase.get(id).topic)]) return { ...survey, answers };
  const stale = dependentRounds(survey, id, answer);
  if (!stale.length) return { ...survey, answers };
  const rounds = Object.fromEntries(Object.entries(survey.rounds).filter(([key]) => !stale.includes(key)));
  return { ...archive(survey, stale), answers, rounds };
}

export function changesContinuation(version, before, after) {
  return before.choice !== after.choice || statedCondition(version, before) !== statedCondition(version, after);
}

function replaceAnswer(survey, answer, keepPlace) {
  const { edit } = survey;
  const next = { ...survey, edit: null };
  if (edit.id) return refreshAgenda(recordDirect(next, edit.id, answer));
  const original = survey.rounds[edit.key];
  if (!changesContinuation(survey.version, original.trail[edit.index], answer)) {
    const trail = original.trail.map((row, index) => index === edit.index ? answer : row);
    return { ...next, rounds: { ...next.rounds, [edit.key]: { ...original, trail } } };
  }
  const round = { ...original, trail: [...original.trail.slice(0, edit.index), answer] };
  if (edit.index === 0) delete round.legacyFact;
  const rounds = { ...survey.rounds, [edit.key]: round };
  const updated = { ...archive(next, [edit.key]), rounds };
  if (survey.roundOrder) updated.roundOrder = orderedRounds(rounds, survey.roundOrder);
  if (keepPlace || survey.check || !['pressure', 'result'].includes(survey.phase)) {
    if (roundPrompt(round, updated)) updated.run = scheduleRound(updated.run, edit.key);
    return refreshAgenda(updated);
  }
  if (survey.phase !== 'pressure') return focusRound(updated, edit.key);
  const index = survey.run.keys.indexOf(edit.key);
  if (index < 0) return focusRound(updated, edit.key);
  if (index > survey.run.index) return refreshAgenda(updated);
  return nextPressure(updated, { ...survey.run, index });
}

function submit(survey, event) {
  const prompt = currentPrompt(survey);
  if (!prompt || event.id !== prompt.id) return survey;
  const entry = validAnswer(prompt, event);
  if (!entry) return survey;
  if (prompt.kind !== 'opening') entry.kind = prompt.kind;
  if (survey.edit) {
    const old = prompt.previous;
    if (old.choice === entry.choice && old.note === entry.note) return { ...survey, edit: null };
    return replaceAnswer(survey, entry, event.type === 'revise');
  }
  if (survey.phase === 'pressure') {
    const key = roundKey(survey);
    const round = currentRound(survey);
    const rounds = { ...survey.rounds, [key]: { ...round, trail: [...round.trail, entry] } };
    const next = { ...survey, rounds };
    if (survey.roundOrder || round.start === 'inquiry' || round.start === 'clarify') {
      const order = survey.roundOrder || orderedRounds(survey.rounds, null);
      next.roundOrder = [...order, key];
    }
    const rotate = isScenario(prompt.kind) && ['yes', 'no'].includes(entry.choice);
    return nextPressure(next, rotate ? interleave(next) : survey.run);
  }
  const recorded = recordDirect(survey, prompt.id, entry);
  const next = recorded.rounds === survey.rounds ? recorded : refreshRounds(recorded);
  if (survey.phase === 'opening') {
    next.initialIds = [...survey.initialIds, prompt.id];
    return firstMissing(next) ? next : { ...next, phase: 'initial' };
  }
  const { mode, ids, index, lock } = survey.check;
  if (lock && answered(entry)) {
    const attempt = { ...lock, answer: entry };
    next.attempts = [...survey.attempts, attempt];
    if (mode === 'blind') return { ...next, phase: 'reveal' };
  }
  return nextCheck(next, mode, ids, index + 1);
}

export function reviewAnswer(survey, target) {
  if (target?.type === 'edit' && byCase.has(target.id) && survey.answers[target.id]) {
    return { ...survey, edit: { id: target.id } };
  }
  if (target?.type === 'editRound' && Object.hasOwn(survey.rounds, target.key) && Number.isInteger(target.index)
    && survey.rounds[target.key].trail[target.index]) {
    return { ...survey, edit: { key: target.key, index: target.index } };
  }
  return null;
}

export function reduceSurvey(survey, event) {
  if (event.type === 'restart') return newSurvey();
  if (event.type === 'cancelEdit') return { ...survey, edit: null };
  if (event.type === 'submit') return submit(survey, event);
  if (event.type === 'revise') {
    const selected = reviewAnswer(survey, event.target);
    if (!selected) return survey;
    const revised = submit(selected, event);
    return revised === selected ? survey : revised;
  }
  if (survey.edit) return survey;
  const { phase, check, run } = survey;
  if (event.type === 'report') {
    const next = phase === 'opening' ? 'initial' : 'result';
    return { ...survey, phase: next, check: phase === 'reveal' ? null : check };
  }
  if (event.type === 'edit' || event.type === 'editRound') return reviewAnswer(survey, event) || survey;
  if (phase === 'reveal' && event.type === 'next') {
    const correction = Object.hasOwn(corrections, event.correction) ? event.correction : null;
    const note = typeof event.note === 'string' ? event.note.trim().slice(0, noteLimit) : '';
    const attempts = [...survey.attempts];
    if (correction || note) attempts[attempts.length - 1] = { ...attempts.at(-1), correction, note };
    if (event.stop) return { ...survey, attempts, check: null, phase: 'result' };
    return nextCheck({ ...survey, attempts }, check.mode, check.ids, check.index + 1);
  }
  if (!['initial', 'result'].includes(phase)) return survey;
  if (event.type === 'opening' && firstMissing(survey)) return { ...survey, phase: 'opening', check: null };
  if (event.type === 'initial') return { ...survey, phase: 'initial' };
  if (event.type === 'verify' && ['needs', 'all', 'blind'].includes(event.mode)) return startCheck(survey, event.mode);
  if (event.type === 'resumeCheck' && check) return { ...survey, phase: 'verify' };
  if (event.type === 'pressure') {
    if (event.topic && !byTopic.has(event.topic)) return survey;
    const next = { ...survey, check: null };
    if (event.inquiry) {
      if (event.challenge || !event.topic || !startInquiry(survey, byTopic.get(event.topic))) return survey;
      return focusRound(next, inquiryKey(event.topic));
    }
    if (event.topic) {
      if (event.challenge) return focusRound(next, event.topic + '/critique');
      if (!event.context && startClarification(survey, byTopic.get(event.topic))) {
        return focusRound(next, clarificationKey(event.topic));
      }
      return focusRound(next, event.topic);
    }
    return nextPressure(next, run || { keys: pressureKeys(survey), index: 0 });
  }
  return survey;
}

export function restoreSurvey(raw) {
  const survey = readSurvey(raw);
  if (!survey) return null;
  const edit = raw.edit;
  if (edit?.id) return reduceSurvey(survey, { type: 'edit', id: edit.id });
  if (edit?.key) return reduceSurvey(survey, { type: 'editRound', key: edit.key, index: edit.index });
  return survey;
}
