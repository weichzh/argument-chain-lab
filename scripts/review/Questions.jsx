import React, { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { reportDomains } from '../../src/data/reportDomains.js';
import { byTopic, surveyVersion, topics } from '../../src/lib/surveyBank.js';
import { answerLabel } from '../../src/lib/surveyEvidence.js';
import { inquiries } from '../../src/lib/surveyInquiries.js';
import { currentPrompt, newSurvey, reduceSurvey, restoreSurvey } from '../../src/lib/surveyState.js';
import { casePrompt } from '../../src/lib/surveyPrompts.js';
import { reportGroup, spoken, tendency } from '../../src/lib/surveyReport.js';
import { pressureSummary } from '../../src/lib/surveySummary.js';
import SurveyQuestion from '../../src/components/SurveyQuestion.jsx';
import { inquiryExample } from '../lib/survey/inquiry-example.mjs';
import '../../src/styles-base.css';
import '../../src/styles-survey.css';
import '../../src/styles-questions.css';
import './questions.css';

const sections = reportDomains.flatMap(domain => domain.sections.map(section => ({
  label: domain.title + ' · ' + section.title, ids: Object.keys(section.topics),
})));
const ids = sections.flatMap(section => section.ids);

function SourceQuestions({ topic, survey }) {
  const items = [...topic.openingCases, ...topic.cases.filter(item => !topic.openingCases.includes(item))];
  return <details className="review-originals">
    <summary>查看补答情境（{items.length}）</summary>
    {items.map(item => <p key={item.id}>
      <span>{item.id}
        {survey.answers[item.id] ? <b>{answerLabel(survey.answers[item.id])}</b> : '补答'}
      </span>
      {item.statement}
    </p>)}
  </details>;
}

function Outcome({ survey, topic, back, restart }) {
  const group = reportGroup(survey, topic, false);
  const summary = pressureSummary(group);
  const rows = [...group.details, ...group.checks];
  return <section className="review-result">
    <div className="question-status">{back}<p className="survey-count">本组结果</p></div>
    <h1>{tendency(group)}</h1>
    {group.main && <p>初答 · {answerLabel(group.main)}</p>}
    <p>{summary || '本次在这里停止，没有确认新的理由。'}</p>
    <details>
      <summary>回看这组追问（{rows.length}）</summary>
      {rows.map(row => <p key={row.id}>
        {row.scene}{row.question}<b>{spoken(row)}</b>
        {row.note && row.choice !== 'own' && <q>{row.note}</q>}
      </p>)}
    </details>
    <button className="survey-main" type="button" onClick={restart}><RotateCcw size={17}/>重新试答</button>
  </section>;
}

function example(id, side) {
  if (side === 'main') return { id, route: side, steps: [newSurvey()] };
  return { id, route: side, steps: [inquiryExample(id, side)] };
}

const both = id => inquiries.get(id).grid ? 'grid' : 'mixed';

function Trial() {
  const [{ id, route, steps }, setTrial] = useState(() => example('ownership', 'main'));
  const topic = byTopic.get(id);
  const entry = inquiries.get(id);
  const panel = useRef(null);
  const moveToQuestion = useRef(false);
  const survey = steps.at(-1);
  const opening = route === 'main' && survey.phase === 'opening';
  const prompt = opening ? casePrompt(topic.main) : currentPrompt(survey);
  const index = ids.indexOf(id);
  const choose = key => setTrial(example(key, route === 'main' ? 'main' : both(key)));
  function submit(event) {
    if (!opening) return show([...steps, reduceSurvey(survey, event)]);
    const initial = restoreSurvey({
      ...survey, phase: 'initial', answers: { [event.id]: { choice: event.choice, note: event.note } },
    });
    show([...steps, reduceSurvey(initial, { type: 'pressure', topic: id })]);
  }
  function show(history) {
    moveToQuestion.current = true;
    setTrial({ id, route, steps: history });
  }
  useLayoutEffect(() => {
    if (!moveToQuestion.current) return;
    moveToQuestion.current = false;
    panel.current.focus({ preventScroll: true });
    if (panel.current.getBoundingClientRect().top < 0) panel.current.scrollIntoView();
  }, [steps]);
  const back = steps.length > 1 && <button className="survey-previous" type="button" aria-label="上一步"
    title="上一步" onClick={() => show(steps.slice(0, -1))}><ArrowLeft size={19}/></button>;
  return <main className="review-layout">
    <aside>
      <label htmlFor="review-topic">议题</label>
      <div className="review-topics">
        <select id="review-topic" value={id} onChange={event => choose(event.target.value)}>
          {sections.map(section => <optgroup key={section.label} label={section.label}>
            {section.ids.map(key => <option key={key} value={key}>{byTopic.get(key).title}</option>)}
          </optgroup>)}
        </select>
        <button type="button" aria-label="上一议题" title="上一议题" disabled={!index}
          onClick={() => choose(ids[index - 1])}><ChevronLeft size={19}/></button>
        <button type="button" aria-label="下一议题" title="下一议题" disabled={index === ids.length - 1}
          onClick={() => choose(ids[index + 1])}><ChevronRight size={19}/></button>
      </div>
      <label htmlFor="review-route">试答内容</label>
      <select id="review-route" value={route} onChange={event => setTrial(example(id, event.target.value))}>
        <option value="main">初答和追问</option>
        <optgroup label="情境判断示例">
          <option value={both(id)}>两项都支持</option>
          {['a', 'b'].map(side => <option key={side} value={side}>{entry.directions[side]}</option>)}
        </optgroup>
      </select>
      <SourceQuestions key={id} topic={topic} survey={survey} />
    </aside>
    <div ref={panel} tabIndex={-1} className="review-trial">
      {prompt ? <SurveyQuestion key={prompt.id} survey={survey} prompt={prompt} inSheet={false}
        rememberDraft={false} back={back} send={submit} />
        : <Outcome topic={topic} survey={survey} back={back} restart={() => show(steps.slice(0, 1))} />}
    </div>
  </main>;
}

function Review() {
  return <div className="survey-app review-app">
    <header><strong>题库审阅</strong><span>{topics.length} 个议题 · {surveyVersion}</span><span>试答不保存</span></header>
    <Trial />
  </div>;
}

createRoot(document.getElementById('root')).render(<Review />);
