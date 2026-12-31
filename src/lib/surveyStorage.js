import { restoreSession } from './adaptive/session.js';
import { clearReports } from './reportStorage.js';

const version = 11;
const progressKey = number => 'argument-chain-lab:progress:v' + number;
const archiveKeys = Array.from({ length: version - 1 }, (_, index) => progressKey(index + 1));
const draftPrefixes = ['argument-chain-lab:draft:v10:', 'argument-chain-lab:draft:v11:'];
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
  if (raw === null) return emptyProgress();
  const stored = readRecord(raw);
  if (stored?.storageVersion !== version) return { ...emptyProgress(), archive: raw };
  const { adaptive: source, view, archive, ...previous } = stored;
  const adaptive = restoreSession(source);
  const state = emptyProgress();
  if (adaptive) state.adaptive = adaptive;
  const validView = ['landing', 'skill', 'method'].includes(view) || (view === 'adaptive' && adaptive);
  if (validView) state.view = view;
  if (!validView || (Object.hasOwn(stored, 'adaptive') && !adaptive) || Object.keys(previous).some(key => key !== 'storageVersion')) {
    state.archive = stored;
  } else if (archive !== undefined) state.archive = archive;
  return state;
}

export function archivedRecords(storage, archive) {
  const records = {};
  for (const key of archiveKeys) {
    const raw = storage.getItem(key);
    if (raw !== null) records[key] = readRecord(raw);
  }
  if (archive !== undefined) records[STORAGE_KEY] = archive;
  return records;
}

export function clearProgress(storage, drafts) {
  clearReports(storage);
  for (const key of [...archiveKeys, STORAGE_KEY]) storage.removeItem(key);
  for (const target of [storage, drafts]) {
    for (let i = target.length - 1; i >= 0; i--) {
      const key = target.key(i);
      if (draftPrefixes.some(prefix => key?.startsWith(prefix))) target.removeItem(key);
    }
  }
}
