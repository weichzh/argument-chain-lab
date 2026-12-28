import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, PencilLine } from 'lucide-react';
import { sessionDraftKey } from '../lib/surveyStorage.js';
import { answerLabel, byCase, byTopic, roundSubject } from '../lib/surveyEvidence.js';
import { openingPlan } from '../lib/surveySchedule.js';
import { currentPrompt, currentRound, dependentRounds, noteLimit, roundKey, roundRows } from '../lib/surveyState.js';
import { kindNames, spoken } from '../lib/surveyReport.js';
import { SurveyHeader } from './Landing.jsx';
import SurveyReport, { PredictionReveal } from './SurveyReport.jsx';

const draftPrefix = survey => sessionDraftKey(`survey:${survey.version}:`);
const draftKey = (survey, prompt) => draftPrefix(survey) + (survey.edit ? 'edit:' : '') + prompt.id;

function readDraft(key, fallback) {
  try {
    return sessionStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveDraft(key, note) {
  try {
    if (note) sessionStorage.setItem(key, note);
    else sessionStorage.removeItem(key);
  } catch {
    return;
  }
}

function clearDrafts(survey) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(draftPrefix(survey))) sessionStorage.removeItem(key);
    }
  } catch {
    return;
  }
}

function previous(survey) {
  if (survey.edit) return { type: 'cancelEdit' };
  if (survey.phase === 'opening') {
    const id = survey.initialIds.at(-1);
    return id ? { type: 'edit', id } : null;
  }
  if (survey.phase !== 'pressure') return null;
  const { keys, index } = survey.run;
  const key = currentRound(survey).trail.length ? roundKey(survey) : keys[index - 1];
  return key && survey.rounds[key]?.trail.length ? { type: 'editRound', key, index: survey.rounds[key].trail.length - 1 } : null;
}

function Steps({ survey }) {
  const { phase, edit } = survey;
  const stage = edit?.id ? 0 : edit?.key ? 2 : { opening: 0, initial: 1, pressure: 2, result: 3, verify: 3, reveal: 3 }[phase];
  return <ol className="survey-steps" aria-label="测试阶段">
    {['初答', '初步报告', '压力测试', '最终报告'].map((step, i) => <li key={step} aria-current={i === stage ? 'step' : undefined} className={i < stage ? 'reached' : ''}>
      <span>{step}</span>
    </li>)}
  </ol>;
}

function QuestionProgress({ survey, prompt }) {
  const { phase, edit, run, check } = survey;
  const round = currentRound(survey);
  const context = edit?.key ? { ...round, trail: round.trail.slice(0, edit.index) } : round;
  const subject = prompt.kind !== 'opening' && roundSubject(context, prompt.kind);
  if (edit) return <p className="survey-count">修改回答<span>{subject || byTopic.get(prompt.topic).title}</span></p>;
  if (phase === 'verify') return <p className="survey-count">
    {check.mode === 'needs' ? '按需补答 · 第 ' + (1 + check.ids.slice(0, check.index).filter(id => survey.answers[id]).length) + ' 题'
      : (check.mode === 'blind' ? '核对推测' : '补答') + ' ' + (check.index + 1) + ' / ' + check.ids.length}
    <span>{byTopic.get(prompt.topic).title}</span>
  </p>;
  if (phase === 'pressure') return <p className="survey-count">第 {run.index + 1} / {run.keys.length} 组<span>{subject || byTopic.get(prompt.topic).title} · {kindNames[prompt.kind]}</span></p>;
  const { completed, total } = openingPlan(survey);
  const covered = new Set(survey.initialIds.map(id => byCase.get(id).topic)).size;
  const percent = Math.min(99, Math.round(completed * 100 / total));
  return <>
    <p className="survey-count">第 {survey.initialIds.length + 1} 题
      <span>已涉及 {covered} 个议题 · 初答 {percent}%</span>
    </p>
    <progress aria-label="初答进度" value={completed} max={total} aria-valuetext={percent + '%'} />
  </>;
}

function Recall({ row }) {
  return <div>
    <p>{row.scene}{row.question}</p>
    <p>你选了「{spoken(row)}」</p>
    {row.note && row.choice !== 'own' && <q>{row.note}</q>}
  </div>;
}

function PreviousChoices({ survey, prompt }) {
  const round = currentRound(survey);
  const earlier = roundRows(survey, round).slice(0, survey.edit?.index ?? round.trail.length);
  const last = earlier.at(-1);
  const changed = ['role', 'effect', 'cost', 'fact'].includes(prompt.kind);
  const refs = changed ? round.refs.slice(0, 1) : round.refs;
  const initial = refs.map(id => {
    const item = byCase.get(id);
    const label = answerLabel(survey.answers[id]);
    if (changed) return <div key={id}><p>{item.statement}</p><b>初答 · {label}</b></div>;
    return <details key={id}><summary><b>{label}</b>　{item.short}</summary><p>{item.statement}</p></details>;
  });
  const fold = !changed && (last || refs.length > 2);
  return <div className="survey-recall">
    {fold ? <details className="survey-recall-history">
      <summary>查看之前的回答（{refs.length + Math.max(0, earlier.length - 1)}）</summary>
      {initial}
      {earlier.slice(0, -1).map(row => <Recall key={row.id} row={row} />)}
    </details> : initial}
    {last && !changed && <Recall row={last} />}
    {last && changed && last.kind === 'reason' && <p>你的理由是「{spoken(last)}」{last.note && <q>{last.note}</q>}</p>}
  </div>;
}

function Question({ survey, prompt, send }) {
  const key = draftKey(survey, prompt);
  const [note, setNote] = useState(() => readDraft(key, prompt.previous?.note || ''));
  const [writing, setWriting] = useState(Boolean(note));
  const textarea = useRef(null);
  const options = Object.entries(prompt.options);
  const pressure = prompt.kind !== 'opening';

  function choose(choice) {
    if (choice === 'own' && !note.trim()) return;
    if (choice === 'skip' && note.trim() && !globalThis.confirm('先到这里会放弃刚写的文字，确定吗？')) return;
    const value = choice === 'skip' ? '' : note.trim();
    const old = prompt.previous;
    if (old && choice !== old.choice) {
      const affected = pressure ? currentRound(survey).trail.length > survey.edit.index + 1 : dependentRounds(survey, prompt.id, { choice, note: value }).length;
      if (affected && !globalThis.confirm('相关追问将重新安排。原记录保存在报告的“修改前的追问”中。确认修改吗？')) return;
    }
    saveDraft(key, '');
    send({ type: 'submit', id: prompt.id, choice, note: value });
  }

  useEffect(() => {
    const handle = event => {
      if (event.repeat || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
      if (document.querySelector('[aria-modal="true"]') || event.target.closest('textarea, input, select, [contenteditable]')) return;
      if (!/^[1-9]$/.test(event.key)) return;
      const option = options[Number(event.key) - 1];
      if (option) choose(option[0]);
    };
    globalThis.addEventListener('keydown', handle);
    return () => globalThis.removeEventListener('keydown', handle);
  });

  return <section className={pressure ? 'survey-question survey-pressure' : 'survey-question survey-proposition'} aria-labelledby="survey-prompt" aria-describedby={prompt.scene ? 'survey-scene' : undefined} tabIndex={-1}>
    <QuestionProgress survey={survey} prompt={prompt} />
    {pressure && <PreviousChoices survey={survey} prompt={prompt} />}
    {prompt.scene && <p className="survey-scene" id="survey-scene">{prompt.scene}</p>}
    <h1 id="survey-prompt">{prompt.question}</h1>
    <div className="survey-options">
      {options.map(([choice, text], i) => <button type="button" key={choice} onClick={() => choose(choice)}
        className={prompt.previous?.choice === choice ? 'chosen' : ''}>
        <span className="survey-shortcut" aria-hidden="true">{i + 1}</span><span>{text}</span>
        {prompt.previous?.choice === choice ? <Check size={18} aria-label="上次选择"/> : <ChevronRight size={17} aria-hidden="true" />}
      </button>)}
    </div>
    {pressure && <div className="survey-extras">
      <button type="button" className="survey-link" onClick={() => {
        setWriting(!writing);
        if (!writing) requestAnimationFrame(() => textarea.current?.focus());
      }} aria-expanded={writing}><PencilLine size={15} />{writing ? '收起补充' : note ? '查看补充' : '自己说'}</button>
      <button type="button" className="survey-link" onClick={() => choose('skip')}>{prompt.stopLabel || '先到这里'}</button>
    </div>}
    {pressure && writing && <div className="survey-write">
      <textarea ref={textarea} rows={3} maxLength={noteLimit} value={note} aria-label="用自己的话回答"
        placeholder="可以只写这段话，也可以写完再选上面的选项。" onChange={event => {
          setNote(event.target.value);
          saveDraft(key, event.target.value);
        }} onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) choose('own');
        }} />
      <div><span>{note.length} / {noteLimit}</span><button type="button" className="survey-link" disabled={!note.trim()} onClick={() => choose('own')}>只记录这段话<ChevronRight size={16}/></button></div>
    </div>}
  </section>;
}

export default function Survey({ survey, send, home, local, onSkill, onMethod }) {
  const prompt = currentPrompt(survey);
  const prev = prompt && previous(survey);
  const key = [survey.edit ? 'review' : survey.phase, prompt?.id, survey.attempts.length].join('-');
  const main = useRef(null);
  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    const focus = main.current.querySelector('.survey-question, h1');
    focus?.focus({ preventScroll: true });
  }, [key]);

  return <>
    <SurveyHeader home={home} local={local}>
      {prev && <button type="button" onClick={() => {
        if (survey.edit) saveDraft(draftKey(survey, prompt), '');
        send(prev);
      }}><ArrowLeft size={16} />{survey.edit ? '取消修改' : '上一题'}</button>}
      {prompt && !survey.edit && <button type="button" onClick={() => send({ type: 'report' })}>先看结果</button>}
      {survey.phase === 'result' && !survey.edit && <button type="button" onClick={() => send({ type: 'initial' })}>回看初答</button>}
    </SurveyHeader>
    <main className={prompt ? 'survey-body' : 'survey-body survey-wide'} ref={main}>
      {(prompt || survey.phase !== 'result') && <Steps survey={survey} />}
      {prompt ? <Question key={key} survey={survey} prompt={prompt} send={send} /> :
        survey.phase === 'reveal' ? <PredictionReveal key={key} survey={survey} send={send} /> :
          <SurveyReport key={key} survey={survey} send={send} onLocal={local} onSkill={onSkill} onMethod={onMethod} restart={() => {
            if (!globalThis.confirm('重新开始会清除本次测试、核对记录和草稿。已保存的报告会保留。确认重新开始吗？')) return;
            clearDrafts(survey);
            send({ type: 'restart' });
          }} />}
    </main>
  </>;
}
