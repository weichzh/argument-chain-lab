import { edition } from './adaptive/engine.js';
import { hasReport, restoreSession } from './adaptive/session.js';
import { publicReport, savedSummary, validPublicReport } from './reportSnapshot.js';
import { restoreSurvey } from './surveyState.js';

const prefix = 'argument-chain-lab:report:v1:';
const legacyEdition = 8;

function keys(storage) {
  return Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key?.startsWith(prefix));
}

function restoreReport(survey) {
  if (survey?.edition === edition) {
    const session = restoreSession(survey);
    return hasReport(session) ? session : null;
  }
  if (!survey || Object.hasOwn(survey, 'edition') || survey.phase !== 'result' || survey.edit) return null;
  const restored = restoreSurvey(survey);
  return restored?.phase === 'result' && !restored.edit ? restored : null;
}

function legacyAnswers(survey) {
  const { answers } = survey;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return false;
  const topics = Object.values(answers);
  return topics.length > 0 && topics.every(rows =>
    Array.isArray(rows) && rows.length > 0 && rows.every(row => typeof row?.text === 'string'));
}

function record(storage, key) {
  if (typeof key !== 'string' || !key.startsWith(prefix)) return null;
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const original = JSON.parse(raw);
    const { savedAt, card: stored, survey: source } = original;
    const card = savedSummary(stored);
    if (!card || !Number.isSafeInteger(savedAt) || Number.isNaN(new Date(savedAt).getTime())) return null;
    if (source?.edition === legacyEdition) {
      return legacyAnswers(source) ? { savedAt, card, survey: source, original } : null;
    }
    const survey = restoreReport(source);
    return survey ? { savedAt, card, survey, source } : null;
  } catch {
    return null;
  }
}

export function storedReports(storage) {
  const reports = [];
  for (const key of keys(storage)) {
    const item = record(storage, key);
    if (!item) continue;
    const card = item.original ? item.card : publicReport(item.survey);
    reports.push({ key, savedAt: item.savedAt, card });
  }
  return reports.sort((a, b) => b.savedAt - a.savedAt);
}

export function savedReportKey(storage, survey) {
  const current = survey?.edition === edition;
  const content = JSON.stringify(current ? restoreSession(survey) : survey);
  for (const key of keys(storage)) {
    const item = record(storage, key);
    if (item && !item.original && JSON.stringify(current ? item.survey : item.source) === content) return key;
  }
  return null;
}

export function storeReport(storage, survey) {
  const restored = restoreReport(survey);
  if (!restored) throw Error('没有可保存的报告。');
  const card = publicReport(restored);
  if (!validPublicReport(card)) throw Error('没有可保存的报告。');
  const existing = savedReportKey(storage, survey);
  if (existing) return existing;
  const savedAt = Date.now();
  const key = prefix + savedAt + '-' + crypto.getRandomValues(new Uint32Array(1))[0];
  storage.setItem(key, JSON.stringify({ savedAt, survey: survey.edition === edition ? restored : survey, card }));
  return key;
}

export function readReport(storage, key) {
  const item = record(storage, key);
  if (!item) return null;
  const { survey, savedAt, original } = item;
  return { survey, savedAt, ...(original && { original }) };
}

export function clearReports(storage) {
  for (const key of keys(storage)) storage.removeItem(key);
}
