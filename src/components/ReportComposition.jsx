import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import ReportActions from './ReportActions.jsx';
import ReportWheel from './ReportWheel.jsx';
import { DirectionMark } from './TopicMap.jsx';
import { directionTone } from '../lib/reportSubjects.js';

function EvidenceDetail({ finding }) {
  return <div className="match-detail">
    {finding.evidence.map(({ id, statement, answer, note }) => <p key={id}>
      {statement}<strong>{answer}</strong>{note && <q>{note}</q>}
    </p>)}
  </div>;
}

function MatchRow({ label, entries, mixed }) {
  if (!entries?.length) return null;
  return <div className="match-row">
    <h2>{label}</h2>
    <details>
      <summary><span>{entries[0].text}</span><ChevronDown size={16} aria-hidden="true"/></summary>
      {entries.map((entry, i) => <React.Fragment key={i}>
        {!!i && <h3>{mixed && (entry.label || '保留') !== label && (entry.label || '保留') + ' · '}{entry.text}</h3>}
        <EvidenceDetail finding={entry} />
      </React.Fragment>)}
    </details>
  </div>;
}

function Findings({ match, reflection }) {
  if (!match && !reflection) return null;
  const label = reflection?.label || match?.limits[0]?.label || '保留';
  return <section className="match-contrast" aria-label={match ? '流派依据' : '压力测试中的取舍'}>
    {match && <MatchRow label="认同" entries={match.agreement} />}
    <MatchRow label={label} entries={reflection?.entries || match?.limits} mixed={!reflection} />
  </section>;
}

function FieldTendency({ field }) {
  if (!field.signals.length) return <span className={field.match ? 'field-signals' : 'field-unknown'}>{field.tendency}</span>;
  return <span className="field-signals">{field.signals.map(({ id, direction }) =>
    <span key={id}><DirectionMark tone={directionTone(id, direction)} />{direction}</span>)}</span>;
}

function FieldPositions({ fields, focus, select, children }) {
  const close = event => {
    if (event.key !== 'Escape' || !focus) return;
    event.currentTarget.querySelector('[aria-pressed="true"]').focus();
    select(null);
  };
  return <div className="field-positions" role="group" aria-label="各领域倾向" onKeyDown={close}>
    {fields.map(field => {
      const active = focus?.domain === field.id;
      const open = active && !focus.section;
      const id = 'field-' + field.id;
      return <React.Fragment key={field.id}>
        <button type="button" aria-pressed={active} data-domain={field.id} id={id}
          aria-expanded={open} aria-controls={open ? 'field-reading' : undefined}
          onClick={() => select(open ? null : { domain: field.id })}>
          <span className="field-title">{field.title}</span>
          <FieldTendency field={field} />
          {field.match && <strong className="field-school">{field.match.name}</strong>}
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        {open && <section id="field-reading" aria-labelledby={id}>{children}</section>}
      </React.Fragment>;
    })}
  </div>;
}

function FieldDetail({ field, groups, onEvidence }) {
  const signals = field.signals.map(signal => groups.find(group => group.topic.id === signal.id));
  return <div className="field-detail">
    {signals.length ? signals.map(({ topic, direction }) => <button type="button" key={topic.id}
      onClick={() => onEvidence(topic.id)}>
      <span>{topic.title}</span><strong>{direction}</strong><ChevronRight size={16} aria-hidden="true"/>
    </button>) : <p>{field.covered ? '这些回答还不足以判断你更接近哪个流派。' : '你还没有回答这个领域的题目。'}</p>}
  </div>;
}

export function ReportBasis({ position, field, showName }) {
  const { coverage, reflection } = position;
  const match = field ? field.match : position.match;
  const scope = match?.scope || coverage.join('、');
  const idea = field ? match.idea : position.idea;
  const main = !field || match?.name === position.match?.name;
  return <div className="reference-detail">
    {match && showName && <h2><span>{field?.title || scope}</span>{match.name}</h2>}
    {field && !showName && match.scope && <span className="reference-coverage">{match.scope}</span>}
    {idea && <p>{idea}</p>}
    <Findings key={match?.name} match={match} reflection={main ? reflection : null} />
  </div>;
}

export default function ReportComposition({ card, fieldCards, position, survey, onLocal, onEvidence, continuation }) {
  const { idea, groups, fields, overall } = position;
  const [focus, select] = useState(null);
  const field = fields.find(row => row.id === focus?.domain);
  const excerpt = field ? fieldCards.get(field.id) : card;
  const empty = !groups.some(group => group.rows.length);
  return <div className={'report-hero' + (empty ? ' empty-report' : '')}>
    <div className="school-heading">
      <div className="position-title">
        <h1 tabIndex={-1}>立场</h1>
        {overall ? <span className="overall-school">跨领域参照<strong>{overall.name}</strong></span>
          : <span className="overall-missing">暂未找到跨领域参照</span>}
      </div>
      {empty ? <p>{idea}</p> : <FieldPositions fields={fields} focus={focus} select={select}>
        {field?.match ? <ReportBasis position={position} field={field} /> :
          <FieldDetail field={field} groups={groups} onEvidence={onEvidence} />}
      </FieldPositions>}
    </div>
    {empty ? continuation : <>
      <ReportWheel groups={groups} focus={focus} select={select} onEvidence={onEvidence} />
      <ReportActions key={JSON.stringify(excerpt)} card={excerpt} savedCard={card} field={field}
        survey={survey} onLocal={onLocal} continuation={continuation} />
    </>}
  </div>;
}
