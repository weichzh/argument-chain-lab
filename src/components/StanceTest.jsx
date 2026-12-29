import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Eye, House, PencilLine, SkipForward } from 'lucide-react';
import { sessionDraftKey } from '../hooks/useSession.js';
import { NOTE_LIMIT, answerStance, openingCount, readStanceTest } from '../lib/stanceTest.js';
import { allocationContrasts, decisionTests, mirrorConditions } from '../data/stanceCases.js';
import { answerText, stepNames } from '../lib/stanceReport.js';

const draftKey = sessionDraftKey('stance');

export function clearStanceDraft() {
  try {
    globalThis.sessionStorage.removeItem(draftKey);
  } catch {
    return;
  }
}

const readNote = question => {
  try {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(draftKey));
    if (saved?.key === question.key && typeof saved.text === 'string') return saved.text;
  } catch {
    return question.note || '';
  }
  return question.note || '';
};

function contextEntries(question, sources) {
  const original = sources.filter(entry => entry.kind === 'opening');
  const latest = sources.at(-1);
  const probe = sources.find(entry => entry.kind === question.type);
  switch (question.kind) {
    case 'conflict':
    case 'allocation':
    case 'reason':
    case 'mirror':
    case 'expression':
    case 'stake':
    case 'fact':
    case 'revisit':
      return original;
    case 'cost':
      return [original[0], sources.findLast(entry => entry.kind === 'reason')];
    case 'difference':
      return [original[0], probe];
    case 'comparison':
      return [probe && probe.kind !== 'unclear' ? probe : original[0]];
    case 'reconsider':
      return [sources.find(entry => entry.kind === 'shared')];
    case 'remaining':
      return [sources.find(entry => ['reason', 'allocation'].includes(entry.kind)), latest];
    case 'distribution':
      return [original.find(entry => entry.policyIds[0] === question.target), latest];
    case 'detail':
      return latest.kind === 'expression' || latest.kind === 'allocation' ? original : [probe || original[0]];
    case 'evidence':
    case 'shared':
      return [];
    default:
      return [latest];
  }
}

function EarlierChoices({ question, sources }) {
  if (!sources.length) return null;
  const highlights = contextEntries(question, sources).filter(Boolean);
  const changed = sources.findLast(entry => ['cost', 'distribution', 'stake', 'mirror', 'conflict'].includes(entry.kind));
  const id = question.target || question.policyIds[0];
  const anchor = question.version !== 1 && question.kind === 'mirror' ? mirrorConditions[id].before
    : question.version !== 1 && question.type !== 'conflict' && ['cost', 'stake', 'fact', 'unclear'].includes(question.kind)
      ? decisionTests[id].anchor : null;
  const condition = changed?.kind === 'distribution' && ['remaining', 'alternative'].includes(question.kind)
    ? allocationContrasts[changed.choice].condition : changed?.situation;
  const premise = ['alternative', 'remaining', 'unclear'].includes(question.kind) && changed ? condition : anchor;
  return <div className="stance-context">
    {question.kind === 'shared' && <p className="stance-hint">把{question.values}放在一起看。</p>}
    {highlights.map(entry => {
      const principle = entry.kind === 'shared' && entry.choice === 'guides';
      const text = principle ? entry.situation : answerText(entry);
      return <p key={entry.key}>
        <span>{principle ? '你认可的理由' : entry.kind === 'opening' ? entry.topic : stepNames[entry.kind]}</span>
        <strong>{text.length > 140 ? text.slice(0, 139) + '…' : text}</strong>
        {entry.note && entry.choice !== 'own' && <span className="context-note">“{entry.note.length > 140 ? entry.note.slice(0, 139) + '…' : entry.note}”</span>}
      </p>;
    })}
    {premise && <p className="stance-anchor">{premise}</p>}
    <details>
      <summary>回看原题</summary>
      {sources.map(entry => <div key={entry.key}>
        {entry.situation && <p>{entry.situation}</p>}
        <p>{entry.question}</p>
        <strong>{entry.label}</strong>
        {entry.note && <p className="stance-note">{entry.note}</p>}
      </div>)}
    </details>
  </div>;
}

function StanceQuestion({ test, question, sources, dispatch }) {
  const card = useRef(null);
  const [draft, setDraft] = useState(() => readNote(question));
  const opening = question.kind === 'opening';
  const step = opening ? test.cursor + 1 : question.round;
  const total = opening ? openingCount : question.roundCount;

  useEffect(() => {
    card.current.focus({ preventScroll: true });
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const updateNote = text => {
    setDraft(text);
    try {
      globalThis.sessionStorage.setItem(draftKey, JSON.stringify({ key: question.key, text }));
    } catch {
      return;
    }
  };

  const select = choice => {
    const answer = { key: question.key, choice, note: choice === 'skip' ? '' : draft.trim() };
    const removed = question.choice ? test.answers.length - answerStance(test, answer).answers.length : 0;
    const warning = [
      choice === 'skip' && draft.trim() && '跳过会放弃这里写的文字。',
      removed && `改选会清除受影响的 ${removed} 条追问记录，其他初答会保留。`,
    ].filter(Boolean).join('');
    if (warning && !globalThis.confirm(`${warning}确认继续吗？`)) return;
    if (!question.choice || draft || question.note || removed) clearStanceDraft();
    dispatch({ type: 'ANSWER_STANCE', answer });
  };

  const handleKey = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.isComposing || event.target.tagName === 'TEXTAREA') return;
    if (question.input && draft.trim()) return;
    const option = question.options[Number(event.key) - 1];
    if (option) {
      event.preventDefault();
      select(option.id);
    }
  };

  const noteEditor = <div className="stance-editor">
    <label htmlFor="stance-note">{question.input || '可以和上面的选项一起保存，也可以只写自己的回答。'}</label>
    <textarea id="stance-note" rows={3} value={draft} maxLength={NOTE_LIMIT}
      onChange={event => updateNote(event.target.value)}
      onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.isComposing && draft.trim()) {
          event.preventDefault();
          select('own');
        }
      }} />
    <button className={`button ${question.input ? 'primary' : 'secondary'}`} type="button" disabled={!draft.trim()} onClick={() => select('own')}>
      {question.input ? '记下并继续' : '只记录这段话'}<ArrowRight size={16} aria-hidden="true" />
    </button>
  </div>;

  return <section ref={card} className="stance-question" tabIndex={-1} aria-labelledby="stance-prompt" onKeyDown={handleKey}>
    <div className="stance-progress">
      <span>{opening ? '初答' : '追问'} {step} / {total}{opening ? '' : ' 组'}</span>
      <progress aria-label={opening ? '初答题号' : '追问组号'} value={step} max={total} />
      <span>{opening ? question.topic : stepNames[question.kind]}</span>
    </div>
    <EarlierChoices question={question} sources={sources} />
    {question.situation && <p className="stance-situation">{question.kind === 'alternative' && '再假设，'}{question.situation}</p>}
    <h1 id="stance-prompt">{question.question}</h1>
    {question.input && noteEditor}
    <div className="stance-options">
      {question.options.map((option, index) => (
        <button type="button" key={option.id} aria-keyshortcuts={String(index + 1)}
          disabled={Boolean(question.input && draft.trim())}
          aria-pressed={question.choice ? question.choice === option.id : undefined} onClick={() => select(option.id)}>
          <kbd aria-hidden="true">{index + 1}</kbd>
          <span>{option.label}</span>
          {question.choice === option.id ? <Check size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
        </button>
      ))}
    </div>
    <div className="stance-extras">
      {!question.input && <details open={Boolean(draft) || undefined}>
        <summary><PencilLine size={16} aria-hidden="true" />{draft ? '我的想法' : '补充条件或自己回答'}</summary>
        {noteEditor}
      </details>}
      <button className="stance-link" type="button" onClick={() => select('skip')}>
        <SkipForward size={16} aria-hidden="true" />{opening ? '跳过' : '这组先到这里'}
      </button>
    </div>
  </section>;
}

export function StanceNavigation({ test, dispatch }) {
  const { entries, previousCursor } = readStanceTest(test);
  return <nav className="stance-nav" aria-label="立场测试导航">
    <button type="button" className="icon-button" aria-label="回到主页" onClick={() => dispatch({ type: 'EXIT_TO_LANDING' })}><House size={18} /></button>
    <button type="button" className="stance-link" disabled={previousCursor < 0} onClick={() => dispatch({ type: 'REVIEW_STANCE', cursor: previousCursor })}><ArrowLeft size={16} />上一题</button>
    <button type="button" className="stance-link" disabled={!entries.length} onClick={() => dispatch({ type: 'SHOW_STANCE_REPORT' })}><Eye size={16} />先看结果</button>
  </nav>;
}

export default function StanceTest({ test, dispatch }) {
  const { current, sources } = readStanceTest(test);
  return <main className="stance-reader">
    <StanceQuestion key={current.key} test={test} question={current} sources={sources} dispatch={dispatch} />
  </main>;
}
