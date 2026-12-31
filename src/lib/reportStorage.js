import { edition, schedule } from './adaptive/engine.js';
import { restoreSession } from './adaptive/session.js';
import { publicReport, savedSummary, validPublicReport } from './reportSnapshot.js';
import { restoreSurvey } from './surveyState.js';

const prefix = 'argument-chain-lab:report:v1:';

function keys(storage) {
  return Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(key => key?.startsWith(prefix));
}

function completeReport(survey) {
  if (survey?.edition === edition) return schedule(survey.answers).done;
  return survey?.phase === 'result' && !survey.edit;
}

function restoreReport(survey) {
  const restored = survey?.edition === edition ? restoreSession(survey) : restoreSurvey(survey);
  return completeReport(restored) ? restored : null;
}

function record(storage, key) {
  if (!key.startsWith(prefix)) return null;
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const { savedAt, card: stored, survey } = JSON.parse(raw);
    const card = savedSummary(stored);
    if (!card || !Number.isSafeInteger(savedAt) || !completeReport(survey)) return null;
    return { key, savedAt, card, survey };
  } catch {
    return null;
  }
}

export function storedReports(storage) {
  const reports = [];
  for (const key of keys(storage)) {
    const item = record(storage, key);
    if (!item) continue;
    const survey = restoreReport(item.survey);
    const card = survey ? publicReport(survey) : item.card;
    reports.push({ key, savedAt: item.savedAt, card });
  }
  return reports.sort((a, b) => b.savedAt - a.savedAt);
}

export function savedReportKey(storage, survey) {
  const reports = keys(storage);
  if (!reports.length) return null;
  const content = JSON.stringify(survey.edition === edition ? restoreSession(survey) : survey);
  for (const key of reports) {
    const item = record(storage, key);
    if (item && JSON.stringify(item.survey) === content) return key;
  }
  return null;
}

export function storeReport(storage, survey) {
  if (survey?.edition === edition) survey = restoreSession(survey);
  if (!completeReport(survey)) throw Error('没有可保存的报告。');
  const card = publicReport(survey);
  if (!validPublicReport(card)) throw Error('没有可保存的报告。');
  const existing = savedReportKey(storage, survey);
  if (existing) return existing;
  const savedAt = Date.now();
  const key = prefix + savedAt + '-' + crypto.getRandomValues(new Uint32Array(1))[0];
  storage.setItem(key, JSON.stringify({ savedAt, survey, card }));
  return key;
}

export function readReport(storage, key) {
  const item = record(storage, key);
  if (!item) return null;
  const survey = restoreReport(item.survey);
  if (!survey) return null;
  return { survey, savedAt: item.savedAt };
}

export function clearReports(storage) {
  for (const key of keys(storage)) storage.removeItem(key);
}
