import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { domainOf, reportDomains } from '../data/reportDomains.js';
import { adjacentPages, overallReading, readingFindings, readingOrder } from '../lib/reportReading.js';
import { pastExcerpt } from '../lib/surveyReport.js';
import { additionalSummary } from '../lib/surveySummary.js';
import { roundSubject } from '../lib/surveyEvidence.js';
import TopicDirectory, { RelatedTopics } from './TopicDirectory.jsx';
import { reportDocuments, searchReport } from '../lib/reportSearch.js';
import ReportSearch from './ReportSearch.jsx';
import TopicAnswers from './TopicAnswers.jsx';

function FindingLinks({ reader, rows, domain }) {
  return rows.map((row, index) => {
    const source = 'reading-finding-' + (row.domain || 'main') + '-' + index;
    return <button type="button" key={source} className="match-row" id={source}
      onClick={event => reader.enter({ kind: 'finding', domain, row }, event.currentTarget)}>
      <b>{row.label}</b><span>{row.text}</span><ArrowRight size={16} aria-hidden="true" />
    </button>;
  });
}

export function ReportReference({ position, field, rows, reader }) {
  const match = field ? field.match : position.match;
  const idea = field ? match?.idea : position.idea;
  if (!idea && !match && !rows.length) return null;
  const scope = match?.scope || (!field && position.coverage.join('、'));
  return <div className="reference-detail">
    {match && <h3>{scope && <span>{scope}</span>}{match.name}</h3>}
    {idea && <p>{idea}</p>}
    {!!rows.length && <section className="match-contrast" aria-label={field || match ? '参照依据' : '压力测试中的取舍'}>
      <FindingLinks reader={reader} rows={rows} domain={field?.id} />
    </section>}
  </div>;
}

function Finding({ row }) {
  return <section className="match-detail">
    <h3>{row.text}</h3>
    {row.detail && <p>{row.detail}</p>}
    {row.evidence.map(({ id, statement, answer, note }) => <div key={id}>
      <p>{statement}</p><strong>{answer}</strong>{note && <q>{note}</q>}
    </div>)}
  </section>;
}

function TestedTopics({ groups, rows, reader }) {
  const displayed = new Set(rows.map(row => row.text));
  const tested = groups.filter(group => group.trail.length || group.checks.length || group.details.length).map(group => ({
    id: group.topic.id, subject: group.checks.length || group.details.length ? group.topic.short : roundSubject(group.round) || group.topic.short,
    text: additionalSummary(group, displayed),
  })).filter(row => row.text);
  if (!tested.length) return null;
  return <section className="tested-topics">
    <h3>追问后的判断</h3>
    {tested.map(({ id, subject, text }) => <button key={id} type="button" className="pressure-outcome" id={'tested-' + id}
      data-topic={id} onClick={event => reader.enter({ kind: 'topic', topic: id, domain: domainOf.get(id) }, event.currentTarget)}>
      <b>{subject}</b><span>{text.startsWith(subject + '，') ? text.slice(subject.length + 1) : text}</span>
      <ArrowRight size={16} aria-hidden="true" />
    </button>)}
  </section>;
}

function PastRounds({ history, version }) {
  return <section className="previous-rounds">
    <p>这些记录不计入当前结果。</p>
    {history.map((entry, index) => {
      const excerpt = pastExcerpt(entry, version);
      return <section key={index} className="match-detail">
        <h3>{excerpt.subject || excerpt.topic}</h3>
        {excerpt.answers.map((row, i) => <div key={i}><p>{row.situation}{row.question}</p>
          <strong>{row.choice === 'own' ? row.note : row.label}</strong>
          {row.note && row.choice !== 'own' && <q>{row.note}</q>}
        </div>)}
      </section>;
    })}
  </section>;
}

function titleFor(page, initial, position) {
  if (!page) return initial ? '初步倾向' : '立场';
  switch (page.kind) {
    case 'field': return reportDomains.find(row => row.id === page.domain).title;
    case 'topic': return position.groups.find(group => group.topic.id === page.topic).topic.title;
    case 'index': return initial ? '全部议题' : '依据与原答';
    case 'overall': return '跨领域参照';
    case 'history': return '修改前的追问';
    case 'finding': return '判断依据';
  }
}

function FieldPicker({ reader }) {
  return <label className="reading-picker">
    <span>领域</span><ChevronDown size={15} aria-hidden="true" />
    <select id="reading-filter" aria-label="选择领域" value="" onChange={event => {
      if (event.target.value) reader.enter({ kind: 'field', domain: event.target.value }, event.currentTarget);
    }}>
      <option value="">全部领域</option>
      {reportDomains.map(row => <option value={row.id} key={row.id}>{row.title}</option>)}
    </select>
  </label>;
}

function ReadingHeader({ reader, order, title, parentTitle, results }) {
  const { page, parent } = reader;
  const field = page.kind === 'field';
  const filtered = results.length && page.kind === 'topic' && parent?.kind === 'index';
  const pages = filtered ? results.filter(hit => hit.page.kind === 'topic')
    : field || page.kind === 'topic' ? adjacentPages(order, page, parent) : [];
  const index = pages.findIndex(row => row.id === (field ? page.domain : page.topic));
  const neighbor = step => pages[(index + step + pages.length) % pages.length];
  const move = step => {
    if (filtered) return reader.replace(neighbor(step).page);
    const { id } = neighbor(step);
    reader.replace(field ? { kind: 'field', domain: id } : { kind: 'topic', domain: domainOf.get(id), topic: id });
  };
  const turn = event => {
    if (pages.length < 2 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  };
  const unit = field ? '领域' : '议题';
  return <header className="reading-header" onKeyDown={turn}>
    <button type="button" className="reading-back" onClick={reader.back} aria-label={'返回' + parentTitle} title={'返回' + parentTitle}>
      <ArrowLeft size={18} aria-hidden="true" /><span>{parentTitle}</span>
    </button>
    <h2 id="reading-title" tabIndex={-1} aria-live="polite">{title}</h2>
    {page.kind === 'index' && <FieldPicker reader={reader} />}
    {pages.length > 1 && <div className="reading-neighbors">
      <button type="button" aria-label={'上一' + unit} aria-keyshortcuts="ArrowLeft" title={neighbor(-1).title}
        onClick={() => move(-1)}><ChevronLeft size={19} /></button>
      <button type="button" aria-label={'下一' + unit} aria-keyshortcuts="ArrowRight" title={neighbor(1).title}
        onClick={() => move(1)}><ChevronRight size={19} /></button>
    </div>}
  </header>;
}

export default function ReportReader({ reader, survey, position, send, initial, secondary }) {
  const { page, parent } = reader;
  const { groups } = position;
  const order = useMemo(() => readingOrder(groups, position.overall), [groups, position.overall]);
  const field = position.fields?.find(row => row.id === page.domain);
  const current = groups.find(group => group.topic.id === page.topic);
  const parentTitle = titleFor(parent, initial, position);
  const title = titleFor(page, initial, position);
  const directory = page.kind === 'index';
  const chapter = page.kind === 'field';
  const [query, update] = useState('');
  const searching = directory && Boolean(query.trim());
  const documents = useMemo(() => directory || parent?.kind === 'index'
    ? reportDocuments(survey, position, initial) : [], [directory, parent, survey, position, initial]);
  const results = useMemo(() => searchReport(documents, query), [documents, query]);
  const reference = !initial && (chapter || directory || page.kind === 'overall');
  const basis = page.kind === 'overall' ? overallReading(position) : position;
  const { rows, other } = reference ? readingFindings(basis, field) : { rows: [], other: [] };
  return <section className="report-reader" aria-labelledby="reading-title" data-page={page.kind}>
    <ReadingHeader reader={reader} order={order} title={title} parentTitle={parentTitle} results={results} />
    <div className="reading-body" key={[page.kind, page.domain, page.topic].join('-')}>
      {directory && <ReportSearch query={query} update={update} results={results} reader={reader} />}
      {current && <TopicAnswers target={page.answers} group={current} survey={survey} send={send} initial={initial} />}
      {page.kind === 'history' && <PastRounds history={survey.history} version={survey.version} />}
      {page.kind === 'finding' && <Finding row={page.row} />}
      {field && chapter && !field.match && <div className="field-detail">
        <h3>{field.tendency}</h3>
        {!field.covered && <p>你还没有回答这个领域的题目。</p>}
      </div>}
      {reference && !searching && <ReportReference position={basis} field={field} rows={rows} reader={reader} />}
      {chapter && !initial && <TestedTopics groups={groups.filter(group => (group.checks.length || group.details.length) && domainOf.get(group.topic.id) === page.domain)}
        rows={rows} reader={reader} />}
      {page.kind === 'overall' && <RelatedTopics items={order.related} reader={reader} />}
      {directory && !initial && !searching && <>
        <TestedTopics groups={groups} rows={[...rows, ...other]} reader={reader} />
        {!!survey.history?.length && <button type="button" className="survey-link" id="past-rounds"
          onClick={event => reader.enter({ kind: 'history' }, event.currentTarget)}>修改前的追问<ArrowRight size={16} /></button>}
        {secondary && <button type="button" className="survey-link" onClick={() => send({ type: secondary.type })}>
          {secondary.label}<ArrowRight size={16} /></button>}
      </>}
      {(directory || chapter) && !searching && <TopicDirectory areas={order.areas} reader={reader} domain={page.domain}
        findings={id => <FindingLinks reader={reader} rows={other.filter(row => row.domain === id)} domain={id} />} />}
    </div>
  </section>;
}
