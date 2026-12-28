import React from 'react';
import { ArrowRight } from 'lucide-react';
import { domainOf } from '../data/reportDomains.js';
import { DirectionMark, topicDescription } from './TopicMap.jsx';

function TopicEntry({ item, reader, full }) {
  const empty = item.kind === 'empty';
  return <button type="button" id={'entry-' + item.id} data-subject={item.id} data-kind={item.kind}
    aria-label={topicDescription(item)} className="topic-entry"
    onClick={event => reader.enter({ kind: 'topic', domain: domainOf.get(item.id), topic: item.id }, event.currentTarget)}>
    <span className="topic-name">{full ? item.title : item.label}</span>
    {!empty && <span className="topic-direction"><DirectionMark tone={item.tone} />{item.direction}</span>}
  </button>;
}

export function RelatedTopics({ items, reader }) {
  if (!items.length) return null;
  return <section className="related-topics">
    <h3>相关议题</h3>
    {items.map(item => <TopicEntry key={item.id} item={item} reader={reader} full />)}
  </section>;
}

export default function TopicDirectory({ areas, reader, domain, findings }) {
  const shown = domain ? areas.filter(row => row.id === domain) : areas;
  const entry = item => <TopicEntry key={item.id} item={item} reader={reader} />;
  return <div className="topic-directory">
    {shown.map(area => <section data-area={area.id} key={area.id}>
      {!domain && <h3><button type="button" id={'browse-' + area.id}
        onClick={event => reader.enter({ kind: 'field', domain: area.id }, event.currentTarget)}>
        {area.title}<ArrowRight size={15} aria-hidden="true" /></button></h3>}
      {findings(area.id)}
      <div className="topic-columns">
        {area.columns.map(column => <div key={column.id} role="group" aria-label={column.title}>
          <h4>{column.title}</h4>
          {column.items.map(entry)}
        </div>)}
      </div>
      {!!area.unseen.length && <div className="topics-unanswered" role="group" aria-label="尚未单独提问的议题">
        <span><DirectionMark tone="empty" />未单独提问</span>
        <div>{area.unseen.map(entry)}</div>
      </div>}
    </section>)}
  </div>;
}
