import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { drawMedallion, labelPosition, subjectKinds } from '../lib/reportArt.js';
import { describeSubjects } from '../lib/reportSubjects.js';
import { DialogueMark } from './Landing.jsx';

function hitSubject(event, count) {
  const { left, top, width } = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - left) / width - 0.5;
  const y = (event.clientY - top) / width - 0.5;
  const radius = Math.hypot(x, y);
  if (radius < 0.125 || radius > 0.41) return -1;
  const twist = Math.max(0, (0.34 - radius) * 0.3);
  return Math.round((1 + Math.atan2(x, -y) / (2 * Math.PI) + twist) * count) % count;
}

export function ReportLegend({ kinds }) {
  return <div className="report-legend">
    {Object.entries(subjectKinds).map(([kind, label]) => kinds.has(kind) &&
      <span key={kind}><i aria-hidden="true" className={kind} />{label}</span>)}
  </div>;
}

export default function ReportWheel({ groups, onEvidence }) {
  const canvas = useRef(null);
  const [directions, setDirections] = useState(false);
  const [pinned, setPinned] = useState(-1);
  const [hovered, setHovered] = useState(-1);
  const subjects = useMemo(() => describeSubjects(groups), [groups]);
  const selected = hovered === -1 ? pinned : hovered;
  const current = subjects[selected];
  const choose = index => {
    setHovered(-1);
    setPinned(old => old === index ? -1 : index);
  };
  useEffect(() => {
    const element = canvas.current;
    const paint = () => {
      const size = Math.min(1600, Math.round(element.clientWidth * Math.max(devicePixelRatio, 2)));
      if (!size) return;
      if (element.width !== size) element.width = element.height = size;
      const ctx = element.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      drawMedallion(ctx, size, subjects, selected);
    };
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selected, subjects]);

  return <figure className="report-wheel" aria-label="十二个议题的倾向，点选议题查看方向">
    <div className={directions ? 'wheel-face directions' : 'wheel-face'} onPointerLeave={() => setHovered(-1)}
      onKeyDown={event => {
        if (event.key === 'Escape') choose(-1);
      }}>
      <canvas ref={canvas} aria-hidden="true"
        onPointerMove={event => {
          if (event.pointerType === 'mouse') setHovered(hitSubject(event, subjects.length));
        }}
        onClick={event => choose(hitSubject(event, subjects.length))} />
      {subjects.map(({ id, label, kind, title, direction }, index) => {
        const [x, y] = labelPosition(index, subjects.length, 45.8);
        return <button key={id} type="button" className={'wheel-label ' + kind}
          style={{ left: (50 + x * (directions ? 1.01 : 1)) + '%', top: (50 + y) + '%' }}
          aria-label={title + '，' + direction + '，' + subjectKinds[kind]} aria-pressed={pinned === index}
          data-current={index === selected} onClick={() => choose(index)}
          onPointerEnter={event => {
            if (event.pointerType === 'mouse') setHovered(index);
          }}
          onPointerLeave={() => setHovered(-1)}>
          {directions ? direction : label}
        </button>;
      })}
      <button type="button" className="wheel-center" aria-live="polite" aria-pressed={directions}
        aria-label={pinned !== -1 ? '收起所选议题' : directions ? '看议题' : '看倾向'}
        onPointerEnter={() => setHovered(-1)} onClick={() => {
          if (pinned !== -1) choose(-1);
          else setDirections(!directions);
        }}>
        {current ? <><span>{current.label}</span><strong>{current.direction}</strong></> :
          <><DialogueMark /><span>{directions ? '看议题' : '看倾向'}</span></>}
      </button>
    </div>
    <figcaption>
      {pinned !== -1 ? <div className="wheel-info">
        <span>{subjects[pinned].title} · {subjectKinds[subjects[pinned].kind]}</span>
        {onEvidence && subjects[pinned].kind !== 'empty' &&
          <button className="survey-link" type="button" onClick={() => onEvidence(subjects[pinned].id)}>看原答<ArrowDown size={15} /></button>}
      </div> : <ReportLegend kinds={new Set(subjects.map(item => item.kind))} />}
    </figcaption>
  </figure>;
}
