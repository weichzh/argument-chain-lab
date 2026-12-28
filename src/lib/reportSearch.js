import { reportDomains } from '../data/reportDomains.js';
import { topicAnswers } from './reportAnswers.js';
import { overallReading, readingFindings } from './reportReading.js';
import { subjectSections } from './reportSubjects.js';
import { pressureSummary } from './surveySummary.js';

function topicDocument(survey, group, item, section, initial) {
  const { rows, rounds } = topicAnswers(survey, group, initial);
  const page = { kind: 'topic', domain: section.domain, topic: item.id };
  const lines = [];
  const add = (text, answer) => {
    if (text) lines.push({ text, answer });
  };
  for (const round of rounds) {
    add(round.context);
    for (const row of round.rows) {
      for (const note of row.notes) add(note, row.id);
      add(row.label + ' · ' + row.text + ' ' + row.choice, row.id);
    }
  }
  for (const row of rows) {
    add(row.label, row.id);
    for (const note of row.notes) add(note, row.id);
    add(row.text + ' ' + row.choice, row.id);
    add(row.choice + '「' + row.short + '」', row.id);
  }
  if (!initial) add(pressureSummary(group));
  if (group.status === 'varied') add(group.topic.distinction);
  add(item.question);
  add([item.title, item.label, item.direction, ...item.poles].join(' · '));
  add(reportDomains.find(domain => domain.id === section.domain).title + ' · ' + section.title);
  return { id: item.id, title: item.title, page, lines };
}

function referenceDocuments(position) {
  const summaries = [];
  const findings = new Map();
  const include = (title, { rows, other }) => {
    for (const row of [...rows, ...other]) {
      if (row.label === '认同' || findings.has(row.text)) continue;
      const field = reportDomains.find(domain => domain.id === row.domain);
      const page = { kind: 'finding', row };
      findings.set(row.text, {
        id: 'finding-' + findings.size, title: (field?.title || title) + ' · ' + row.label, page,
        lines: [{ text: row.label + ' · ' + row.text }, ...(row.detail ? [{ text: row.detail }] : [])],
      });
    }
  };
  const add = (page, title, match) => {
    if (!match) return;
    const id = page.domain || page.kind;
    const text = [title, match.scope, match.name, match.idea, ...match.agreement.map(row => '认同 · ' + row.text)];
    summaries.push({ id, title: title + ' · ' + match.name, page, lines: text.filter(Boolean).map(text => ({ text })) });
  };
  add({ kind: 'overall' }, '跨领域参照', position.overall);
  if (position.overall) include('跨领域参照', readingFindings(overallReading(position)));
  for (const field of position.fields) {
    add({ kind: 'field', domain: field.id }, field.title, field.match);
    include(field.title, readingFindings(position, field));
  }
  include(position.match?.name || '判断依据', readingFindings(position));
  if (position.match && position.match.name !== position.overall?.name
    && !position.fields.some(field => field.match?.name === position.match.name ||
      field.references.some(reference => reference.name === position.match.name))) {
    const { name, idea, agreement: [row] } = position.match;
    const title = position.match.scope || position.coverage.join('、');
    const text = [name, idea, row.text].filter(Boolean).join(' · ');
    add({ kind: 'finding', row: { ...row, text } }, title, position.match);
  }
  return [...summaries, ...findings.values()];
}

export function reportDocuments(survey, position, initial) {
  const groups = new Map(position.groups.map(group => [group.topic.id, group]));
  const documents = initial ? [] : referenceDocuments(position);
  for (const section of subjectSections(position.groups)) {
    for (const item of section.items) {
      if (item.kind === 'empty') continue;
      documents.push(topicDocument(survey, groups.get(item.id), item, section, initial));
    }
  }
  return documents;
}

export function searchReport(documents, query) {
  const term = query.trim().toLowerCase();
  if (!term) return [];
  const hits = [];
  for (const { id, title, page, lines } of documents) {
    const matched = lines.filter(row => row.text.toLowerCase().includes(term));
    const [line] = matched;
    if (!line) continue;
    const index = line.text.toLowerCase().indexOf(term);
    const start = Math.max(0, index - 14);
    const end = index + term.length;
    const before = (start ? '…' : '') + line.text.slice(start, index);
    const after = line.text.slice(end, end + 28) + (end + 28 < line.text.length ? '…' : '');
    const answers = [...new Set(matched.map(row => row.answer).filter(Boolean))];
    const target = answers.length ? { ...page, answers } : page;
    hits.push({ id, title, page: target, before, match: line.text.slice(index, end), after });
  }
  return hits;
}
