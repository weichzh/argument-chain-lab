import React, { useLayoutEffect, useRef, useState } from 'react';
import Question from './SurveyQuestion.jsx';
import SurveyAnswers from './SurveyAnswers.jsx';
import { SurveyHeader } from './Landing.jsx';
import { schedule } from '../lib/adaptive/engine.js';
import { change, emptySession, resume, submit, undo } from '../lib/adaptive/session.js';
import '../styles-adaptive.css';

export default function Survey({ session, update, home, local, blocked }) {
  const [review, setReview] = useState(false);
  const [edit, setEdit] = useState(null);
  const main = useRef(null);
  const plan = schedule(session.answers);
  const list = !edit && (review || session.report);
  const question = edit?.row || plan.current;
  const editRow = row => setEdit({ row, reply: row.reply, note: row.note });
  const back = () => {
    const previous = undo(session);
    if (previous === session) return editRow(plan.rows.at(-1));
    if (session.draft && !globalThis.confirm('返回上一题会放弃当前题的补充说明，继续吗？')) return;
    update(previous);
  };
  const restart = () => {
    if (!globalThis.confirm('清除本次回答和草稿，重新开始吗？已保存的报告会保留。')) return;
    setReview(false);
    update(emptySession());
  };
  const save = () => {
    const revised = change(session, edit.row.key, edit.reply, edit.note);
    const removed = plan.rows.length - Object.keys(revised.answers).length;
    const changes = [];
    if (removed) changes.push(removed + ' 条回答将不再适用');
    if (session.draft && !revised.draft) changes.push('当前题的补充说明将被清除');
    if (changes.length && !globalThis.confirm(changes.join('，') + '。保存修改吗？')) return;
    update(revised);
    setEdit(null);
    setReview(false);
  };
  const choose = reply => {
    if (edit) setEdit({ ...edit, reply });
    else update(submit(session, reply));
  };
  const write = note => {
    if (edit) setEdit({ ...edit, note });
    else update({ ...session, draft: note });
  };
  useLayoutEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    main.current.focus({ preventScroll: true });
  }, [list, question?.key, edit?.row]);
  return <>
    <SurveyHeader home={home} local={local}>
      {edit ? <button type="button" onClick={() => setEdit(null)}>取消修改</button>
        : session.report ? <button type="button" onClick={restart}>重新测试</button>
        : session.extended ? <button type="button" onClick={() => update({ ...session, report: true })}>查看答卷</button>
        : plan.rows.length > 0 && <button type="button" onClick={() => setReview(!review)}>{review ? '继续答题' : '答题卡'}</button>}
    </SurveyHeader>
    <main className={list ? 'survey-body survey-wide' : 'survey-body branch one-question'} tabIndex={-1} ref={main}>
      {list ? <SurveyAnswers session={session} edit={editRow}
        local={local} restart={restart} more={() => update(resume(session))} /> : <>
        <Question key={question.key} question={question} number={edit ? plan.rows.indexOf(edit.row) + 1 : plan.rows.length + 1}
          note={edit?.note ?? session.draft} editing={Boolean(edit)} blocked={blocked} selected={edit?.reply}
          previous={!edit && plan.rows.length ? back : null} choose={choose} write={write} />
        {edit && <button type="button" className="survey-main save-edit" onClick={save}>保存修改</button>}
      </>}
    </main>
  </>;
}
