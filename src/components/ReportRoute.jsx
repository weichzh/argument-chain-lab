import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { agreementLabel, decodeReport, encodeReport, headlineParts, reportHash } from '../lib/reportSnapshot.js';
import { SurveyHeader } from './Landing.jsx';
import { dialogueContours, dialoguePaths } from '../lib/dialogueMark.js';
import ReportActions from './ReportActions.jsx';
import SurveyReport from './SurveyReport.jsx';
import SurveyAnswers, { ResultHeading } from './SurveyAnswers.jsx';
import LegacySurveyAnswers from './LegacySurveyAnswers.jsx';

export function SavedReport({ saved, onBack }) {
  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('.result-heading h1, main h1')?.focus({ preventScroll: true });
  }, []);
  return <div className="app-root survey-app">
    <header className="survey-header">
      <button type="button" onClick={onBack}><ArrowLeft size={16} />返回本地数据</button>
      {!saved.original && saved.survey.edition && <ResultHeading session={saved.survey} />}
      <span>保存于 {new Date(saved.savedAt).toLocaleDateString('zh-CN')}</span>
    </header>
    <main className="survey-body survey-wide">
      {saved.original ? <LegacySurveyAnswers report={saved.original} />
        : saved.survey.edition ? <SurveyAnswers session={saved.survey} /> : <SurveyReport survey={saved.survey} />}
    </main>
  </div>;
}

function ShareMark() {
  return <svg className="share-mark" viewBox="-110 -48 220 96" aria-hidden="true">
    {['var(--blue)', 'var(--accent)'].map((color, index) =>
      <g key={color} transform={index ? 'rotate(180)' : undefined}>
        {dialogueContours.map((matrix, i) => <path key={i} d={dialoguePaths[0]}
          transform={'matrix(' + matrix.join(' ') + ')'} stroke={color} strokeWidth={0.8 / matrix[0]} fill="none" />)}
        <path d={dialoguePaths[0]} transform="translate(-62 -45)" fill={color} />
        <circle cx="-25" cy="-6" r="3.4" fill="var(--sheet)" />
      </g>
    )}
  </svg>;
}

function SharedReport({ card, enter }) {
  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector('main h1')?.focus({ preventScroll: true });
  }, []);
  const start = () => enter('adaptive');
  const heading = card && headlineParts(card.headline);
  return <div className="app-root survey-app">
    <SurveyHeader home={() => enter('home')}><span>分享的报告</span></SurveyHeader>
    <main className="survey-body share-body">
      {card ? <article className="shared-report">
        <ShareMark />
        {heading.title && <p className="shared-domain">{heading.title}</p>}
        <h1 tabIndex={-1} aria-label={card.headline} style={{ '--characters': heading.name.length }}>{heading.name}</h1>
        {card.agreement && <section className="shared-agreement">
          <h2>{agreementLabel(heading.title)}</h2>
          <p>{card.agreement.split(/(?<=[，；。！？])/u).map((clause, index) =>
            <span key={index}>{clause}</span>)}</p>
        </section>}
        <ReportActions card={card} onStart={start} />
      </article> : <section className="invalid-report">
        <h1 tabIndex={-1}>报告链接不完整或版本不兼容</h1>
        <p>请对方重新复制分享链接，或开始自己的测试。</p>
        <button className="survey-main" type="button" onClick={start}>我也来测<ArrowRight size={18} /></button>
      </section>}
    </main>
  </div>;
}

function route() {
  const { hash } = location;
  if (!hash.startsWith(reportHash) && hash !== '#report') return { destination: null };
  const card = decodeReport(hash);
  return { card, hash: card ? encodeReport(card) : '#report' };
}

export function ReportRoute({ children }) {
  const [current, setRoute] = useState(route);
  useLayoutEffect(() => {
    if (current.card && location.hash !== current.hash) history.replaceState(history.state, '', current.hash);
  }, [current]);
  useEffect(() => {
    const update = () => setRoute(route());
    globalThis.addEventListener('hashchange', update);
    return () => globalThis.removeEventListener('hashchange', update);
  }, []);
  const enter = destination => {
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
    setRoute({ destination });
  };
  return current.hash ? <SharedReport key={current.hash} card={current.card} enter={enter} /> : children(current.destination);
}
