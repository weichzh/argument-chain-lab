import { Research } from './Research.jsx';
import React, { useMemo, useState } from 'react';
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
import Question from './SurveyQuestion.jsx';
import { ReportSheet } from './ReportDetails.jsx';
import AnswerChecks from './AnswerChecks.jsx';

function belongsTo(row, field) {
  return domainOf.get(row.id) === field || (field === 'economy' && row.type === 'production');
}

function Summary({ session, local, more, plan, score, position, show }) {
  const cards = useMemo(() => session.report && shareChoices(session), [session]);
  const openTopic = topic => show({ topic });
  const reader = {
    field: id => {
      const type = id === 'economy' ? 'production' : 'association';
      const row = position.match?.domains?.includes(id) && plan.rows.find(item =>
        item.group === 'selfRule' && item.type === type && item.reply === 'yes');
      show({ field: id, target: row ? 'check-' + row.key : null });
    },
    openTopic,
    enter: ({ topic }) => openTopic(topic),
  };
  const overview = <AdaptiveResult plan={plan} score={score} position={position} report={session.report}
    showEvidence={() => show({ evidence: true })} showRecords={() => show({ records: true })} />;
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

function AnswerDetails({ page, show, plan, score, respond, edit, save }) {
  const [draft, setDraft] = useState(null);
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState('');
  const { rows, skipped } = plan;
  const field = score.fields.find(item => item.id === page.field);
  const { topic, evidence, records } = page;
  const title = field?.title || (topic && byTopic.get(topic).title) || (records ? '查看原答' : '判断依据');
  const locate = (id, key) => show({ topic: id, target: 'record-' + rows.findIndex(row => row.key === key) });
  const modify = topic && save ? row => setDraft({ row, reply: row.reply, note: row.note }) : edit;
  const exportTopic = id => downloadTopic(rows, id);
  const phrase = query.trim().toLowerCase();
  const visible = rows.map((row, index) => ({ row, index })).filter(({ row }) =>
    (topic ? row.id === topic : !domain || belongsTo(row, domain)) && [byTopic.get(row.id).title, row.scene, row.statement,
      replies[row.reply], row.note].join(' ').toLowerCase().includes(phrase));
  if (draft) return <ReportSheet key="edit" wide title="修改回答" onDismiss={() => setDraft(null)}>
    <div className="branch">
      <Question editing question={draft.row} number={rows.indexOf(draft.row) + 1} selected={draft.reply}
        note={draft.note} write={note => setDraft({ ...draft, note })} choose={reply => setDraft({ ...draft, reply })} />
      <button type="button" className="survey-main save-edit" onClick={() => {
        if (save(draft.row, draft.reply, draft.note)) setDraft(null);
      }}>保存修改</button>
    </div>
  </ReportSheet>;
  return <ReportSheet wide title={title} targetId={page.target} onDismiss={() => show(null)}>
    <div className="branch answer-list">
      {evidence && <>
        <Evidence score={score} plan={plan} locate={locate} respond={respond} />
        {skipped.length > 0 && <details><summary>未采用的议题（{skipped.length}）</summary>
          {skipped.map(item => <p key={item.id}>{item.title}　{item.why}</p>)}
        </details>}
      </>}
      {records && <div className="record-search">
        <input type="search" aria-label="搜索原答" placeholder="搜索题目、回答或补充说明"
          value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="筛选领域" value={domain} onChange={event => setDomain(event.target.value)}>
          <option value="">全部领域</option>
          {score.fields.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </div>}
      {(records || topic) && <>
        {!visible.length && <p role="status">没有符合条件的回答。</p>}
        {visible.map(({ row, index }) =>
          <Answer key={row.key} row={row} index={index} edit={modify} exportTopic={exportTopic} />)}
      </>}
      {(field || topic) && <div className="branch-evidence">
        <AnswerChecks plan={plan} field={field} topic={topic} sources={new Map(score.sources.map(row => [row.id, row]))}
          locate={locate} respond={respond} />
      </div>}
    </div>
  </ReportSheet>;
}

export default function SurveyAnswers({ session, edit, save: saveAnswer, local, restart, more, respond }) {
  const [page, show] = useState(null);
  const plan = schedule(session.answers);
  const { score, position } = evaluateAdaptive(session.answers);
  const { rows, skipped } = plan;
  const save = () => download('政治立场测试答卷.json', {
    edition: session.edition, score, skipped,
    answers: rows.map(({ id, scene, statement, reply, note }) => ({
      topic: byTopic.get(id).title, situation: scene || '', question: statement, choice: reply, answer: replies[reply], note,
    })),
  });
  return <>
    <Summary session={session} more={more} plan={plan} score={score} position={position} local={local} show={show} />
    <footer className="report-footer result-tools">
      <button type="button" aria-haspopup="dialog" onClick={() => show({ evidence: true })}>判断依据</button>
      <button type="button" onClick={save}><Download size={16} />下载答卷</button>
      {!session.report && restart && <button type="button" onClick={restart}>重新测试</button>}
    </footer>
    {session.report && edit && <Research key={JSON.stringify(session.answers)} rows={rows} />}
    {page && <AnswerDetails page={page} show={show} plan={plan} score={score} edit={edit} save={saveAnswer} respond={respond} />}
  </>;
}
