import {
  answered, byCase, byTopic, decided, historicalEvidence, predict, pressureBasis, previousPrediction, sideFor, surveyVersion,
} from './surveyEvidence.js';
import { casePrompt, promptAt, roundForKey, roundPrompt } from './surveyPrompts.js';
import { firstMissing } from './surveySchedule.js';
import { availableCase, directFormat, isDirect, isLegacySurvey, openingFor, surveyVersions, usesInquiries } from './surveyBank.js';
import { comparableCases } from './surveyRelations.js';
import { inquiryKinds, inquiryStillApplies } from './surveyInquiries.js';
import { clarificationKinds } from './surveyClarification.js';

export const noteLimit = 1000;
export const corrections = {
  condition: '漏掉了我的条件',
  grouping: '这几题不该归在一起',
  changed: '我现在的看法变了',
  reason: '同样的选择，理由不同',
  other: '另有原因',
};

export const newSurvey = (format = directFormat) => ({
  version: surveyVersion, format, phase: 'opening', initialIds: [], answers: {}, rounds: {}, attempts: [],
  run: null, check: null, edit: null,
});

export function validAnswer(prompt, input) {
  if (!prompt || typeof input?.note !== 'string' || input.note.length > noteLimit) return null;
  const { choice } = input;
  const note = input.note.trim();
  if (typeof choice !== 'string') return null;
  if (prompt.kind === 'opening' && (note || !Object.hasOwn(prompt.options, choice))) return null;
  if (choice === 'own' && !note) return null;
  if (choice === 'skip' && note) return null;
  if (!['own', 'skip'].includes(choice) && !Object.hasOwn(prompt.options, choice)) return null;
  const answer = { choice, note };
  if (Object.hasOwn(inquiryKinds, prompt.kind) || Object.hasOwn(clarificationKinds, prompt.kind)) answer.promptId = prompt.id;
  if (prompt.kind === 'interpret') answer.explanation = prompt.scene;
  return answer;
}

const unique = (ids, allowed) => Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length && ids.every(allowed);
const validKey = (key, survey) => typeof key === 'string' && byTopic.has(key.replace(/\/(?:critique|inquiry|clarify)$/, ''))
  && (!key.endsWith('/inquiry') || usesInquiries(survey.version)) && (!key.endsWith('/clarify') || isDirect(survey));
const acceptsCase = (survey, item) => item && (!item.main || isDirect(survey)) && availableCase(item, survey.version);
const validIndex = (list, index) => Number.isInteger(index) && index >= 0 && index < list.length;

export function orderedRounds(rounds, order) {
  const remaining = new Map(Object.entries(rounds).map(([key, round]) => [key, round.trail.length]));
  const keys = [];
  if (Array.isArray(order)) {
    for (const key of order) {
      const count = remaining.get(key);
      if (!count) continue;
      keys.push(key);
      remaining.set(key, count - 1);
    }
  }
  for (const [key, count] of remaining) keys.push(...Array(count).fill(key));
  return keys;
}

function restoreRound(survey, key, saved) {
  if (!validKey(key, survey) || !Array.isArray(saved?.trail)) return null;
  const [topicId, kind] = key.split('/');
  const topic = byTopic.get(topicId);
  if (!unique(saved.refs, id => byCase.has(id) && answered(survey.answers[id]))) return null;
  if (!saved.refs[0].startsWith(topicId + '.')) return null;
  const answers = Object.fromEntries(saved.refs.map(id => [id, survey.answers[id]]));
  const source = { ...survey, answers };
  const round = roundForKey(source, key);
  if (isLegacySurvey(survey.version) && !kind && round && saved.start !== round.start) {
    Object.assign(round, pressureBasis(source, historicalEvidence(source, topic)));
  }
  if (!round || saved.start !== round.start || round.refs.join() !== saved.refs.join()) return null;
  if (topic.missing && saved.trail[0]?.choice === 'facts' && saved.trail[1]?.kind === 'fact') round.legacyFact = true;
  for (const row of saved.trail) {
    const prompt = promptAt(round, survey);
    const entry = validAnswer(prompt, row);
    if (['inquiry', 'clarify'].includes(kind) && (!entry || row.kind !== prompt.kind || row.promptId !== entry.promptId
      || row.explanation !== entry.explanation)) break;
    if (!entry || row.kind !== prompt.kind) return null;
    round.trail.push({ ...entry, kind: prompt.kind });
  }
  return round;
}

function restoreLock(raw, version) {
  const item = byCase.get(raw?.id);
  if (!item || !availableCase(item, version) || item.index < 2 || !['proposition-v1', 'proposition-v2'].includes(raw.rule) || !['yes', 'no'].includes(raw.expected)) return null;
  if (!Array.isArray(raw.basis) || raw.basis.length < 2 || raw.basis.length >= byTopic.get(item.topic).cases.length) return null;
  const ids = raw.basis.map(row => row?.id);
  if (!unique(ids, id => byCase.get(id)?.topic === item.topic && availableCase(byCase.get(id), version) && id !== item.id)) return null;
  if (!isLegacySurvey(version) && !ids.every(id => comparableCases(item, byCase.get(id)))) return null;
  const side = sideFor(item, { choice: raw.expected });
  if (!raw.basis.some(row => row.choice === 'yes') ||
    raw.basis.some(row => !decided(row) || sideFor(byCase.get(row.id), row) !== side)) return null;
  return { id: raw.id, expected: raw.expected, rule: raw.rule, basis: raw.basis.map(({ id, choice }) => ({ id, choice })) };
}

function restoreAttempt(value, version) {
  const lock = restoreLock(value, version);
  if (!lock) return null;
  const answer = validAnswer(casePrompt(byCase.get(lock.id)), value.answer);
  if (!answered(answer)) return null;
  const attempt = { ...lock, answer };
  if (Object.hasOwn(corrections, value.correction) || value.note) {
    attempt.correction = Object.hasOwn(corrections, value.correction) ? value.correction : null;
    attempt.note = typeof value.note === 'string' ? value.note.slice(0, noteLimit) : '';
  }
  return attempt;
}

function restoreCheck(survey, check) {
  if (!['needs', 'all', 'blind'].includes(check?.mode) || !unique(check.ids, id => byCase.has(id)
    && !byCase.get(id).main && availableCase(byCase.get(id), survey.version))) return null;
  if (!validIndex(check.ids, check.index)) return null;
  const { ids, index, mode } = check;
  const id = ids[index];
  const lock = restoreLock(check.lock, survey.version);
  if (check.lock && !lock) return null;
  if (survey.phase === 'reveal') {
    const last = survey.attempts.at(-1);
    if (last?.id !== id || !lock || !answered(survey.answers[id])) return null;
    if (JSON.stringify(restoreLock(last, survey.version)) !== JSON.stringify(lock)) return null;
  } else {
    if (answered(survey.answers[id])) return null;
    const target = byCase.get(id);
    if (lock?.rule === 'proposition-v1') lock.rule = 'proposition-v2';
    const matches = expected => JSON.stringify(expected) === JSON.stringify(lock);
    if (mode !== 'all' && Boolean(lock) !== (mode === 'blind')) return null;
    if (!matches(predict(survey, target)) && !(isLegacySurvey(survey.version) && matches(previousPrediction(survey, target)))) return null;
  }
  return { ids, index, mode, lock };
}

export function restoreRun(survey, run) {
  if (!unique(run?.keys, key => validKey(key, survey)) || !validIndex(run.keys, run.index)) return null;
  const round = survey.rounds[run.keys[run.index]];
  if (!round || !roundPrompt(round, survey)) return null;
  return { keys: run.keys, index: run.index };
}

export function scheduleRound(run, key) {
  if (!run) return { keys: [key], index: 0 };
  const position = run.keys.indexOf(key);
  if (position >= run.index) return run;
  if (position < 0 && run.resume) return { ...run, resume: scheduleRound(run.resume, key) };
  const keys = run.keys.filter(item => item !== key);
  return { ...run, keys: [...keys, key], index: run.index - Number(position >= 0) };
}

function openingIds(survey, saved) {
  const answeredIds = Object.keys(survey.answers);
  const recorded = Array.isArray(saved) ? saved : answeredIds;
  if (isDirect(survey)) {
    return [...new Set([...recorded, ...answeredIds].filter(id => byCase.get(id)?.main && survey.answers[id]))];
  }
  return [...new Set(recorded.filter(id => {
    const item = byCase.get(id);
    if (!item || !survey.answers[id]) return false;
    const opening = openingFor(byTopic.get(item.topic), survey.version);
    return (Array.isArray(saved) ? opening : opening.slice(0, 3)).includes(item);
  }))];
}

export function readSurvey(raw) {
  if (!surveyVersions.includes(raw?.version)) return null;
  if (raw.format !== 'proposition' && !(isDirect(raw) && usesInquiries(raw.version))) return null;
  if (!raw.answers || typeof raw.answers !== 'object') return null;
  const survey = { ...newSurvey(raw.format), version: raw.version };
  for (const id of Object.keys(raw.answers)) {
    const item = byCase.get(id);
    if (!acceptsCase(survey, item)) continue;
    const entry = validAnswer(casePrompt(item), raw.answers[item.id]);
    if (entry) survey.answers[item.id] = entry;
  }
  survey.initialIds = openingIds(survey, raw.initialIds);
  const superseded = [];
  for (const [key, saved] of Object.entries(raw.rounds || {})) {
    const round = restoreRound(survey, key, saved);
    if (!round) continue;
    if (round.start === 'inquiry' && !inquiryStillApplies(round, survey, byTopic.get(round.topic))) {
      if (round.trail.length) {
        const answers = Object.fromEntries(round.refs.map(id => [id, survey.answers[id]]));
        superseded.push({ key, round, answers });
      }
      continue;
    }
    survey.rounds[key] = round;
  }
  if (usesInquiries(survey.version) && Array.isArray(raw.roundOrder)) {
    survey.roundOrder = orderedRounds(survey.rounds, raw.roundOrder);
  }
  if (Array.isArray(raw.history)) {
    const history = [];
    for (const entry of raw.history) {
      if (!validKey(entry?.key, survey) || !Array.isArray(entry.round?.refs)) continue;
      const answers = {};
      for (const id of entry.round.refs) {
        if (!acceptsCase(survey, byCase.get(id))) continue;
        const answer = validAnswer(casePrompt(byCase.get(id)), entry.answers?.[id]);
        if (answer) answers[id] = answer;
      }
      const round = restoreRound({ ...survey, answers }, entry.key, entry.round);
      if (round?.trail.length) history.push({ key: entry.key, round, answers });
    }
    if (history.length) survey.history = history;
  }
  if (superseded.length) survey.history = [...(survey.history || []), ...superseded];
  if (Array.isArray(raw.attempts)) survey.attempts = raw.attempts.map(row => restoreAttempt(row, survey.version)).filter(Boolean);
  survey.run = restoreRun(survey, raw.run);
  const resume = restoreRun(survey, raw.run?.resume);
  if (!survey.run) survey.run = resume;
  else if (resume && !survey.run.keys.includes(resume.keys[resume.index])) survey.run.resume = resume;
  for (const [key, round] of Object.entries(survey.rounds)) {
    if (['inquiry', 'clarify'].includes(round.start) && round.trail.length && roundPrompt(round, survey)) {
      survey.run = scheduleRound(survey.run, key);
    }
  }
  survey.phase = ['opening', 'initial', 'pressure', 'result', 'verify', 'reveal'].includes(raw.phase) ? raw.phase : 'result';
  survey.check = restoreCheck(survey, raw.check);
  if (survey.phase === 'opening' && !firstMissing(survey)) survey.phase = 'initial';
  if (survey.phase === 'pressure' && !survey.run) survey.phase = 'result';
  if (['verify', 'reveal'].includes(survey.phase) && !survey.check) survey.phase = 'result';
  return survey;
}
