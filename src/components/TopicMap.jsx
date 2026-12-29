import React, { useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { reportDomains } from '../data/reportDomains.js';
import { directionNames } from '../data/reportDirections.js';
import { markers } from '../lib/reportArt.js';
import { subjectSections } from '../lib/reportSubjects.js';
import { sectionSignal } from '../lib/surveyMatch.js';

export function DirectionMark({ tone, outline }) {
  const { ink, path } = markers[tone];
  return <svg className="direction-mark" data-tone={tone} aria-hidden="true" viewBox="-6 -6 12 12" width="12" height="12">
    <path d={path} fill={outline ? 'var(--sheet)' : ink} stroke={outline ? ink : 'none'} strokeWidth="1.5" />
  </svg>;
}

export function TopicLegend({ direct }) {
  return <div className="report-legend">
    {[['left', 'right', 'liberty', 'authority'], ['open', 'empty']].map(row =>
      <div key={row[0]}>{row.map(tone =>
        <span key={tone}><DirectionMark tone={tone} />{direct && tone === 'open' ? '其他或未定' : directionNames[tone]}</span>)}</div>)}
  </div>;
}

export function topicDescription(item) {
  const [first, second] = item.poles;
  const direction = item.kind === 'a' ? first : item.kind === 'b' ? second : item.direction;
  const label = item.short && item.tone === 'open' ? null : directionNames[item.tone];
  return [item.title, first + '或' + second, direction, item.direction !== direction && item.direction,
    direction !== label && label].filter(Boolean).join('，');
}

export function TopicMark({ item }) {
  const { kind, label } = item;
  return <span className={'topic-mark ' + kind} aria-hidden="true">
    <span className="topic-track"><DirectionMark tone={item.tone} /></span>
    <span className="topic-name" data-length={label.length}>{label}</span>
  </span>;
}

export function TopicPoles({ item, preview }) {
  const { kind, poles, direction, tones } = item;
  const note = kind === 'empty' ? '未答' : !poles.includes(direction) ? item.short || direction : '';
  return <>
    {!preview && <h3 className="topic-question">{item.question}</h3>}
    <div className={'topic-poles ' + kind} style={{ '--tone': markers[item.tone].ink }}>
      <span><DirectionMark tone={tones[0]} outline={kind !== 'a'} />
        <span>{poles[0]}{!preview && <small>{directionNames[tones[0]]}</small>}</span></span>
      <span>{note}</span>
      <span><span>{poles[1]}{!preview && <small>{directionNames[tones[1]]}</small>}</span>
        <DirectionMark tone={tones[1]} outline={kind !== 'b'} /></span>
    </div>
  </>;
}

function DomainSummary({ domain, byId }) {
  const signals = domain.sections.map(section => sectionSignal(section, byId)).filter(Boolean);
  const seen = domain.sections.some(section => Object.keys(section.topics).some(id => byId.get(id).rows.length));
  if (!signals.length) return <span className="domain-unsure">{seen ? '暂未归向' : '未涉及'}</span>;
  return <span className="field-signals">{signals.map(signal => <span key={signal.id}>{signal.direction}</span>)}</span>;
}

export default function TopicMap({ groups, reader }) {
  const [preview, setPreview] = useState(null);
  const sections = subjectSections(groups);
  const byId = new Map(groups.map(group => [group.topic.id, group]));
  const answered = groups.filter(group => group.rows.length).length;
  return <div className="initial-overview">
    <div className="topic-toolbar">
      <h1 tabIndex={-1}>初步倾向</h1>
      <span aria-label={'已涉及 ' + answered + ' / ' + groups.length + ' 个议题'}><span>已涉及 </span>{answered} / {groups.length}<span> 个议题</span></span>
      <button type="button" id="initial-directory" onClick={event => reader.start({ kind: 'index' }, event.currentTarget)}>
        <Search size={16} aria-hidden="true" />全部议题
      </button>
    </div>
    <div className="topic-map" onPointerLeave={() => setPreview(null)} onBlur={() => setPreview(null)}>
      {reportDomains.map(domain => <section key={domain.id} data-area={domain.id} className="topic-domain">
        <h2><button type="button" id={'initial-' + domain.id} aria-pressed={reader.page?.domain === domain.id}
          onClick={event => reader.field(domain.id, event.currentTarget)}>
          <span>{domain.title}</span>
          <DomainSummary domain={domain} byId={byId} />
          <ArrowRight size={16} aria-hidden="true" />
        </button></h2>
        <div className="domain-sections">
          {sections.filter(section => section.domain === domain.id).map(section =>
            <div className="topic-strip" key={section.id} role="group" aria-label={section.title} style={{ '--count': section.items.length }}>
              {section.items.map((item, index) => <button key={item.id} type="button" className="topic-select"
                id={'mark-' + item.id} data-topic={item.id} data-kind={item.kind} style={{ '--index': index }}
                aria-label={topicDescription(item)}
                onPointerEnter={event => { if (event.pointerType === 'mouse') setPreview(item); }}
                onPointerLeave={() => setPreview(null)} onFocus={() => setPreview(item)}
                onClick={event => {
                  setPreview(null);
                  reader.enter({ kind: 'topic', domain: domain.id, topic: item.id }, event.currentTarget);
                }}>
                <DirectionMark tone={item.tone} />
              </button>)}
            </div>)}
        </div>
      </section>)}
    </div>
    <div className="initial-caption">
      {preview ? <div className="topic-preview"><span>{preview.title}</span><DirectionMark tone={preview.tone} />
        <strong>{preview.kind === 'empty' ? '未答' : preview.direction}</strong></div> : <TopicLegend direct={groups.some(group => group.main)} />}
    </div>
  </div>;
}
