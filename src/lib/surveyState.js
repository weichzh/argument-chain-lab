import {
  answered, byCase, byTopic, planPressure, predict, progress, variedOrder,
} from './surveyEvidence.js';
import { corrections, newSurvey, noteLimit, readSurvey, validAnswer } from './surveyRecords.js';
import { firstMissing } from './surveySchedule.js';
import { casePrompt, promptAt, roundPrompt, startRound } from './surveyPrompts.js';

export { corrections, newSurvey, noteLimit };

export { firstMissing } from './surveySchedule.js';
export const roundKey = survey => survey.edit?.key || survey.run?.keys[survey.run.index];
export const currentRound = survey => survey.rounds[roundKey(survey)];
export const roundRows = (survey, round) => round.trail.map((row, i) => ({
  ...promptAt({ ...round, trail: round.trail.slice(0, i) }, survey), ...row,
}));

export function currentPrompt(survey) {
  const { phase, edit, check } = survey;
  if (edit?.id) return { ...casePrompt(byCase.get(edit.id)), previous: survey.answers[edit.id] };
  if (edit?.key) {
    const round = survey.rounds[edit.key];
    return { ...promptAt({ ...round, trail: round.trail.slice(0, edit.index) }, survey), previous: round.trail[edit.index] };
  }
  if (phase === 'opening') return casePrompt(firstMissing(survey));
  if (phase === 'pressure') return roundPrompt(currentRound(survey), survey);
  if (phase === 'verify') return casePrompt(byCase.get(check.ids[check.index]));
  return null;
}

function pendingRound(survey, run, focusedKey) {
  if (!run) return null;
  for (let index = run.index; index < run.keys.length; index++) {
    const key = run.keys[index];
    if (key === focusedKey) continue;
    const [id, kind] = key.split('/');
    const round = survey.rounds[key] || startRound(survey, byTopic.get(id), kind === 'critique');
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
  if (run?.resume?.keys[run.resume.index] === key) return nextPressure(survey, run.resume);
  const focused = { keys: [key], index: 0 };
  if (run) focused.resume = run.resume || run;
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
    if (!answer || key.endsWith('/critique')) return false;
    const topic = byTopic.get(round.topic);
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

function refreshAgenda(survey) {
  const { phase, run, check } = survey;
  const next = run ? nextPressure(survey, run) : { ...survey };
  if (phase === 'pressure') return next;
  next.phase = phase;
  if (phase === 'opening' && !firstMissing(next)) next.phase = 'initial';
  if (!check || phase === 'reveal') return next;
  const verified = nextCheck(next, check.mode, check.ids, check.index);
  return phase === 'verify' ? verified : { ...next, check: verified.check };
}

function replaceAnswer(survey, answer, keepPlace) {
  const { edit } = survey;
  const next = { ...survey, edit: null };
  if (edit.id) {
    const stale = dependentRounds(survey, edit.id, answer);
    const rounds = Object.fromEntries(Object.entries(survey.rounds).filter(([key]) => !stale.includes(key)));
    const answers = { ...survey.answers, [edit.id]: answer };
    return refreshAgenda({ ...archive(next, stale), answers, rounds });
  }
  const original = survey.rounds[edit.key];
  if (original.trail[edit.index].choice === answer.choice) {
    const trail = original.trail.map((row, index) => index === edit.index ? answer : row);
    return { ...next, rounds: { ...next.rounds, [edit.key]: { ...original, trail } } };
  }
  const round = { ...original, trail: [...original.trail.slice(0, edit.index), answer] };
  if (edit.index === 0) delete round.legacyFact;
  const rounds = { ...survey.rounds, [edit.key]: round };
  const updated = { ...archive(next, [edit.key]), rounds };
  if (keepPlace || survey.check || !['pressure', 'result'].includes(survey.phase)) return refreshAgenda(updated);
  if (survey.phase !== 'pressure') return focusRound(updated, edit.key);
  const index = survey.run.keys.indexOf(edit.key);
  if (index < 0) return focusRound(updated, edit.key);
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
    return nextPressure({ ...survey, rounds }, survey.run);
  }
  const next = { ...survey, answers: { ...survey.answers, [prompt.id]: entry } };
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
    if (event.topic) return focusRound(next, event.topic + (event.challenge ? '/critique' : ''));
    return nextPressure(next, run || { keys: planPressure(survey), index: 0 });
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
