import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { drawMedallion, labelPosition, locateSubject } from '../lib/reportArt.js';
import { subjectSections } from '../lib/reportSubjects.js';
import { TopicLegend, TopicMark, TopicPoles, topicDescription } from './TopicMap.jsx';

const covered = items => items.filter(item => item.kind !== 'empty').length;
const preferred = items => items.find(item => item.kind !== 'empty') || items[0];

function WheelTopics({ section, item, choose, onEvidence }) {
  return <div className="wheel-topics">
    <div className="wheel-info">
      <span>{section.title}</span>
      {onEvidence && item.kind !== 'empty' &&
        <button className="survey-link" type="button" id="wheel-evidence" onClick={event => onEvidence(item.id, event.currentTarget)}>看原答<ChevronRight size={15} /></button>}
    </div>
    <div className="topic-strip" style={{ '--count': section.items.length }}>
      {section.items.map(topic => <button type="button" key={topic.id} data-subject={topic.id}
        aria-label={topicDescription(topic)} aria-pressed={item === topic}
        onClick={() => choose(section, topic)}>
        <TopicMark item={topic} />
      </button>)}
    </div>
    <TopicPoles item={item} />
  </div>;
}

export default function ReportWheel({ groups, focus, select, highlight, onEvidence, openTopic }) {
  const canvas = useRef(null);
  const [counts, setCounts] = useState(false);
  const [hovered, setHovered] = useState(null);
  const sections = useMemo(() => subjectSections(groups), [groups]);
  const answered = groups.filter(group => group.rows.length).length;
  const coverage = '已涉及 ' + answered + ' / ' + groups.length + ' 个议题';
  const pinned = sections.find(section => section.id === focus?.section);
  const current = hovered?.section || pinned;
  const item = pinned && (pinned.items.find(row => row.id === focus.item) || preferred(pinned.items));
  const preview = hovered?.item || (current === pinned && item);
  const locate = (event, label) => {
    const { left, top, width } = canvas.current.getBoundingClientRect();
    const hit = locateSubject(sections, (event.clientX - left) / width - 0.5, (event.clientY - top) / width - 0.5);
    return label && hit?.section !== label ? { section: label } : hit;
  };
  const hover = (event, label) => {
    if (event.pointerType !== 'mouse') return;
    const hit = locate(event, label);
    if (hit?.section !== hovered?.section || hit?.item !== hovered?.item) setHovered(hit);
  };
  const choose = (section, topic) => {
    setHovered(null);
    if (topic && topic.kind !== 'empty') openTopic?.(topic.id);
    if (!section || (pinned === section && !topic)) select(null);
    else select({ domain: section.domain, section: section.id, item: (topic || preferred(section.items)).id });
  };
  const activate = (event, label) => {
    const hit = locate(event, label);
    choose(hit?.section, hit?.item);
  };
  useEffect(() => {
    const element = canvas.current;
    const paint = () => {
      const size = Math.min(1600, Math.round(element.clientWidth * Math.max(devicePixelRatio, 2)));
      if (!size) return;
      if (element.width !== size) element.width = element.height = size;
      const ctx = element.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      const active = highlight ? { domain: highlight } : focus;
      const preview = hovered && (hovered.item || hovered.section !== pinned);
      drawMedallion(ctx, size, sections, preview ? { section: hovered.section.id, item: hovered.item?.id } : active);
    };
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    return () => observer.disconnect();
  }, [focus, highlight, hovered, pinned, sections]);

  return <figure className="report-wheel" aria-label={sections.length + ' 组，' + coverage}
    onKeyDown={event => {
      if (event.key === 'Escape') choose(null);
    }}>
    <div className="wheel-face" onPointerLeave={() => setHovered(null)}>
      <canvas ref={canvas} aria-hidden="true"
        onPointerMove={event => hover(event, null)} onClick={event => activate(event, null)} />
      {sections.map((section, index) => {
        const { id, label, title, items } = section;
        const [x, y] = labelPosition(index, sections.length, 45.8);
        const count = covered(items) + '/' + items.length;
        return <button key={id} type="button" className="wheel-label" data-section={id}
          style={{ left: (50 + x) + '%', top: (50 + y) + '%' }}
          aria-label={title + '，已涉及 ' + count + ' 个议题'} aria-pressed={pinned === section}
          data-current={highlight ? section.domain === highlight : current === section} onClick={event => activate(event, section)}
          onPointerMove={event => hover(event, section)}
          onPointerLeave={() => setHovered(null)}>
          {counts ? count : label}
        </button>;
      })}
      <button type="button" className="wheel-center" aria-live="polite" aria-pressed={counts}
        title={focus ? '收起所选议题' : counts ? '看分组' : coverage + '，点击查看各组覆盖情况'}
        aria-label={focus ? '收起所选议题' : counts ? '看分组' : '看覆盖'}
        onPointerEnter={() => setHovered(null)} onClick={() => {
          if (focus) choose(null);
          else setCounts(!counts);
        }}>
        {current ? <><span>{preview ? preview.label : current.label}</span>
          <strong className={preview && preview.direction.length > 5 ? 'wheel-direction' : undefined}>
            {preview ? preview.short || preview.direction : covered(current.items) + ' / ' + current.items.length}
          </strong></> :
          <><strong>{answered} / {groups.length}</strong><span>{focus ? '看全部' : counts ? '看分组' : '议题覆盖'}</span></>}
      </button>
    </div>
    <figcaption>
      {pinned ? <WheelTopics section={pinned} item={item} choose={choose} onEvidence={onEvidence} />
        : preview ? <TopicPoles item={preview} preview /> : <TopicLegend direct={groups.some(group => group.main)} />}
    </figcaption>
  </figure>;
}
