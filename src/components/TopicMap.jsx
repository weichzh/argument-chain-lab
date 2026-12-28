import React, { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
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

export function TopicLegend() {
  return <div className="report-legend">
    {[['left', 'right', 'liberty', 'authority'], ['open', 'empty']].map(row =>
      <div key={row[0]}>{row.map(tone =>
        <span key={tone}><DirectionMark tone={tone} />{directionNames[tone]}</span>)}</div>)}
  </div>;
}

export function topicDescription(item) {
  const [first, second] = item.poles;
  const direction = item.kind === 'a' ? first : item.kind === 'b' ? second : item.direction;
  const label = directionNames[item.tone];
  return [item.title, first + '或' + second, direction, item.direction !== direction && item.direction,
    direction !== label && label].filter(Boolean).join('，');
}

export function TopicMark({ item, directions }) {
  const { kind, label, poles } = item;
  const value = kind === 'a' ? poles[0] : kind === 'b' ? poles[1] : null;
  return <span className={'topic-mark ' + kind} aria-hidden="true" style={{ '--tone': markers[item.tone].ink }}>
    <span className="topic-track"><DirectionMark tone={item.tone} /></span>
    <span className="topic-name" data-length={label.length}>{label}</span>
    {directions && <span className="topic-direction">{value || item.direction}</span>}
  </span>;
}

export function TopicPoles({ item, preview }) {
  const { kind, poles, direction, tones } = item;
  const note = kind === 'empty' ? '未答' : !poles.includes(direction) ? direction : '';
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
  const signals = domain.sections.map(section => sectionSignal(section, byId, [])).filter(Boolean);
  const seen = domain.sections.some(section => Object.keys(section.topics).some(id => byId.get(id).rows.length));
  if (!signals.length) return <span className="domain-unsure">{seen ? '暂未归向' : '未涉及'}</span>;
  return <span className="field-signals">{signals.map(signal => <span key={signal.id}>{signal.direction}</span>)}</span>;
}

export default function TopicMap({ groups, renderTopic }) {
  const [expanded, setExpanded] = useState([]);
  const map = useRef(null);
  const sections = subjectSections(groups);
  const byId = new Map(groups.map(group => [group.topic.id, group]));
  const answered = groups.filter(group => group.rows.length).length;
  const all = expanded.length === reportDomains.length;
  const toggle = ids => {
    const open = map.current.querySelector('.survey-finding[open]');
    if (open && !ids.includes(open.closest('.topic-domain').dataset.area)) open.open = false;
    setExpanded(ids);
  };
  return <>
    <div className="topic-toolbar">
      <h1 tabIndex={-1}>初步倾向</h1>
      <span aria-label={'已涉及 ' + answered + ' / ' + groups.length + ' 个议题'}><span>已涉及 </span>{answered} / {groups.length}<span> 个议题</span></span>
      <button type="button" aria-controls="initial-topics" onClick={() => toggle(all ? [] : reportDomains.map(domain => domain.id))}>
        {all ? '全部收起' : '全部展开'}
      </button>
    </div>
    <div className="topic-map" id="initial-topics" ref={map}>
      {reportDomains.map(domain => {
        const open = expanded.includes(domain.id);
        const reveal = () => toggle([...expanded, domain.id]);
        const collapse = () => toggle(expanded.filter(id => id !== domain.id));
        return <section key={domain.id} data-area={domain.id} className={'topic-domain' + (open ? ' expanded' : '')}>
          <h2><button type="button" aria-expanded={open} aria-controls={'sections-' + domain.id}
            onClick={open ? collapse : reveal}>
            <span>{domain.title}</span>
            <DomainSummary domain={domain} byId={byId} />
            <ChevronDown size={16} aria-hidden="true" />
          </button></h2>
          <div id={'sections-' + domain.id} className="domain-sections">
            {sections.filter(section => section.domain === domain.id).map(section =>
              <div className="topic-section" key={section.id}>
                <h3>{section.title}</h3>
                <div className="topic-strip" role="group" aria-label={section.title} style={{ '--count': section.items.length }}>
                  {section.items.map((item, index) => renderTopic(byId.get(item.id), item, index, open ? null : reveal))}
                </div>
              </div>)}
          </div>
        </section>;
      })}
    </div>
    <TopicLegend />
  </>;
}
