import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { edition, replies, schedule } from '../../src/lib/adaptive/engine.js';
import { topics } from '../../src/lib/surveyBank.js';
import { answer, contexts, describePrior, pendingQuestion } from './contexts.js';
import './questions.css';

function Trial({ id, prior }) {
  const [steps, setSteps] = useState([]);
  const [note, setNote] = useState('');
  const heading = useRef(null);
  const focusAfterAction = useRef(false);
  const answers = steps.at(-1) ?? prior;
  const plan = schedule(answers);
  const question = pendingQuestion(plan, id);
  const why = plan.skipped.find(item => item.id === id)?.why;
  useLayoutEffect(() => {
    if (focusAfterAction.current) heading.current.focus();
  }, [steps]);

  function choose(reply) {
    focusAfterAction.current = true;
    setSteps([...steps, answer(answers, question, reply, note)]);
    setNote('');
  }

  function back() {
    focusAfterAction.current = true;
    setNote(plan.rows.at(-1).note);
    setSteps(steps.slice(0, -1));
  }

  function restart() {
    focusAfterAction.current = true;
    setSteps([]);
    setNote('');
  }

  return <section className="review-trial">
    {question ? <div className="review-question" data-question-key={question.key}>
      {question.scene && <p className="review-scene">{question.scene}</p>}
      <h1 ref={heading} tabIndex={-1}>{question.statement}</h1>
      <label htmlFor="review-note">补充说明（选填）</label>
      <textarea id="review-note" maxLength={360} value={note} onChange={event => setNote(event.target.value)} />
      <div className="review-replies" role="group" aria-label="回答">
        {Object.entries(replies).map(([reply, label]) =>
          <button key={reply} type="button" onClick={() => choose(reply)}>{label}</button>)}
      </div>
    </div> : <div className="review-result">
      <h1 ref={heading} tabIndex={-1}>{steps.length ? '试答结束' : '当前前置条件下跳过该议题'}</h1>
      {why && <p>{why}</p>}
      {steps.length > 0 && <ol>
        {plan.rows.slice(-steps.length).map(row => <li key={row.key}>
          {row.scene && <p>{row.scene}</p>}
          <p>{row.statement}</p>
          <p><strong>{replies[row.reply]}</strong></p>
          {row.note && <p className="review-note">{row.note}</p>}
        </li>)}
      </ol>}
    </div>}
    {steps.length > 0 && <div className="review-actions">
      <button type="button" onClick={back}>上一步</button>
      {!question && <button type="button" onClick={restart}>重新试答</button>}
    </div>}
  </section>;
}

function Review() {
  const [index, setIndex] = useState(0);
  const [route, setRoute] = useState(0);
  const { id } = topics[index];
  const routes = contexts.get(id);
  const { answers, prior } = routes[route];
  const choose = next => { setIndex(next); setRoute(0); };
  return <div className="review-app">
    <header><strong>题库审阅</strong><span>{topics.length} 个议题 · 第 {edition} 稿</span><span>试答不保存</span></header>
    <main className="review-layout">
      <aside>
        <label htmlFor="review-topic">议题</label>
        <div className="review-topics">
          <select id="review-topic" value={id} onChange={event => choose(topics.findIndex(topic => topic.id === event.target.value))}>
            {topics.map((topic, i) => <option key={topic.id} value={topic.id}>{i + 1} · {topic.title}</option>)}
          </select>
          <button type="button" aria-label="上一议题" disabled={!index} onClick={() => choose(index - 1)}>‹</button>
          <button type="button" aria-label="下一议题" disabled={index === topics.length - 1} onClick={() => choose(index + 1)}>›</button>
        </div>
        <label htmlFor="review-route">前置回答</label>
        <select id="review-route" value={route} onChange={event => setRoute(Number(event.target.value))}>
          {routes.map(({ prior }, i) => <option key={i} value={i}>
            {prior.length ? describePrior(prior.at(-1)) : '无前置回答'}
          </option>)}
        </select>
        {prior.length > 0 && <details className="review-originals" key={id + route}>
          <summary>查看前置问题及回答</summary>
          {prior.map(row => <p key={row.key}>{row.statement}<strong>{replies[row.reply]}</strong></p>)}
        </details>}
      </aside>
      <Trial key={id + route} id={id} prior={answers} />
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<Review />);
