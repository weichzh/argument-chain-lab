import React from 'react';
import { directionNames } from '../data/reportDirections.js';
import { markers } from '../lib/reportArt.js';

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
  if (!item.poles.length) return [item.question, item.direction].join('，');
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
  if (!poles.length) return <><h3 className="topic-question">{item.question}</h3><p>{direction}</p></>;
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
