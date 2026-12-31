import { restoreSession } from './adaptive/session.js';
import { clearReports } from './reportStorage.js';

const version = 10;
const progressKey = number => 'argument-chain-lab:progress:v' + number;
const archiveKeys = Array.from({ length: version - 1 }, (_, index) => progressKey(index + 1));
const draftPrefix = 'argument-chain-lab:draft:v' + version + ':';
export const STORAGE_KEY = progressKey(version);

export function emptyProgress() {
  return { storageVersion: version, view: 'landing' };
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
  const { adaptive: source, view, archive, storageVersion, ...previous } = stored;
  const adaptive = restoreSession(source);
  const state = emptyProgress();
  if (adaptive) state.adaptive = adaptive;
  if (['landing', 'skill', 'method'].includes(view) || (view === 'adaptive' && adaptive)) state.view = view;
  if (source && !adaptive) return { ...state, archive: stored };
  if (Object.values(previous).some(Boolean)) {
    state.archive = { storageVersion, view, ...previous, ...(archive && { archive }) };
  } else if (archive) state.archive = archive;
  return state;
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
