import React, { useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import ReportActions from './ReportActions.jsx';
import ReportWheel from './ReportWheel.jsx';
import { DirectionMark } from './TopicMap.jsx';
import { directionTone } from '../lib/reportSubjects.js';

function FieldTendency({ field, groups }) {
  if (!field.signals.length) return <span className={field.match ? 'field-signals' : 'field-unknown'}>{field.tendency}</span>;
  return <span className="field-signals">{field.signals.map(({ id, direction }) =>
    <span key={id}><DirectionMark tone={directionTone(id, direction, groups)} />{direction}</span>)}</span>;
}

function FieldPositions({ fields, current, reader, highlight, groups }) {
  const Arrow = reader.openTopic ? ChevronRight : ArrowRight;
  return <div className="field-positions" role="group" aria-label="各领域倾向"
    onPointerLeave={() => highlight(null)} onBlur={() => highlight(null)}>
    {fields.map(field => <button key={field.id} type="button" id={'field-' + field.id} data-domain={field.id}
      aria-pressed={current === field.id} aria-haspopup={reader.openTopic ? 'dialog' : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') highlight(field.id); }}
      onFocus={() => highlight(field.id)}
      onClick={event => {
        highlight(null);
        reader.field(field.id, event.currentTarget);
      }}>
      <span className="field-title">{field.title}</span>
      <FieldTendency field={field} groups={groups} />
      {field.match && <strong className="field-school">{field.match.name}</strong>}
      <Arrow size={16} aria-hidden="true" />
    </button>)}
  </div>;
}

export default function ReportComposition({ title, cards, position, survey, onLocal, reader, continuation, children, overview, tools }) {
  const { idea, groups, fields, overall } = position;
  const [focus, select] = useState(null);
  const [hovered, highlight] = useState(null);
  const current = reader.page ? reader.page.domain : focus?.domain;
  const field = fields.find(row => row.id === current);
  const empty = !groups.some(group => group.rows.length);
  const actions = !empty && cards ? <ReportActions cards={cards} field={field}
    survey={survey} onLocal={onLocal} continuation={continuation} /> : continuation;
  return <>
    <div className={'report-hero' + (empty ? ' empty-report' : '')}>
      <div className="report-primary">
        <div className="school-heading">
          {overview || <div className="position-title">
            <h1 tabIndex={-1}>{title || '立场'}</h1>
            {overall ? <button type="button" id="overall" className="overall-school"
              onClick={event => reader.start({ kind: 'overall' }, event.currentTarget)}>
              跨领域参照<strong>{overall.name}</strong>
            </button> : <span className="overall-missing">暂未找到跨领域参照</span>}
          </div>}
          {empty ? <p>{idea}</p> : <FieldPositions groups={groups} fields={fields} current={current} reader={reader} highlight={highlight} />}
        </div>
        {!tools && actions}
      </div>
      {!empty && <>
        <ReportWheel openTopic={reader.openTopic} groups={groups} focus={focus} select={select} highlight={reader.page ? current : hovered}
          onEvidence={(topic, button) => reader.enter({ kind: 'topic', domain: focus.domain, topic }, button)} />
        {children}
      </>}
    </div>
    {tools && <footer className="result-tools">{actions}{tools}</footer>}
  </>;
}
