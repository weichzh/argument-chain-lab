import { profile } from './surveyReport.js';
import { endorsement } from './surveyFindings.js';

const withheld = '\uFFFC';
const withoutNote = row => ({ choice: row.choice, note: row.note ? withheld : '' });

function publicProfile(survey) {
  const answers = Object.fromEntries(Object.entries(survey.answers).map(([id, row]) => [id, withoutNote(row)]));
  const rounds = Object.fromEntries(Object.entries(survey.rounds).map(([key, round]) => [key, {
    topic: round.topic, start: round.start, refs: round.refs, legacyFact: round.legacyFact,
    trail: round.trail.map(row => ({ kind: row.kind, ...withoutNote(row) })),
  }]));
  return profile({ version: survey.version, initialIds: survey.initialIds, answers, rounds, attempts: [] });
}

function summary({ headline, match }) {
  return { headline, agreement: match?.agreement[0]?.text || '' };
}

export function publicReport(survey) {
  return summary(publicProfile(survey));
}

function fieldSummary(field, groups) {
  if (field.match) return summary({ headline: field.match.name, match: field.match });
  const [signal] = field.signals;
  if (!signal) return { headline: '还没有明确的流派', agreement: '' };
  const group = groups.find(row => row.topic.id === signal.id);
  return { headline: signal.direction, agreement: '支持「' + endorsement(group).item.short + '」' };
}

export function shareChoices(survey) {
  const position = publicProfile(survey);
  const fields = new Map(position.fields.map(field => [field.id, fieldSummary(field, position.groups)]));
  return { main: summary(position), fields };
}

const limits = { headline: 24, agreement: 120 };
const legacyLimits = { headline: 24, scope: 36, idea: 120, agreement: 120, label: 4, limit: 196, codes: 12 };
const legacyLabels = new Set(['', '取舍', '条件', '坚持', '保留', '初答', '补答']);

function validFields(card, schema) {
  if (!card || typeof card !== 'object' || Array.isArray(card) || Object.keys(card).length !== Object.keys(schema).length) return false;
  return Boolean(card.headline) && Object.entries(schema).every(([key, size]) =>
    Object.hasOwn(card, key) && typeof card[key] === 'string' && card[key].length <= size
    && card[key] === card[key].trim() && !/[\p{Cc}\p{Cf}\uFFFC]/u.test(card[key]));
}

export function validPublicReport(card) {
  return validFields(card, limits);
}

function legacySummary(card) {
  if (!validFields(card, legacyLimits) || !legacyLabels.has(card.label) || Boolean(card.limit) !== Boolean(card.label)
    || !/^[abABiqnepcgvrdusx]{12}$/.test(card.codes)) return null;
  return { headline: card.headline, agreement: card.agreement };
}

export function savedSummary(card) {
  return validPublicReport(card) ? card : legacySummary(card);
}

export const reportHash = '#report=';
const prefix = reportHash + '2.';
const legacyPrefix = reportHash + '1.';

function tokenFor(fields) {
  const bytes = new TextEncoder().encode(JSON.stringify(fields));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function encodeReport(card) {
  if (!validPublicReport(card)) throw Error('报告摘要不完整。');
  return prefix + tokenFor([card.headline, card.agreement]);
}

export function decodeReport(hash) {
  if (typeof hash !== 'string' || hash.length > 3072) return null;
  const legacy = hash.startsWith(legacyPrefix);
  if (!legacy && !hash.startsWith(prefix)) return null;
  const token = hash.slice(legacy ? legacyPrefix.length : prefix.length);
  if (!/^[\w-]+$/.test(token)) return null;
  try {
    const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
    const fields = JSON.parse(json);
    const names = Object.keys(legacy ? legacyLimits : limits);
    if (!Array.isArray(fields) || fields.length !== names.length || !fields.every(field => typeof field === 'string')) return null;
    if (tokenFor(fields) !== token) return null;
    const card = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
    if (legacy) return legacySummary(card);
    return validPublicReport(card) ? card : null;
  } catch {
    return null;
  }
}

export function siteAddress(address) {
  try {
    const url = new URL(address);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    return url.origin + url.pathname.replace(/\/index\.html$/, '/');
  } catch {
    return '';
  }
}
