import { resultSummary } from './adaptive/summary.js';
import { edition, schedule } from './adaptive/engine.js';
import { evaluateAdaptive } from './adaptive/scoring.js';
import { reportDomains } from '../data/reportDomains.js';
import { subjectTone } from './reportSubjects.js';
import { chartSummary, validChart } from './reportChart.js';
import { shareSummary } from './referencePolicy.js';
import { profile } from './surveyReport.js';
import { endorsement } from './surveyFindings.js';

const withheld = '\uFFFC';
const withoutNote = row => ({ choice: row.choice, note: row.note ? withheld : '' });

function publicProfile(survey) {
  const answers = Object.fromEntries(Object.entries(survey.answers).map(([id, row]) => [id, withoutNote(row)]));
  const rounds = Object.fromEntries(Object.entries(survey.rounds).map(([key, round]) => [key, {
    topic: round.topic, start: round.start, refs: round.refs, legacyFact: round.legacyFact,
    trail: round.trail.map(row => ({ kind: row.kind, explanation: row.explanation, ...withoutNote(row) })),
  }]));
  return profile({ version: survey.version, format: survey.format, initialIds: survey.initialIds, answers, rounds, attempts: [] });
}

function excerpt(match) {
  return { name: match.name, agreement: match.agreement[0].text };
}

function fieldExcerpt(field, groups) {
  if (field.match) return { title: field.title, ...excerpt(field.match) };
  const [signal] = field.signals;
  if (!signal) return null;
  const group = groups.find(row => row.topic.id === signal.id);
  if (group.main) return { title: field.title, name: group.topic.title, agreement: group.main.item.statement + ' ' + group.direction };
  return { title: field.title, name: signal.direction, agreement: '支持「' + endorsement(group).item.short + '」' };
}

export function fieldSummary(field, groups) {
  return shareSummary({ selected: true, overall: null, field: fieldExcerpt(field, groups) });
}

const compactDirections = {
  power: ['定期选举授权', '可免定期选举'],
  income: ['税收再分配', '不以税收缩小差距'],
  speech: ['表达自由', '限制贬损言论'],
  universal: ['普发育儿补贴', '育儿补贴限低收入户'],
  wage: ['法定最低工资', '不设最低工资'],
  welfare: ['政府保障基本生活', '政府无须兜底'],
  court: ['法院裁决违宪争议', '议会裁决违宪争议'],
  world: ['遵守仲裁裁决', '本国保留决定权'],
  migration: ['永久居民可申请福利', '福利限本国公民'],
};

function fieldRows({ fields, groups }) {
  const byId = new Map(groups.map(group => [group.topic.id, group]));
  return fields.map(field => {
    if (!field.signals.length) return [{ text: field.tendency, tone: '' }];
    const rows = [];
    for (const { id } of field.signals) {
      const group = byId.get(id);
      if (!group.clarified?.confirmed || group.status === 'conditional') continue;
      const labels = compactDirections[id] || group.topic.poles;
      rows.push({ text: labels[group.side === 'a' ? 0 : 1], tone: subjectTone(group) });
    }
    return rows.length ? rows : [{ text: '尚未确定', tone: '' }];
  });
}

export function publicReport(survey) {
  if (survey.edition !== edition) {
    const { overall, fields, groups } = publicProfile(survey);
    const first = fields.find(field => field.match) || fields.find(field => field.signals.length);
    if (!overall && first) return fieldSummary(first, groups);
    return shareSummary({ selected: false, overall: overall && excerpt(overall), field: null });
  }
  const { position, score } = evaluateAdaptive(survey.answers);
  const { title, idea, type } = resultSummary(schedule(survey.answers), score, position);
  const match = position.overall || position.match;
  const field = match && position.fields.find(row => row.match?.name === match.name);
  const headline = position.overall ? title : (field?.title || type) + ' · ' + title;
  return { headline, idea, fields: fieldRows(position), chart: chartSummary(position.groups) };
}

const summaryTitles = ['全国治理', '你支持的安排', '当前结果'];
export const agreementLabel = title => summaryTitles.includes(title) ? '说明' : '认同';

export function headlineParts(headline) {
  const field = [...reportDomains.map(row => row.title), '初步参照', ...summaryTitles]
    .find(title => headline.startsWith(title + ' · '));
  if (!field) return { title: '', name: headline };
  return { title: field, name: headline.slice(field.length + 3) };
}

const limits = { headline: 24, agreement: 120 };
const posterLimits = { headline: 24, idea: 64, fields: validTable, chart: validChart };
const signalLimits = { text: 24, tone: 9 };
const tones = new Set(['left', 'right', 'liberty', 'authority', 'open']);
const legacyLimits = { headline: 24, scope: 36, idea: 120, agreement: 120, label: 4, limit: 196, codes: 12 };
const legacyLabels = new Set(['', '取舍', '条件', '坚持', '保留', '初答', '补答']);

function validTable(fields) {
  return Array.isArray(fields) && fields.length === reportDomains.length && fields.every((row, index) =>
    Array.isArray(row) && row.length >= 1 && row.length <= (reportDomains[index].id === 'economy' ? 3 : 2)
    && row.every(item => validFields(item, signalLimits) && item.text
      && (item.tone ? tones.has(item.tone) && item.text.length <= 9 : row.length === 1)));
}

function validFields(card, schema) {
  if (!card || typeof card !== 'object' || Array.isArray(card) || Object.keys(card).length !== Object.keys(schema).length) return false;
  return Object.entries(schema).every(([key, limit]) => {
    if (!Object.hasOwn(card, key)) return false;
    const value = card[key];
    if (typeof limit === 'function') return limit(value);
    return typeof value === 'string' && value.length <= limit
      && value === value.trim() && !/[\p{Cc}\p{Cf}\uFFFC]/u.test(value);
  });
}

export function validPublicReport(card) {
  return Boolean(card?.headline) && (validFields(card, limits) || (validFields(card, posterLimits) && Boolean(card.idea)));
}

function legacySummary(card) {
  if (!card?.headline || !validFields(card, legacyLimits) || !legacyLabels.has(card.label) || Boolean(card.limit) !== Boolean(card.label)
    || !/^[abABiqnepcgvrdusx]{12}$/.test(card.codes)) return null;
  return { headline: card.headline, agreement: card.agreement };
}

export function savedSummary(card) {
  return validPublicReport(card) ? card : legacySummary(card);
}

export const reportHash = '#report=';
const schemas = { 1: legacyLimits, 2: limits, 3: posterLimits };

function tokenFor(fields) {
  const bytes = new TextEncoder().encode(JSON.stringify(fields));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function encodeReport(card) {
  if (!validPublicReport(card)) throw Error('报告摘要不完整。');
  if (card.chart) return reportHash + '3.' + tokenFor([card.headline, card.idea, card.fields, card.chart]);
  return reportHash + '2.' + tokenFor([card.headline, card.agreement]);
}

export function decodeReport(hash) {
  if (typeof hash !== 'string' || hash.length > 3072) return null;
  const match = /^#report=([123])\.([\w-]+)$/.exec(hash);
  if (!match) return null;
  const [, version, token] = match;
  try {
    const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
    const fields = JSON.parse(json);
    const names = Object.keys(schemas[version]);
    if (!Array.isArray(fields) || fields.length !== names.length) return null;
    if (tokenFor(fields) !== token) return null;
    const card = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
    if (version === '1') return legacySummary(card);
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
