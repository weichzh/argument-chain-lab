import React, { useMemo, useState } from 'react';
import { domainOf } from '../data/reportDomains.js';
import { schedule, topics } from '../lib/adaptive/engine.js';
import { evaluateAdaptive } from '../lib/adaptive/scoring.js';
import { keyFor, retainApplicable, rowsFor } from '../lib/adaptive/session.js';
import { topicExport } from '../lib/adaptive/topicExport.js';
import { download } from '../lib/reportDownload.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import AdaptiveResult from './AdaptiveResult.jsx';
import ReportComposition from './ReportComposition.jsx';

function chartGroups(groups, rows) {
  const first = new Map(rows.filter(row => !row.card.stage).map(row => [row.card.id, row]));
  return groups.map(group => {
    if (group.main) return group;
    const row = first.get(group.topic.id);
    return {
      ...group, rows: row ? [row] : [], side: null, poles: [],
      question: row?.card.q || group.topic.title,
      direction: row?.answer.text || '不适用',
    };
  });
}

function jumpTo(id) {
  const target = document.getElementById(id);
  if (!target) return;
  if (target.tagName === 'DETAILS') target.open = true;
  const focus = target.tagName === 'DETAILS' ? target.querySelector('summary') : target;
  focus.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

function Summary({ session, local, position, rows, locate }) {
  const cards = useMemo(() => shareChoices(session), [session]);
  const chart = useMemo(() => ({ ...position, groups: chartGroups(position.groups, rows) }), [position, rows]);
  const reader = {
    start: () => jumpTo('match-details'),
    field: id => {
      if (document.getElementById('evidence-' + id)) jumpTo('evidence-' + id);
      else locate(null, id);
    },
    enter: ({ topic }) => locate(topic, null),
  };
  return <article className="survey-report final-report">
    <ReportComposition title="我的答卷" cards={cards} position={chart} reader={reader}
      survey={local ? session : null} onLocal={local} />
  </article>;
}

export default function SurveyAnswers({ session, edit, update, local }) {
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const rows = useMemo(() => rowsFor(session), [session.answers, session.notes]);
  const plan = useMemo(() => schedule(session.answers), [session.answers]);
  const skipped = plan.rows.filter(r => r.state === 'skip').map(r => ({ ...r, title: topics.find(t => t.id === r.id).title }));
  const { score, position } = useMemo(() => evaluateAdaptive(rows, session.checks, session.endorsements, session.special),
    [rows, session.checks, session.endorsements, session.special]);
  const locate = (topic, field) => {
    setQuery('');
    setDomain(field || '');
    requestAnimationFrame(() => jumpTo(topic ? 'record-' + topic + ':0' : 'answer-search'));
  };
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
  const save = () => download('政治立场测试答卷.json', {
    edition: session.edition, score,
    answers: rows.map(({ card, answer, note }) => ({
      topic: card.title, scope: card.scope, caption: card.caption, question: card.q, answer, note,
    })),
    skipped,
  });
  const phrase = query.trim().toLowerCase();
  const visible = rows.filter(({ card, answer, note }) => (!domain || domainOf.get(card.id) === domain)
    && [card.title, card.scope, card.caption, card.q, answer.text, note].join(' ').toLowerCase().includes(phrase));
  const controls = update ? { answerSpecial, endorse, respond } : {};
  return <>
    {plan.done && <Summary session={session} local={local} position={position} rows={rows} locate={locate} />}
    <div className="branch answer-list">
      <AdaptiveResult score={score} {...controls} />
      <button className="survey-link" type="button" onClick={save}>下载答卷</button>
      <div className="answer-search">
        <input type="search" id="answer-search" aria-label="搜索原答" placeholder="搜索题目、回答或补充说明"
          value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="筛选领域" value={domain} onChange={event => setDomain(event.target.value)}>
          <option value="">全部领域</option>
          {score.fields.map(field => <option key={field.id} value={field.id}>{field.title}</option>)}
        </select>
      </div>
      {!visible.length && <p role="status">没有符合条件的回答。</p>}
      {visible.map(row => <section className="branch-record" id={'record-' + keyFor(row.card)} key={keyFor(row.card)} tabIndex={-1}>
        <div className="branch-meta">{row.card.title}</div>
        {row.card.scope && <p>{row.card.scope}</p>}
        {row.card.caption && <p>{row.card.caption}</p>}
        <h2>{row.card.q}</h2>
        <p>{row.answer.text}</p>
        {row.note && <p>{row.note}</p>}
        {edit && <button type="button" className="survey-link" onClick={() => edit(row)}>修改回答</button>}
        <button type="button" className="survey-link" onClick={() =>
          download('political-topic-' + row.card.id + '.json', topicExport(rows, score, row.card.id))}>下载单题记录</button>
      </section>)}
      {skipped.length > 0 && <details><summary>不适用的议题（{skipped.length}）</summary>
        {skipped.map(item => <p key={item.id}>{item.title}　{item.why}</p>)}
      </details>}
    </div>
  </>;
}
