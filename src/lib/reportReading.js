import { domainOf, reportDomains } from '../data/reportDomains.js';
import { byCase } from './surveyEvidence.js';
import { subjectSections } from './reportSubjects.js';

function evidenceTopics(entries) {
  const topics = entries.flatMap(entry => entry.evidence.map(row => byCase.get(row.id)?.topic));
  return new Set(topics.filter(Boolean));
}

export function readingOrder(groups, overall) {
  const sections = subjectSections(groups);
  const subjects = sections.flatMap(section => section.items);
  const covered = evidenceTopics(overall?.agreement || []);
  const related = subjects.filter(item => covered.has(item.id));
  const areas = reportDomains.map(({ id, title }) => {
    const local = sections.filter(section => section.domain === id);
    const columns = local.map(section => ({
      ...section, items: section.items.filter(item => item.kind !== 'empty'),
    })).filter(section => section.items.length);
    const unseen = local.flatMap(section => section.items.filter(item => item.kind === 'empty'));
    return { id, title, columns, unseen, items: [...columns.flatMap(column => column.items), ...unseen] };
  });
  return { subjects, related, areas };
}

export function adjacentPages(order, page, parent) {
  if (page.kind === 'field') return order.areas;
  if (parent?.kind === 'field') return order.areas.find(area => area.id === parent.domain).items;
  if (parent?.kind === 'index') return order.areas.flatMap(area => area.items);
  if (parent?.kind === 'overall') return order.related;
  return order.subjects;
}

function referenceRows(position, field) {
  const match = field ? field.match : position.match;
  const scoped = (field?.references || []).map(reference => ({
    label: '参照',
    text: [reference.name, reference.scope].filter(Boolean).join(' · '),
    detail: reference.agreement[0].text,
    evidence: reference.agreement[0].evidence,
  }));
  if (field && !match) return scoped;
  const reflection = !field || match.name === position.match?.name ? position.reflection : null;
  const limits = reflection?.entries || match?.limits || [];
  const coverage = field ? [field.title] : position.coverage;
  const rows = (match?.agreement || []).map(entry => ({ ...entry, label: '认同' }));
  for (const entry of limits) {
    const topics = evidenceTopics([entry]);
    const domains = new Set([...topics].map(id => domainOf.get(id)));
    const area = domains.size === 1 && reportDomains.find(row => domains.has(row.id));
    const separate = match && area && !coverage.includes(area.title);
    const label = reflection?.label || entry.label || '保留';
    const text = separate && label === '取舍' ? entry.text.replace(/^也支持「/, '支持「') : entry.text;
    rows.push({ ...entry, text, label, domain: separate ? area.id : null });
  }
  return [...rows, ...scoped];
}

export function overallReading(position) {
  const { overall } = position;
  if (!overall || overall === position.match) return position;
  return { ...position, match: overall, coverage: overall.coverage, idea: overall.idea, reflection: null };
}

export function readingFindings(position, field) {
  const main = referenceRows(position);
  const rows = (field ? referenceRows(position, field) : main).filter(row => !row.domain);
  const other = main.filter(row => row.domain && (!field || row.domain === field.id && !rows.some(item => item.text === row.text)));
  return { rows, other };
}
