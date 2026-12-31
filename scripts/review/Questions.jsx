import React, { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Question from '../../src/components/SurveyQuestion.jsx';
import { addChoice, allowed, edition, questionAt, selection, topics } from '../../src/lib/adaptive/engine.js';
import { examples } from './contexts.js';
import '../../src/styles-base.css';
import '../../src/styles-survey.css';
import '../../src/styles-adaptive.css';
import './questions.css';

const blank = { key: '', more: false, note: '' };

function Trial({ id, prior }) {
  const [steps, setSteps] = useState([]);
  const [draft, setDraft] = useState(blank);
  const panel = useRef(null);
  const history = steps.at(-1)?.history || prior;
  const { card, why } = questionAt(history, id, steps.length);
  useLayoutEffect(() => {
    if (steps.length || draft.key) panel.current.focus();
  }, [steps]);
  const submit = event => {
    event.preventDefault();
    const choice = selection(history, card, draft.key, draft.more);
    setSteps([...steps, { history: addChoice(history, card, ...choice), draft, question: card.q }]);
    setDraft(blank);
  };
  const back = () => {
    setDraft(steps.at(-1).draft);
    setSteps(steps.slice(0, -1));
  };
  return <section ref={panel} tabIndex={-1} className="branch review-trial">
    {steps.length > 0 && <button type="button" className="survey-link" onClick={back}>上一步</button>}
    {card ? <form onSubmit={submit}>
      <Question card={card} draft={draft} update={setDraft} history={history} />
      <button type="submit" className="survey-main" disabled={!allowed(card).includes(draft.key)}>提交并继续</button>
    </form> : <div className="review-result">
      <h1>本组结果</h1>
      {steps.map(({ question, draft }, index) => <section key={index}>
        <h2>{question}</h2>
        <p>{history[id][index].text}</p>
        {draft.note && <p>{draft.note}</p>}
      </section>)}
      <p>{why}</p>
      <button type="button" className="survey-main" onClick={() => { setSteps([]); setDraft(blank); }}>重新试答</button>
    </div>}
  </section>;
}

function Review() {
  const [id, setId] = useState(topics[0].id);
  const [route, setRoute] = useState(0);
  const index = topics.findIndex(topic => topic.id === id);
  const routes = examples.get(id);
  const prior = routes[route];
  const choose = next => { setId(next); setRoute(0); };
  return <div className="survey-app review-app">
    <header><strong>题库审阅</strong><span>{topics.length} 个议题 · 第 {edition} 稿</span><span>试答不保存</span></header>
    <main className="review-layout">
      <aside>
        <label htmlFor="review-topic">议题</label>
        <div className="review-topics">
          <select id="review-topic" value={id} onChange={event => choose(event.target.value)}>
            {topics.map(topic => <option key={topic.id} value={topic.id}>{topic.ix} · {topic.title}</option>)}
          </select>
          <button type="button" aria-label="上一议题" disabled={!index} onClick={() => choose(topics[index - 1].id)}><ChevronLeft /></button>
          <button type="button" aria-label="下一议题" disabled={index === topics.length - 1} onClick={() => choose(topics[index + 1].id)}><ChevronRight /></button>
        </div>
        <label htmlFor="review-route">前置回答</label>
        <select id="review-route" value={route} onChange={event => setRoute(Number(event.target.value))}>
          {routes.map((item, i) => <option key={i} value={i}>{i + 1} · {Object.values(item).flat().map(row => row.text).join(' → ') || '无前置回答'}</option>)}
        </select>
        {Object.keys(prior).length > 0 && <details className="review-originals" key={id + route}>
          <summary>查看前置问题</summary>
          {Object.entries(prior).flatMap(([name, rows]) => rows.map((row, stage) => <p key={name + stage}>
            {questionAt(prior, name, stage).card.q}<b>{row.text}</b>
          </p>))}
        </details>}
      </aside>
      <Trial key={id + route} id={id} prior={prior} />
    </main>
  </div>;
}

createRoot(document.getElementById('root')).render(<Review />);
