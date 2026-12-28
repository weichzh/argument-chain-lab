import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { currentPrompt, reviewAnswer } from '../lib/surveyState.js';
import { answerPages, reviewPages } from '../lib/surveyReview.js';
import { kindNames } from '../lib/surveyReport.js';
import SurveyQuestion from './SurveyQuestion.jsx';

function defaultPage(survey, pages) {
  const stage = ['verify', 'reveal'].includes(survey.phase) ? 'extra'
    : ['pressure', 'result'].includes(survey.phase) ? 'rounds' : 'initial';
  return pages.find(page => page.id === stage) || pages[0];
}

function AnswerGrid({ rows, selected, select }) {
  const grid = useRef(null);
  const active = useRef(null);
  useEffect(() => {
    active.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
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

function AnswerPreview({ survey, page, selected, select, submit }) {
  const preview = useRef(null);
  const editing = reviewAnswer(survey, selected.target);
  const prompt = currentPrompt(editing);
  const at = page.rows.indexOf(selected);
  const title = prompt.kind === 'opening' ? selected.title : selected.title + ' · ' + kindNames[prompt.kind];
  useLayoutEffect(() => {
    preview.current.scrollTop = 0;
  }, [selected]);
  return <div className="answer-preview" ref={preview}>
    <div className="answer-preview-head">
      <p aria-live="polite"><b>{page.title} {selected.number}</b>{title}</p>
      <button type="button" aria-label="查看上一题" disabled={!at} onClick={() => select(page.rows[at - 1].number)}><ChevronLeft size={19}/></button>
      <button type="button" aria-label="查看下一题" disabled={at === page.rows.length - 1} onClick={() => select(page.rows[at + 1].number)}><ChevronRight size={19}/></button>
    </div>
    {['skip', 'own'].includes(prompt.previous.choice) && <p className="previous-answer">上次选择了{prompt.previous.choice === 'own' ? '自己说' : '先到这里'}</p>}
    <SurveyQuestion key={prompt.id} survey={editing} prompt={prompt} inSheet rememberDraft
      send={event => submit({ ...event, type: 'revise', target: selected.target })} />
  </div>;
}

export default function AnswerSheet({ survey, send, onClose }) {
  const dialog = useRef(null);
  const pages = useMemo(() => answerPages(survey), [survey]);
  const start = defaultPage(survey, pages);
  const [stage, setStage] = useState(start.id);
  const [number, select] = useState(start.rows.at(-1).number);
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => reviewPages(pages, search), [pages, search]);
  const current = filtered.find(page => page.id === stage) || filtered[0];
  const selected = current?.rows.find(row => row.number === number) || current?.rows[0];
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
        onClose();
      }
    }}
    onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="answer-layout">
      <header>
        <h2 id="answers-title">答题卡</h2>
        <span>重新选择即可改答</span>
        <button type="button" onClick={onClose} aria-label="关闭答题卡"><X size={21} /></button>
      </header>
      <div className="answer-index">
        <label className="answer-search"><Search size={17} aria-hidden="true" />
          <input type="search" value={search} aria-label="搜索已答题目" placeholder="搜索题号、议题或原话"
            onChange={event => { setSearch(event.target.value); select(null); }} />
        </label>
        {filtered.length > 1 && <nav aria-label="答题阶段">{filtered.map(page => <button type="button" key={page.id}
          aria-pressed={page === current} onClick={() => { setStage(page.id); select(null); }}>
          {page.title}<small>{page.rows.length}</small>
        </button>)}</nav>}
        {selected && <AnswerGrid rows={current.rows} selected={selected} select={select} />}
      </div>
      {selected ? <AnswerPreview survey={survey} page={current} selected={selected} select={select}
        submit={event => { send(event); onClose(); }} /> :
        <p className="no-answers" role="status">没有找到相关回答，换个关键词试试。</p>}
    </div>
  </dialog>;
}
