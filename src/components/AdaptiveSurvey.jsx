import React, { useEffect, useMemo, useRef, useState } from 'react';
import AdaptiveResult from './AdaptiveResult.jsx';
import { scoreAdaptive } from '../lib/adaptive/scoring.js';
import { SurveyHeader } from './Landing.jsx';
import { allowed, instructions, preview, schedule, topics } from '../lib/adaptive/engine.js';
import { change, draftFor, emptySession, keyFor, pick, retainApplicable, rowsFor, submit } from '../lib/adaptive/session.js';
import { download } from '../lib/reportDownload.js';
import '../styles-adaptive.css';

function Question({ card, history, draft, update }) {
  const { key, more, note } = draft;
  const follow = allowed(card).includes(key) && preview(history, card, key);
  const combo = card.combo;
  const choices = Object.keys(card.choices);
  const option = symbol => {
    const multiple = combo?.keys.includes(symbol);
    const checked = multiple ? key.includes(symbol) : key === symbol;
    return <label className="branch-choice" key={symbol}>
      <input type={multiple ? 'checkbox' : 'radio'} name={card.id} checked={checked}
        onChange={() => update(pick(card, draft, symbol))} />
      <span>{card.choices[symbol].text}{symbol === 'M' && card.comboHint && '（' + card.comboHint + '）'}</span>
    </label>;
  };
  return <section className="branch-question" aria-labelledby={card.id}>
    <div className="branch-meta">{card.title} · {card.stage ? '追问 ' + card.stage : '初答'}</div>
    {card.scope && <p>{card.scope}</p>}
    {card.caption && <p>{card.caption}</p>}
    <h2 id={card.id}>{card.q}</h2>
    {combo && <>
      <p>{combo.notice || instructions[combo.mode][0]}</p>
      {[...combo.keys].map(option)}
      <p>或单选以下一项</p>
    </>}
    {choices.filter(k => !combo?.keys.includes(k)).map(option)}
    {follow?.type === 'optional' && <label className="branch-extra">
      <input type="checkbox" checked={more} onChange={() => update({ ...draft, more: !more })} />
      我还想回答「{follow.name}」
    </label>}
    {follow && (more || follow.type === 'required' || follow.plainQuestion) &&
      <p>接下来会问　{more || follow.type === 'required' ? follow.q : follow.plainQuestion}</p>}
    <textarea aria-label={card.title + '补充说明'} placeholder="补充说明（选填）" rows={2}
      value={note} onChange={e => update({ ...draft, note: e.target.value })} />
  </section>;
}

function AnswerList({ rows, skipped, edit, session, update }) {
  const score = useMemo(() => scoreAdaptive(rows, session.checks, session.endorsements, session.special), [rows, session.checks, session.endorsements, session.special]);
  const endorse = (id, key) => {
    const endorsements = { ...session.endorsements };
    const checks = { ...session.checks };
    if (key) endorsements[id] = key;
    else delete endorsements[id];
    delete checks[id];
    update(retainApplicable({ ...session, checks, endorsements }));
  };
  const respond = (id, key) => {
    const checks = { ...session.checks };
    if (id === 'market:policy') delete checks['market:context'];
    if (key) checks[id] = key;
    else delete checks[id];
    update(retainApplicable({ ...session, checks }));
  };
  const answerSpecial = (id, index, choice) => {
    const choices = (session.special?.[id] || []).slice(0, index);
    if (choice) choices.push(choice);
    update(retainApplicable({ ...session, special: { ...session.special, [id]: choices } }));
  };
  const save = () => download('分支问卷答卷.json', {
    edition: session.edition, score,
    answers: rows.map(({ card, answer, note }) => ({
      topic: card.title, scope: card.scope, caption: card.caption, question: card.q, answer, note,
    })),
    skipped,
  });
  return <>
    <AdaptiveResult answerSpecial={answerSpecial} endorse={endorse} score={score} respond={respond} />
    <button className="survey-link" type="button" onClick={save}>下载答卷</button>
    {rows.map(row => <section className="branch-record" key={keyFor(row.card)}>
      <div className="branch-meta">{row.card.title}</div>
      {row.card.scope && <p>{row.card.scope}</p>}
      {row.card.caption && <p>{row.card.caption}</p>}
      <h2>{row.card.q}</h2>
      <p>{row.answer.text}</p>
      {row.note && <p>{row.note}</p>}
      <button type="button" className="survey-link" onClick={() => edit(row)}>修改回答</button>
    </section>)}
    {skipped.length > 0 && <details><summary>不适用的议题（{skipped.length}）</summary>
      {skipped.map(item => <p key={item.id}>{item.title}　{item.why}</p>)}
    </details>}
  </>;
}

export default function AdaptiveSurvey({ session, update, home, local }) {
  const [review, setReview] = useState(false);
  const [edit, setEdit] = useState(null);
  const main = useRef(null);
  const previous = useRef([]);
  const { answers, drafts } = session;
  const { batch, done, rows } = useMemo(() => schedule(answers), [answers]);
  const records = useMemo(() => rowsFor(session), [answers, session.notes]);
  const skipped = rows.filter(r => r.state === 'skip').map(r => ({ ...r, title: topics.find(t => t.id === r.id).title }));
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
        !done && records.length > 0 && <button type="button" onClick={() => setReview(!review)}>{review ? '继续答题' : '答题卡'}</button>}
    </SurveyHeader>
    <main className="survey-body branch" tabIndex={-1} ref={main}>
      <div className="branch-meta">分支问卷　已结束 {rows.filter(r => ['done','skip'].includes(r.state)).length} / {topics.length} 个议题</div>
      <h1>{edit ? '修改回答' : list ? done ? '我的答卷' : '答题卡' : batch[0].field}</h1>
      {!records.length && <p>后续问题会根据你的选择调整。可在答题卡查看流派匹配、核对依据和下载答卷。</p>}
      {list ? <AnswerList session={session} update={update} rows={records} skipped={skipped} edit={startEdit} /> : <form onSubmit={next}>
        {edit && <p>修改后将保留仍然适用的回答，移除前提已变化的回答。</p>}
        {cards.map(card => <Question key={keyFor(card)} card={card} history={edit?.row.prev || answers}
          draft={edit?.draft || draftFor(session, card)}
          update={draft => edit ? setEdit({ ...edit, draft }) : update({ ...session, drafts: { ...drafts, [card.id]: draft } })} />)}
        <button type="submit" className="survey-main" disabled={!ready}>{edit ? '保存修改' : '提交并继续'}</button>
        {!ready && <p>请为每道题选择答案，也可以选择略过。</p>}
      </form>}
      {list && <button type="button" className="survey-link" onClick={() => {
        if (!globalThis.confirm('清除分支问卷的回答和草稿，重新开始吗？')) return;
        previous.current = [];
        update(emptySession());
        setReview(false);
      }}>重新开始分支问卷</button>}
    </main>
  </>;
}
