import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { domainOf } from '../data/reportDomains.js';
import { byTopic } from '../lib/surveyBank.js';
import { schedule, replies } from '../lib/adaptive/engine.js';
import { evaluateAdaptive } from '../lib/adaptive/scoring.js';
import { topicExport } from '../lib/adaptive/topicExport.js';
import { download } from '../lib/reportDownload.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import AdaptiveResult, { Evidence } from './AdaptiveResult.jsx';
import ReportComposition from './ReportComposition.jsx';
import ReportActions from './ReportActions.jsx';

function jumpTo(id) {
  const target = document.getElementById(id);
  if (!target) return;
  if (target.tagName === 'DETAILS') target.open = true;
  const focus = target.tagName === 'DETAILS' ? target.querySelector('summary') : target;
  focus.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

function Summary({ session, local, more, plan, score, position, locate }) {
  const cards = useMemo(() => shareChoices(session), [session]);
  const reader = {
    field: id => jumpTo(document.getElementById('evidence-' + id) ? 'evidence-' + id : 'match-details'),
    enter: ({ topic }) => locate(topic),
  };
  const overview = <AdaptiveResult plan={plan} score={score} position={position} locate={jumpTo} />;
  const continuation = more && plan.current
    ? <button type="button" className="survey-main" onClick={more}>继续细分<ArrowRight size={17} /></button> : null;
  const actions = { cards, survey: local ? session : null, onLocal: local, continuation };
  if (!session.extended && plan.current) return <article className="branch brief-result final-report">
    <div className="school-heading">{overview}</div>
    <ReportActions {...actions} />
  </article>;
  return <article className="survey-report final-report">
    <ReportComposition {...actions} position={position} reader={reader} overview={overview} />
  </article>;
}

function Answer({ row, index, edit }) {
  return <section className="branch-record" id={'record-' + index} tabIndex={-1}>
    <div className="branch-meta">第 {index + 1} 题　{byTopic.get(row.id).title}</div>
    {row.scene && <p>{row.scene}</p>}
    <h3>{row.statement}</h3>
    <strong>{replies[row.reply]}</strong>
    {row.note && <p>{row.note}</p>}
    {edit && <button type="button" className="survey-link" onClick={() => edit(row)}>修改回答</button>}
  </section>;
}

export default function SurveyAnswers({ session, edit, local, restart, more }) {
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const records = useRef(null);
  const plan = schedule(session.answers);
  const { score, position } = evaluateAdaptive(session.answers);
  const { rows, skipped } = plan;
  const locate = (id, key) => {
    setQuery('');
    setDomain('');
    records.current.open = true;
    requestAnimationFrame(() => jumpTo('record-' + rows.findIndex(row => row.id === id && (!key || row.key === key))));
  };
  const save = () => download('政治立场测试答卷.json', {
    edition: session.edition, score, skipped,
    answers: rows.map(({ id, scene, statement, reply, note }) => ({
      topic: byTopic.get(id).title, situation: scene || '', question: statement, choice: reply, answer: replies[reply], note,
    })),
  });
  const phrase = query.trim().toLowerCase();
  const visible = rows.map((row, index) => ({ row, index })).filter(({ row }) =>
    (!domain || domainOf.get(row.id) === domain) && [byTopic.get(row.id).title, row.scene, row.statement,
      replies[row.reply], row.note].join(' ').toLowerCase().includes(phrase));
  const topics = new Set();
  return <>
    {session.report ? <Summary session={session} more={more} plan={plan} score={score} position={position} local={local} locate={locate} />
      : <h1 className="records-title">答题卡</h1>}
    <div className="branch answer-list">
      {session.report && <Evidence score={score} rows={rows} locate={locate} />}
      <details className="answer-records" ref={records} open={!session.report}>
        <summary>查看原答（{rows.length}）</summary>
        <div className="answer-search">
          <input type="search" aria-label="搜索原答" placeholder="搜索题目、回答或补充说明"
            value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="筛选领域" value={domain} onChange={event => setDomain(event.target.value)}>
            <option value="">全部领域</option>
            {score.fields.map(field => <option key={field.id} value={field.id}>{field.title}</option>)}
          </select>
        </div>
        {!visible.length && <p role="status">没有符合条件的回答。</p>}
        {visible.map(({ row, index }) => {
          const first = !topics.has(row.id);
          topics.add(row.id);
          return <div key={row.key}>
            <Answer row={row} index={index} edit={edit} />
            {first && <button type="button" className="survey-link topic-download" onClick={() =>
              download('political-topic-' + row.id + '.json', topicExport(rows, row.id))}>下载单题记录</button>}
          </div>;
        })}
      </details>
      {!session.report && <Evidence score={score} rows={rows} locate={locate} />}
      {skipped.length > 0 && <details className="skipped-topics"><summary>未采用的议题（{skipped.length}）</summary>
        {skipped.map(item => <p key={item.id}>{item.title}　{item.why}</p>)}
      </details>}
      <div className="survey-actions">
        <button className="survey-link" type="button" onClick={save}><Download size={16} />下载答卷</button>
        {!session.report && restart && <button type="button" className="survey-link" onClick={restart}>重新测试</button>}
      </div>
    </div>
  </>;
}
