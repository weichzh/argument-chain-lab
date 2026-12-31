import { restoreSession } from './adaptive/session.js';
import { clearReports } from './reportStorage.js';
import { restoreSurvey } from './surveyState.js';

const version = 10;
const progressKey = number => 'argument-chain-lab:progress:v' + number;
const archiveKeys = Array.from({ length: version - 1 }, (_, index) => progressKey(index + 1));
const draftPrefix = 'argument-chain-lab:draft:v' + version + ':';
export const STORAGE_KEY = progressKey(version);
export const sessionDraftKey = id => draftPrefix + id;

export function emptyProgress() {
  return { storageVersion: version, view: 'landing', survey: null };
}

function readRecord(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function loadProgress(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return emptyProgress();
  const stored = readRecord(raw);
  if (stored?.storageVersion !== version) return { ...emptyProgress(), archive: raw };
  const { survey: source, ...otherRecords } = stored;
  let survey;
  try {
    survey = restoreSurvey(source);
  } catch {
    return { ...emptyProgress(), archive: stored };
  }
  const adaptive = restoreSession(stored.adaptive);
  const visible = Boolean(adaptive && stored.view === 'adaptive') || ['landing', 'skill', 'method'].includes(stored.view) || (survey && stored.view === 'survey');
  const state = { ...emptyProgress(), survey, view: visible ? stored.view : 'landing' };
  if (adaptive) state.adaptive = adaptive;
  if (stored.adaptive && !adaptive) return { ...state, archive: stored };
  const hasRecords = stored.surveyArchive || stored.legacyArchive || stored.stanceTest || stored.modelVersion
    || stored.startedAt || stored.answerLog?.length || Object.keys(stored.policyResults || {}).length;
  if (source && !survey) return { ...state, archive: stored };
  if (hasRecords) return { ...state, archive: otherRecords };
  return stored.archive ? { ...state, archive: stored.archive } : state;
}

export function archivedRecords(storage, archive) {
  const records = {};
  for (const key of archiveKeys) {
    const raw = storage.getItem(key);
    if (raw !== null) records[key] = readRecord(raw);
  }
  if (archive) records[STORAGE_KEY] = archive;
  return records;
}

export function clearProgress(storage, drafts) {
  clearReports(storage);
  for (const key of [...archiveKeys, STORAGE_KEY]) storage.removeItem(key);
  for (let i = drafts.length - 1; i >= 0; i--) {
    const key = drafts.key(i);
    if (key?.startsWith(draftPrefix)) drafts.removeItem(key);
  }
}
