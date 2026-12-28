import { answered, byCase, byTopic, decided, predict, sideFor, surveyVersion } from './surveyEvidence.js';
import { casePrompt, promptAt, roundPrompt, startRound } from './surveyPrompts.js';
import { firstMissing } from './surveySchedule.js';

export const noteLimit = 1000;
export const corrections = {
  condition: '漏掉了我的条件',
  grouping: '这几题不该归在一起',
  changed: '我现在的看法变了',
  reason: '同样的选择，理由不同',
  other: '另有原因',
};

export const newSurvey = () => ({
  version: surveyVersion, format: 'proposition', phase: 'opening', initialIds: [], answers: {}, rounds: {}, attempts: [],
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
  return { choice, note };
}

const unique = (ids, allowed) => Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length && ids.every(allowed);
const validKey = key => typeof key === 'string' && byTopic.has(key.replace(/\/critique$/, ''));
const validIndex = (list, index) => Number.isInteger(index) && index >= 0 && index < list.length;

function restoreRound(survey, key, saved) {
  if (!validKey(key) || !Array.isArray(saved?.trail)) return null;
  const [topicId, kind] = key.split('/');
  const topic = byTopic.get(topicId);
  if (!unique(saved.refs, id => byCase.has(id) && answered(survey.answers[id]))) return null;
  if (!saved.refs[0].startsWith(topicId + '.')) return null;
  const answers = Object.fromEntries(saved.refs.map(id => [id, survey.answers[id]]));
  const round = startRound({ ...survey, answers }, topic, kind === 'critique');
  if (!round || saved.start !== round.start || round.refs.join() !== saved.refs.join()) return null;
  if (topic.missing && saved.trail[0]?.choice === 'facts' && saved.trail[1]?.kind === 'fact') round.legacyFact = true;
  for (const row of saved.trail) {
    const prompt = promptAt(round, survey);
    const entry = validAnswer(prompt, row);
    if (!entry || row.kind !== prompt.kind) return null;
    round.trail.push({ ...entry, kind: prompt.kind });
  }
  return round;
}

function restoreLock(raw) {
  const item = byCase.get(raw?.id);
  if (!item || item.index < 2 || !['proposition-v1', 'proposition-v2'].includes(raw.rule) || !['yes', 'no'].includes(raw.expected)) return null;
  if (!Array.isArray(raw.basis) || raw.basis.length < 2 || raw.basis.length >= byTopic.get(item.topic).cases.length) return null;
  const ids = raw.basis.map(row => row?.id);
  if (!unique(ids, id => byCase.get(id)?.topic === item.topic && id !== item.id)) return null;
  const side = sideFor(item, { choice: raw.expected });
  if (!raw.basis.some(row => row.choice === 'yes') ||
    raw.basis.some(row => !decided(row) || sideFor(byCase.get(row.id), row) !== side)) return null;
  return { id: raw.id, expected: raw.expected, rule: raw.rule, basis: raw.basis.map(({ id, choice }) => ({ id, choice })) };
}

function restoreAttempt(value) {
  const lock = restoreLock(value);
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
  if (!['needs', 'all', 'blind'].includes(check?.mode) || !unique(check.ids, id => byCase.has(id))) return null;
  if (!validIndex(check.ids, check.index)) return null;
  const { ids, index, mode } = check;
  const id = ids[index];
  const lock = restoreLock(check.lock);
  if (check.lock && !lock) return null;
  if (survey.phase === 'reveal') {
    const last = survey.attempts.at(-1);
    if (last?.id !== id || !lock || !answered(survey.answers[id])) return null;
    if (JSON.stringify(restoreLock(last)) !== JSON.stringify(lock)) return null;
  } else {
    if (answered(survey.answers[id])) return null;
    const expected = predict(survey, byCase.get(id));
    if (lock?.rule === 'proposition-v1' && expected) lock.rule = expected.rule;
    if (JSON.stringify(expected) !== JSON.stringify(lock) || (mode !== 'all' && Boolean(lock) !== (mode === 'blind'))) return null;
  }
  return { ids, index, mode, lock };
}

export function restoreRun(survey, run) {
  if (!unique(run?.keys, validKey) || !validIndex(run.keys, run.index)) return null;
  const round = survey.rounds[run.keys[run.index]];
  if (!round || !roundPrompt(round, survey)) return null;
  return { keys: run.keys, index: run.index };
}

export function readSurvey(raw) {
  if (![surveyVersion, '2.0.1'].includes(raw?.version) || raw.format !== 'proposition' || !raw.answers || typeof raw.answers !== 'object') return null;
  const survey = { ...newSurvey(), version: raw.version };
  for (const id of Object.keys(raw.answers)) {
    const item = byCase.get(id);
    if (!item) continue;
    const entry = validAnswer(casePrompt(item), raw.answers[item.id]);
    if (entry) survey.answers[item.id] = entry;
  }
  const ids = Array.isArray(raw.initialIds) ? raw.initialIds : Object.keys(raw.answers).filter(id => byCase.get(id)?.index < 3);
  survey.initialIds = [...new Set(ids.filter(id => byCase.get(id)?.index < 6 && survey.answers[id]))];
  for (const [key, saved] of Object.entries(raw.rounds || {})) {
    const round = restoreRound(survey, key, saved);
    if (round) survey.rounds[key] = round;
  }
  if (Array.isArray(raw.history)) {
    const history = [];
    for (const entry of raw.history) {
      if (!validKey(entry?.key) || !Array.isArray(entry.round?.refs)) continue;
      const answers = {};
      for (const id of entry.round.refs) {
        if (!byCase.has(id)) continue;
        const answer = validAnswer(casePrompt(byCase.get(id)), entry.answers?.[id]);
        if (answer) answers[id] = answer;
      }
      const round = restoreRound({ ...survey, answers }, entry.key, entry.round);
      if (round?.trail.length) history.push({ key: entry.key, round, answers });
    }
    if (history.length) survey.history = history;
  }
  if (Array.isArray(raw.attempts)) survey.attempts = raw.attempts.map(restoreAttempt).filter(Boolean);
  survey.run = restoreRun(survey, raw.run);
  const resume = restoreRun(survey, raw.run?.resume);
  if (survey.run && resume && !survey.run.keys.includes(resume.keys[resume.index])) survey.run.resume = resume;
  survey.phase = ['opening', 'initial', 'pressure', 'result', 'verify', 'reveal'].includes(raw.phase) ? raw.phase : 'result';
  survey.check = restoreCheck(survey, raw.check);
  if (survey.phase === 'opening' && !firstMissing(survey)) survey.phase = 'initial';
  if (survey.phase === 'pressure' && !survey.run) survey.phase = 'result';
  if (['verify', 'reveal'].includes(survey.phase) && !survey.check) survey.phase = 'result';
  return survey;
}
