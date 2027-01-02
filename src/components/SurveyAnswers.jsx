import { Research } from './Research.jsx';
import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { domainOf } from '../data/reportDomains.js';
import { byTopic } from '../lib/surveyBank.js';
import { schedule, replies } from '../lib/adaptive/engine.js';
import { evaluateAdaptive } from '../lib/adaptive/scoring.js';
import { downloadTopic } from '../lib/adaptive/topicExport.js';
import { download } from '../lib/reportDownload.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import AdaptiveResult, { Evidence } from './AdaptiveResult.jsx';
import ReportComposition from './ReportComposition.jsx';

function jumpTo(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const section = target.closest('details');
  if (section) section.open = true;
  const focus = target.tagName === 'DETAILS' ? target.querySelector('summary') : target;
  focus.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

function belongsTo(row, field) {
  return domainOf.get(row.id) === field || (field === 'economy' && row.type === 'production');
}

function Summary({ session, local, more, plan, score, position, locate, filter }) {
  const cards = useMemo(() => session.report && shareChoices(session), [session]);
  const reader = {
    field: id => {
      if (position.match?.domains?.includes(id)) {
        const type = id === 'economy' ? 'production' : 'association';
        const row = plan.rows.find(item => item.group === 'selfRule' && item.type === type && item.reply === 'yes');
        if (row) return jumpTo('check-' + row.key);
      }
      if (document.getElementById('evidence-' + id)) jumpTo('evidence-' + id);
      else filter(id);
    },
    enter: ({ topic }) => locate(topic),
  };
  const overview = <AdaptiveResult plan={plan} score={score} position={position} locate={jumpTo} report={session.report} />;
  const continuation = session.report && more && plan.current
    ? <button type="button" className="survey-main" onClick={more}>继续细分<ArrowRight size={17} /></button> : null;
  const actions = { cards, survey: local ? session : null, onLocal: local, continuation };
  return <article className="survey-report final-report">
    <ReportComposition {...actions} position={position} reader={reader} overview={overview} />
  </article>;
}

function Answer({ row, index, edit, exportTopic }) {
  return <section className="branch-record" id={'record-' + index} tabIndex={-1}>
    <div className="branch-meta">第 {index + 1} 题　{byTopic.get(row.id).title}</div>
    {row.scene && <p>{row.scene}</p>}
    <h3>{row.statement}</h3>
    <strong>{replies[row.reply]}</strong>
    {row.note && <p>{row.note}</p>}
    <div className="record-actions">
      {edit && <button type="button" className="survey-link" onClick={() => edit(row)}>修改回答</button>}
      <button type="button" className="survey-link" onClick={() => exportTopic(row.id)}>下载单题记录</button>
    </div>
  </section>;
}

export default function SurveyAnswers({ session, edit, local, restart, more, respond }) {
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const records = useRef(null);
  const plan = schedule(session.answers);
  const { score, position } = evaluateAdaptive(session.answers);
  const { rows, skipped } = plan;
  const showRecords = (field, target) => {
    setQuery('');
    setDomain(field);
    records.current.open = true;
    requestAnimationFrame(() => jumpTo(target));
  };
  const locate = (id, key) => {
    const index = rows.findIndex(row => row.id === id && (!key || row.key === key));
    showRecords('', index < 0 ? 'answer-search' : 'record-' + index);
  };
  const exportTopic = id => downloadTopic(rows, id);
  const save = () => download('政治立场测试答卷.json', {
    edition: session.edition, score, skipped,
    answers: rows.map(({ id, scene, statement, reply, note }) => ({
      topic: byTopic.get(id).title, situation: scene || '', question: statement, choice: reply, answer: replies[reply], note,
    })),
  });
  const phrase = query.trim().toLowerCase();
  const visible = rows.map((row, index) => ({ row, index })).filter(({ row }) =>
    (!domain || belongsTo(row, domain)) && [byTopic.get(row.id).title, row.scene, row.statement,
      replies[row.reply], row.note].join(' ').toLowerCase().includes(phrase));
  return <>
    <Summary session={session} more={more} plan={plan} score={score} position={position} local={local} locate={locate}
      filter={id => showRecords(id, 'answer-search')} />
    <div className="branch answer-list">
      <Evidence score={score} plan={plan} locate={locate} respond={respond} />
      <button className="survey-link" type="button" onClick={save}><Download size={16} />下载答卷</button>
      {session.report && edit && <Research key={JSON.stringify(session.answers)} rows={rows} />}
      <details className="answer-records" ref={records} open>
        <summary>查看原答（{rows.length}）</summary>
        <div className="record-search">
          <input type="search" id="answer-search" aria-label="搜索原答" placeholder="搜索题目、回答或补充说明"
            value={query} onChange={event => setQuery(event.target.value)} />
          <select aria-label="筛选领域" value={domain} onChange={event => setDomain(event.target.value)}>
            <option value="">全部领域</option>
            {score.fields.map(field => <option key={field.id} value={field.id}>{field.title}</option>)}
          </select>
        </div>
        {!visible.length && <p role="status">没有符合条件的回答。</p>}
        {visible.map(({ row, index }) =>
          <Answer key={row.key} row={row} index={index} edit={edit} exportTopic={exportTopic} />)}
      </details>
      {skipped.length > 0 && <details className="skipped-topics"><summary>未采用的议题（{skipped.length}）</summary>
        {skipped.map(item => <p key={item.id}>{item.title}　{item.why}</p>)}
      </details>}
      {!session.report && restart && <button type="button" className="survey-link" onClick={restart}>重新测试</button>}
    </div>
  </>;
}
