import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, PencilLine } from 'lucide-react';
import { sessionDraftKey } from '../lib/surveyStorage.js';
import { answerLabel, byCase, byTopic, responses, roundSubject } from '../lib/surveyEvidence.js';
import { openingPlan } from '../lib/surveySchedule.js';
import { changesContinuation, currentRound, dependentRounds, noteLimit, roundRows } from '../lib/surveyState.js';
import { kindNames, spoken } from '../lib/surveyReport.js';
import { isScenario } from '../lib/surveyInquiries.js';
import { caseForVersion, usesInquiries } from '../lib/surveyBank.js';
import { probes } from '../lib/surveyProbes.js';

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
  if (phase === 'pressure' && isScenario(prompt.kind)) {
    const completed = survey.roundOrder?.length ?? Object.values(survey.rounds).reduce((sum, row) => sum + row.trail.length, 0);
    return <p className="survey-count">情境判断 · 第 {completed + 1} 题
      {run.keys.length > 1 && <span>已完成 {run.index} / {run.keys.length} 组</span>}
    </p>;
  }
  if (phase === 'pressure') return <p className="survey-count">
    {run.keys.length > 1 ? <span><span className="phase-name">{round.start === 'clarify' ? '追问' : '压力测试'} · </span>第 {run.index + 1} / {run.keys.length} 组</span>
      : round.start === 'clarify' ? '追问' : '压力测试'}
    <span title={kindNames[prompt.kind]}>{subject || byTopic.get(prompt.topic).title}</span>
  </p>;
  const { completed, total } = openingPlan(survey);
  const covered = new Set(survey.initialIds.map(id => byCase.get(id).topic)).size;
  const percent = Math.min(99, Math.round(completed * 100 / total));
  return <>
    <p className="survey-count">初答 · 第 {survey.initialIds.length + 1}{prompt.main && ' / ' + total} 题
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
  if (isScenario(prompt.kind)) return null;
  if (usesInquiries(survey.version) && (Object.hasOwn(probes, prompt.kind) || prompt.kind === 'conflict')) return null;
  const earlier = roundRows(survey, round).slice(0, survey.edit?.index ?? round.trail.length);
  const last = earlier.at(-1);
  if (round.start === 'clarify') {
    const item = byCase.get(round.refs[0]);
    const initial = survey.answers[item.id];
    const choices = Object.values(item.options).slice(0, 2);
    return <div className="survey-recall">
      <div><p>{item.statement}</p>
        {['clarify', 'specificView'].includes(prompt.kind) && <p>{choices.join('　/　')}</p>}
        <b>初答 · {answerLabel(initial, item)}</b>
      </div>
      {last?.kind === 'specificView' && <p>{earlier.at(-2).question}</p>}
      {last && <Recall row={last} />}
    </div>;
  }
  if (round.start === 'inquiry') {
    if (prompt.kind === 'hesitation') return <div className="survey-recall"><Recall row={last} /></div>;
    if (prompt.original) return <div className="survey-recall">
      <p>初答时你选了「{responses[prompt.original]}」</p>
      {prompt.kind === 'given' && <p>当时你认为{spoken(last)}。</p>}
    </div>;
    const scenes = earlier.filter(row => isScenario(row.kind));
    return <div className="survey-recall inquiry-recall">
      {scenes.map(row => <details key={row.id}>
        <summary><b>{spoken(row)}</b>　{row.question.slice(3, -2)}</summary>
        <p>{row.scene}</p>
        {row.note && <q>{row.note}</q>}
      </details>)}
    </div>;
  }
  const changed = ['role', 'effect', 'cost', 'fact'].includes(prompt.kind);
  const refs = changed ? round.refs.slice(0, 1) : round.refs;
  const initial = refs.map(id => {
    const item = caseForVersion(id, survey.version);
    const label = answerLabel(survey.answers[id], item);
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

export default function SurveyQuestion({ survey, prompt, send, inSheet, rememberDraft, back }) {
  const prefix = inSheet ? 'review' : 'survey';
  const Title = inSheet ? 'h3' : 'h1';
  const key = draftKey(survey, prompt);
  const previous = previousDraftKey(survey, prompt);
  const initial = prompt.previous?.note || '';
  const [note, setNote] = useState(() => inSheet || !rememberDraft ? initial : readDraft(key, previous, initial));
  const [writing, setWriting] = useState(Boolean(note));
  const textarea = useRef(null);
  const options = Object.entries(prompt.options);
  const pressure = prompt.kind !== 'opening';

  useEffect(() => {
    if (rememberDraft && !inSheet && pressure) migrateDraft(previous, key);
  }, [rememberDraft, inSheet, pressure, previous, key]);

  function choose(choice) {
    if (choice === 'own' && !note.trim()) return;
    if (choice === 'skip' && note.trim() && !globalThis.confirm('先到这里会放弃刚写的文字，确定吗？')) return;
    const value = choice === 'skip' ? '' : note.trim();
    const old = prompt.previous;
    if (old && changesContinuation(survey.version, old, { kind: prompt.kind, choice, note: value })) {
      const affected = pressure ? currentRound(survey).trail.length > survey.edit.index + 1 : dependentRounds(survey, prompt.id, { choice, note: value }).some(key => survey.rounds[key].trail.length);
      if (affected && !globalThis.confirm('相关追问将重新安排。原记录保存在报告的“修改前的追问”中。确认修改吗？')) return;
    }
    if (rememberDraft) saveDraft(key, '');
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

  const style = pressure ? 'survey-pressure' : prompt.main ? 'survey-proposition survey-direct' : 'survey-proposition';
  const description = prompt.main ? prefix + '-hint' : prompt.scene ? prefix + '-scene' : undefined;
  return <section className={'survey-question ' + style} aria-labelledby={prefix + '-prompt'} aria-describedby={description} tabIndex={-1}>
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
    {prompt.main && <p className="direct-hint" id={prefix + '-hint'}>
      完全认同哪一项，就选哪一项。其他情况都选“我拿不准”，追问时可以再说明。
    </p>}
    {pressure && <div className="survey-extras">
      <button type="button" className="survey-link" onClick={() => {
        setWriting(!writing);
        if (!writing) requestAnimationFrame(() => textarea.current?.focus());
      }} aria-expanded={writing}><PencilLine size={15} />{writing ? '收起补充' : note ? '查看补充' : prompt.kind === 'factor' ? '说明其他条件' : '自己说'}</button>
      <button type="button" className="survey-link" onClick={() => choose('skip')}>{prompt.stopLabel || '先到这里'}</button>
    </div>}
    {pressure && writing && <div className="survey-write">
      <textarea ref={textarea} rows={3} maxLength={noteLimit} value={note} aria-label="用自己的话回答"
        placeholder="可以只写这段话，也可以写完再选上面的选项。" onChange={event => {
          setNote(event.target.value);
          if (rememberDraft && !inSheet) saveDraft(key, event.target.value);
        }} onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) choose('own');
        }} />
      <div><span>{note.length} / {noteLimit}</span><button type="button" className="survey-link" disabled={!note.trim()} onClick={() => choose('own')}>只记录这段话<ChevronRight size={16}/></button></div>
    </div>}
  </section>;
}
