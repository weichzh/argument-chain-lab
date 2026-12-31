import React, { useEffect, useMemo, useRef, useState } from 'react';
import Question from './SurveyQuestion.jsx';
import SurveyAnswers from './SurveyAnswers.jsx';
import { SurveyHeader } from './Landing.jsx';
import { allowed, schedule } from '../lib/adaptive/engine.js';
import { change, draftFor, emptySession, keyFor, submit } from '../lib/adaptive/session.js';
import '../styles-adaptive.css';

export default function Survey({ session, update, home, local }) {
  const [review, setReview] = useState(false);
  const [edit, setEdit] = useState(null);
  const main = useRef(null);
  const previous = useRef([]);
  const { answers, drafts } = session;
  const { batch, done, rows } = useMemo(() => schedule(answers), [answers]);
  const list = !edit && (review || done);
  const cards = edit ? [edit.row.card] : batch;
  const ready = cards.every(c => allowed(c).includes((edit?.draft || draftFor(session, c)).key));
  const startEdit = row => setEdit({ row, draft: { key: row.answer.symbol, more: row.answer.more, note: row.note } });
  const next = e => {
    e.preventDefault();
    if (!ready) return;
    const updated = edit ? change(session, edit.row, edit.draft) : submit(session, batch);
    previous.current.push(session);
    update(updated);
    setEdit(null);
    setReview(false);
  };
  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    main.current.focus({ preventScroll: true });
  }, [answers, review, edit?.row]);
  return <>
    <SurveyHeader home={home} local={local}>
      {!edit && !review && previous.current.length > 0 && <button type="button" onClick={() => {
        if (Object.keys(drafts).length && !globalThis.confirm('撤销上次提交会丢弃当前未提交的草稿，确定撤销吗？')) return;
        update(previous.current.pop());
      }}>撤销提交</button>}
      {edit ? <button type="button" onClick={() => setEdit(null)}>取消修改</button> :
        !done && Object.keys(answers).length > 0 && <button type="button" onClick={() => setReview(!review)}>{review ? '继续答题' : '答题卡'}</button>}
    </SurveyHeader>
    <main className={list && done ? 'survey-body survey-wide' : 'survey-body branch'} tabIndex={-1} ref={main}>
      <div className="branch-meta">已结束 {rows.filter(r => ['done','skip'].includes(r.state)).length} / {rows.length} 个议题</div>
      {(!list || !done) && <h1>{edit ? '修改回答' : list ? '答题卡' : batch[0].field}</h1>}
      {!Object.keys(answers).length && <p>后续问题会根据你的选择调整。可在答题卡查看流派匹配、核对依据和下载答卷。</p>}
      {list ? <SurveyAnswers session={session} update={update} edit={startEdit} local={local} /> : <form onSubmit={next}>
        {edit && <p>修改后将保留仍然适用的回答，移除前提已变化的回答。</p>}
        {cards.map(card => <Question key={keyFor(card)} card={card} history={edit?.row.prev || answers}
          draft={edit?.draft || draftFor(session, card)}
          update={draft => edit ? setEdit({ ...edit, draft }) : update({ ...session, drafts: { ...drafts, [card.id]: draft } })} />)}
        <button type="submit" className="survey-main" disabled={!ready}>{edit ? '保存修改' : '提交并继续'}</button>
        {!ready && <p>请为每道题选择答案，也可以选择略过。</p>}
      </form>}
      {list && <button type="button" className="survey-link" onClick={() => {
        if (!globalThis.confirm('清除本次回答和草稿，重新开始吗？')) return;
        previous.current = [];
        update(emptySession());
        setReview(false);
      }}>重新测试</button>}
    </main>
  </>;
}
