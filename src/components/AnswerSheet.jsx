import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, PencilLine, Search, X } from 'lucide-react';
import { answerIndex, searchIndex } from '../lib/adaptive/answerIndex.js';
import { replies } from '../lib/adaptive/ballot.js';
import { downloadTopic } from '../lib/adaptive/topicExport.js';
import { questionPrompt } from './SurveyQuestion.jsx';

const stages = ['初答', '追问', '核对'];

function AnswerGrid({ rows, selected, select }) {
  const grid = useRef(null);
  const active = useRef(null);
  useEffect(() => {
    const showSelection = () => active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    showSelection();
    globalThis.addEventListener('resize', showSelection);
    return () => globalThis.removeEventListener('resize', showSelection);
  }, [selected, rows]);
  function move(event) {
    const columns = getComputedStyle(grid.current).gridTemplateColumns.split(' ').length;
    const index = rows.indexOf(selected);
    const next = {
      ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - columns,
      ArrowDown: index + columns, Home: 0, End: rows.length - 1,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    if (!rows[next]) return;
    select(rows[next].number);
    grid.current.children[next].focus({ preventScroll: true });
  }
  return <div className="answer-grid" role="group" aria-label="按题号选择" ref={grid} onKeyDown={move}>
    {rows.map(row => <button type="button" key={row.number} ref={selected === row ? active : null}
      aria-pressed={selected === row} tabIndex={selected === row ? 0 : -1} onClick={() => select(row.number)}
      aria-label={'第 ' + row.number + ' 题，' + row.title + '，' + row.answer}>
      <span>{row.number}</span><small>{row.label}</small>
    </button>)}
  </div>;
}

function AnswerPreview({ rows, selected, select, submit, exportTopic, note, write }) {
  const preview = useRef(null);
  const { row, stage, number, title } = selected;
  const prompt = questionPrompt(row);
  const at = rows.indexOf(selected);
  const [writing, setWriting] = useState(Boolean(note));
  const textarea = useRef(null);
  useLayoutEffect(() => {
    preview.current.scrollTop = 0;
    setWriting(Boolean(note));
  }, [selected]);
  return <div className="answer-preview" ref={preview}>
    <div className="answer-preview-head">
      <p aria-live="polite"><b>{stage} {number}</b>{title}</p>
      <button type="button" aria-label="查看上一题" disabled={!at} onClick={() => select(rows[at - 1].number)}><ChevronLeft size={19}/></button>
      <button type="button" aria-label="查看下一题" disabled={at === rows.length - 1} onClick={() => select(rows[at + 1].number)}><ChevronRight size={19}/></button>
    </div>
    <section className="survey-proposition" aria-labelledby="review-scene">
      {row.scene && <p className="review-context">{row.scene}</p>}
      <p className="survey-scene" id="review-scene">{row.statement}</p>
      {prompt && <h3 id="review-prompt">{prompt}</h3>}
      <div className="survey-options">
        {Object.entries(replies).map(([value, text]) => <button type="button" key={value}
          className={value === row.reply ? 'chosen' : ''} aria-pressed={value === row.reply}
          onClick={() => submit(row, value, note)}>
          {text}{value === row.reply && <Check size={17} aria-hidden="true" />}
        </button>)}
      </div>
      <div className="review-actions">
        <button type="button" className="survey-link" aria-expanded={writing} onClick={() => {
          setWriting(!writing);
          if (!writing) requestAnimationFrame(() => textarea.current?.focus());
        }}><PencilLine size={15} />{writing ? '收起补充' : '补充说明'}</button>
        <button type="button" className="survey-link" onClick={() => exportTopic(row.id)}>下载单题记录</button>
      </div>
      {writing && <div className="review-note">
        <textarea ref={textarea} rows={3} maxLength={360} value={note} aria-label="补充说明"
          onChange={event => write(event.target.value)} />
        <button type="button" className="survey-link" disabled={note === row.note}
          onClick={() => submit(row, row.reply, note)}>保存说明</button>
      </div>}
    </section>
  </div>;
}

export default function AnswerSheet({ rows, submit, onClose }) {
  const dialog = useRef(null);
  const entries = useMemo(() => answerIndex(rows), [rows]);
  const [stage, setStage] = useState('全部');
  const [number, select] = useState(rows.length);
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState({});
  const matches = useMemo(() => searchIndex(entries, search), [entries, search]);
  const pages = useMemo(() => [
    { title: '全部', rows: matches },
    ...stages.map(title => ({ title, rows: matches.filter(entry => entry.stage === title) })),
  ].filter(page => page.rows.length), [matches]);
  const current = pages.find(page => page.title === stage) || pages[0];
  const selected = current?.rows.find(row => row.number === number) || current?.rows[0];
  const canLeave = saved => {
    const pending = rows.filter(row => row.key !== saved && Object.hasOwn(notes, row.key) && notes[row.key] !== row.note);
    return !pending.length || globalThis.confirm('还有 ' + pending.length + ' 条补充说明未保存。放弃这些修改吗？');
  };
  const close = () => {
    if (canLeave(null)) onClose();
  };
  const revise = (row, reply, note) => {
    if (canLeave(row.key)) submit(row, reply, note);
  };
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element.showModal();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="answer-sheet" aria-modal="true" aria-labelledby="answers-title"
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        close();
      }
    }}
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="answer-layout">
      <header>
        <h2 id="answers-title">答题卡</h2>
        <span>重新选择即可改答</span>
        <button type="button" onClick={close} aria-label="关闭答题卡"><X size={21} /></button>
      </header>
      <div className="answer-index">
        <label className="answer-search"><Search size={17} aria-hidden="true" />
          <input type="search" value={search} aria-label="搜索已答题目" placeholder="搜索题号、议题或原话"
            onChange={event => { setSearch(event.target.value); setStage('全部'); select(null); }} />
        </label>
        {pages.length > 2 && <nav aria-label="答题阶段">{pages.map(page => <button type="button" key={page.title}
          aria-pressed={page === current} onClick={() => { setStage(page.title); select(null); }}>
          {page.title}<small>{page.rows.length}</small>
        </button>)}</nav>}
        {selected && <AnswerGrid rows={current.rows} selected={selected} select={select} />}
      </div>
      {selected ? <AnswerPreview rows={current.rows} selected={selected} select={select} submit={revise}
        note={notes[selected.row.key] ?? selected.row.note} write={note => setNotes({ ...notes, [selected.row.key]: note })}
        exportTopic={id => downloadTopic(rows, id)} /> :
        <p className="no-answers" role="status">没有找到相关回答，换个关键词试试。</p>}
    </div>
  </dialog>;
}
