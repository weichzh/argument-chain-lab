import React, { useLayoutEffect, useRef, useState } from 'react';
import { Grid3X3 } from 'lucide-react';
import AnswerSheet from './AnswerSheet.jsx';
import Question from './SurveyQuestion.jsx';
import SurveyAnswers, { ResultHeading } from './SurveyAnswers.jsx';
import { SurveyHeader } from './Landing.jsx';
import { schedule } from '../lib/adaptive/engine.js';
import { change, emptySession, extensionSize, resume, reviewAnswer, submit, undo } from '../lib/adaptive/session.js';
import '../styles-adaptive.css';

function estimatedRoundSize(session, plan) {
  if (session.extended) return extensionSize;
  if (plan.positions.power === 'unsure') return 5;
  if (plan.gates.central === 'no') return 7;
  return 17;
}

function confirmChanges(session, revised, withdrawn) {
  const removed = Object.keys(session.answers).filter(key => !revised.answers[key] && key !== withdrawn);
  const pending = schedule(session.answers).current;
  const next = schedule(revised.answers).current;
  const changes = [];
  if (removed.length) changes.push(removed.length + ' 条回答将不再适用');
  if (withdrawn && session.answers[withdrawn].note && next?.key !== withdrawn) changes.push('这一步的补充说明将被清除');
  if (session.draft && pending?.key !== next?.key && !revised.answers[pending?.key]) changes.push('当前题的补充说明将被清除');
  return !changes.length || globalThis.confirm(changes.join('，') + '。保存修改吗？');
}

export default function Survey({ session, update, home, local, blocked }) {
  const [sheet, setSheet] = useState(false);
  const [preview, setPreview] = useState(false);
  const [edit, setEdit] = useState(null);
  const main = useRef(null);
  const plan = schedule(session.answers);
  const list = !edit && (preview || session.report);
  const question = edit?.row || plan.current;
  const editRow = row => setEdit({ row, reply: row.reply, note: row.note });
  const back = () => {
    const previous = undo(session);
    if (previous === session) return editRow(plan.rows.at(-1));
    if (confirmChanges(session, previous, plan.rows.at(-1).key)) update(previous);
  };
  const restart = () => {
    if (!globalThis.confirm('清除本次回答和草稿，重新开始吗？已保存的报告会保留。')) return;
    setPreview(false);
    update(emptySession());
  };
  const save = (row, reply, note) => {
    const revised = change(session, row.key, reply, note);
    if (!confirmChanges(session, revised)) return;
    update(revised);
    if (sheet) {
      setSheet(false);
      return;
    }
    setEdit(null);
    setPreview(false);
    return true;
  };
  const respond = (key, reply) => {
    const revised = reviewAnswer(session, key, reply);
    if (!confirmChanges(session, revised, reply === null ? key : null)) return;
    setPreview(!revised.report);
    update(revised);
  };
  const choose = reply => {
    if (edit) return setEdit({ ...edit, reply });
    const revised = submit(session, reply);
    if (confirmChanges(session, revised)) update(revised);
  };
  const write = note => {
    if (edit) setEdit({ ...edit, note });
    else update({ ...session, draft: note });
  };
  const completed = plan.rows.length - session.roundStart;
  const total = Math.max(estimatedRoundSize(session, plan), completed + Math.max(plan.pendingCore, 1));
  const currentKey = list ? null : question.key;
  useLayoutEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    main.current.focus({ preventScroll: true });
  }, [currentKey, edit?.row]);
  return <>
    <SurveyHeader home={home} local={local} heading={list && <ResultHeading session={session} edit={editRow} />}>
      {!edit && plan.rows.length > 0 && <button type="button" className="open-answers" aria-haspopup="dialog" onClick={() => setSheet(true)}>
        <Grid3X3 size={15} aria-hidden="true" />答题卡
      </button>}
      {edit ? <button type="button" onClick={() => setEdit(null)}>取消修改</button>
        : list ? <button type="button" onClick={restart}>重新测试</button>
        : session.extended ? <button type="button" onClick={() => update({ ...session, report: true })}>查看答卷</button>
        : plan.rows.length > 0 && <button type="button" onClick={() => setPreview(true)}>先看结果</button>}
    </SurveyHeader>
    {sheet && <AnswerSheet rows={plan.rows} submit={save} onClose={() => setSheet(false)} />}
    <main className={list ? 'survey-body survey-wide' : 'survey-body branch one-question'} tabIndex={-1} ref={main}>
      {list ? <SurveyAnswers session={session} edit={editRow} save={save} respond={respond}
        local={local} more={session.report ? () => update(resume(session)) : () => setPreview(false)} /> : <>
        {!edit && <progress className="round-progress" aria-label="本轮预计进度" title="本轮预计进度会随回答调整"
          value={completed} max={total} />}
        <Question key={question.key} question={question} number={edit ? plan.rows.indexOf(edit.row) + 1 : plan.rows.length + 1}
          note={edit?.note ?? session.draft} editing={Boolean(edit)} blocked={blocked || sheet} selected={edit?.reply}
          previous={!edit && plan.rows.length ? back : null} choose={choose} write={write} />
        {edit && <button type="button" className="survey-main save-edit" onClick={() => save(edit.row, edit.reply, edit.note)}>保存修改</button>}
      </>}
    </main>
  </>;
}
