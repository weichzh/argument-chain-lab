import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, PencilLine } from 'lucide-react';
import { sessionDraftKey } from '../lib/surveyStorage.js';
import { answerLabel, byCase, byTopic, roundSubject } from '../lib/surveyEvidence.js';
import { openingPlan } from '../lib/surveySchedule.js';
import { currentRound, dependentRounds, noteLimit, roundRows } from '../lib/surveyState.js';
import { kindNames, spoken } from '../lib/surveyReport.js';

const draftPrefix = survey => sessionDraftKey(`survey:${survey.version}:`);
const previousDraftKey = (survey, prompt) => draftPrefix(survey) + (survey.edit ? 'edit:' : '') + prompt.id;
export function draftKey(survey, prompt) {
  const round = prompt.kind !== 'opening' && currentRound(survey);
  const refs = round ? round.refs.map(id => id + '=' + survey.answers[id].choice) : [];
  const trail = round ? round.trail.slice(0, survey.edit?.index).map(row => row.choice) : [];
  return draftPrefix(survey) + [survey.edit ? 'edit' : 'answer', prompt.id, ...refs, ...trail].join(':');
}

function readDraft(key, previous, fallback) {
  try {
    return sessionStorage.getItem(key) ?? sessionStorage.getItem(previous) ?? fallback;
  } catch {
    return fallback;
  }
}

function migrateDraft(previous, key) {
  try {
    const note = sessionStorage.getItem(previous);
    if (note === null || sessionStorage.getItem(key) !== null) return;
    sessionStorage.setItem(key, note);
    sessionStorage.removeItem(previous);
  } catch {
    return;
  }
}

export function saveDraft(key, note) {
  try {
    if (note) sessionStorage.setItem(key, note);
    else sessionStorage.removeItem(key);
  } catch {
    return;
  }
}

export function clearDrafts(survey) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(draftPrefix(survey))) sessionStorage.removeItem(key);
    }
  } catch {
    return;
  }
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
  if (phase === 'pressure') return <p className="survey-count">
    {run.keys.length > 1 ? <span><span className="phase-name">压力测试 · </span>第 {run.index + 1} / {run.keys.length} 组</span> : '压力测试'}
    <span title={kindNames[prompt.kind]}>{subject || byTopic.get(prompt.topic).title}</span>
  </p>;
  const { completed, total } = openingPlan(survey);
  const covered = new Set(survey.initialIds.map(id => byCase.get(id).topic)).size;
  const percent = Math.min(99, Math.round(completed * 100 / total));
  return <>
    <p className="survey-count">初答 · 第 {survey.initialIds.length + 1} 题
      <span>{percent}%</span>
    </p>
    <progress aria-label="初答进度" value={completed} max={total} title={'已涉及 ' + covered + ' 个议题'}
      aria-valuetext={percent + '%，已涉及 ' + covered + ' 个议题'} />
  </>;
}

function Recall({ row }) {
  return <div>
    <p className="recall-question">{row.scene}{row.question}</p>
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
      <summary>查看前文</summary>
      {initial}
      {earlier.slice(0, -1).map(row => <Recall key={row.id} row={row} />)}
    </details> : initial}
    {last && !changed && <Recall row={last} />}
    {last && changed && last.kind === 'reason' && <p>你的理由是「{spoken(last)}」{last.note && <q>{last.note}</q>}</p>}
  </div>;
}

export default function SurveyQuestion({ survey, prompt, send, inSheet, back }) {
  const prefix = inSheet ? 'review' : 'survey';
  const Title = inSheet ? 'h3' : 'h1';
  const key = draftKey(survey, prompt);
  const previous = previousDraftKey(survey, prompt);
  const initial = prompt.previous?.note || '';
  const [note, setNote] = useState(() => inSheet ? initial : readDraft(key, previous, initial));
  const [writing, setWriting] = useState(Boolean(note));
  const textarea = useRef(null);
  const options = Object.entries(prompt.options);
  const pressure = prompt.kind !== 'opening';

  useEffect(() => {
    if (!inSheet && pressure) migrateDraft(previous, key);
  }, [inSheet, pressure, previous, key]);

  function choose(choice) {
    if (choice === 'own' && !note.trim()) return;
    if (choice === 'skip' && note.trim() && !globalThis.confirm('先到这里会放弃刚写的文字，确定吗？')) return;
    const value = choice === 'skip' ? '' : note.trim();
    const old = prompt.previous;
    if (old && choice !== old.choice) {
      const affected = pressure ? currentRound(survey).trail.length > survey.edit.index + 1 : dependentRounds(survey, prompt.id, { choice, note: value }).some(key => survey.rounds[key].trail.length);
      if (affected && !globalThis.confirm('相关追问将重新安排。原记录保存在报告的“修改前的追问”中。确认修改吗？')) return;
    }
    saveDraft(key, '');
    send({ type: 'submit', id: prompt.id, choice, note: value });
  }

  useEffect(() => {
    if (inSheet) return;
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

  return <section className={pressure ? 'survey-question survey-pressure' : 'survey-question survey-proposition'} aria-labelledby={prefix + '-prompt'} aria-describedby={prompt.scene ? prefix + '-scene' : undefined} tabIndex={-1}>
    {!inSheet && <div className="question-status">
      {back}<QuestionProgress survey={survey} prompt={prompt} />
    </div>}
    {pressure && <PreviousChoices survey={survey} prompt={prompt} />}
    {prompt.scene && <p className="survey-scene" id={prefix + '-scene'}>{prompt.scene}</p>}
    <Title id={prefix + '-prompt'}>{prompt.question}</Title>
    <div className="survey-options">
      {options.map(([choice, text], i) => <button type="button" key={choice} onClick={() => choose(choice)}
        className={prompt.previous?.choice === choice ? 'chosen' : ''}>
        <span className="survey-shortcut" aria-hidden="true">{i + 1}</span><span>{text}</span>
        {prompt.previous?.choice === choice && <Check size={17} aria-label="上次选择"/>}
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
          if (!inSheet) saveDraft(key, event.target.value);
        }} onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) choose('own');
        }} />
      <div><span>{note.length} / {noteLimit}</span><button type="button" className="survey-link" disabled={!note.trim()} onClick={() => choose('own')}>只记录这段话<ChevronRight size={16}/></button></div>
    </div>}
  </section>;
}
