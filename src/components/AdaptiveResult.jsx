import React from 'react';
import { referenceKinds } from '../data/surveySchools.js';
import { replies } from '../lib/adaptive/ballot.js';
import { resultSummary } from '../lib/adaptive/summary.js';
import { byTopic } from '../lib/surveyBank.js';

export default function AdaptiveResult({ plan, score, position, locate }) {
  const { title, idea, type } = resultSummary(plan, score, position);
  const related = score.verified.filter(row => row.name !== title).map(row => row.name);
  if (score.match && score.match !== title && !related.includes(score.match)) related.unshift(score.match);
  const self = position.match?.domains?.includes('economy') && plan.positions.power === 'local';
  return <section className="branch-result" aria-label="意识形态匹配">
    <div className="position-title">
      <h1 tabIndex={-1}>我的答卷</h1>
      <span>已答 {plan.rows.length} 题</span>
    </div>
    {score.overall ? <button id="overall" type="button" className="survey-link" onClick={() => locate('match-details')}>{type}</button>
      : <div className="result-label">{type}</div>}
    <h2>{title}</h2>
    {idea && <p>{idea}</p>}
    {self && <p>{position.match.agreement[0].text}。</p>}
    {score.arrangement && score.authority !== title && <p>{score.arrangement}</p>}
    {related.length > 0 && <p>还有{related.slice(0, 3).join('、')}{related.length > 3 && '等'}主张与你的回答相符。</p>}
  </section>;
}

export function Evidence({ score, rows, locate }) {
  const confirmed = score.sources.filter(s => s.confirmed).length;
  const followups = rows.filter(row => ['special', 'detail'].includes(row.kind));
  const sources = new Map(score.sources.map(s => [s.id, s]));
  const names = ids => ids.map(id => byTopic.get(id).title).join('、');
  return <section className="branch-evidence" id="match-details" tabIndex={-1}>
    <h2>判断依据</h2>
    <p>涉及 {score.answered} 个议题{confirmed > 0 && '，' + confirmed + ' 个通过情境核对'}。</p>
    {followups.length > 0 && <details className="followup-evidence">
      <summary>进一步核对的回答（{followups.length}）</summary>
      {followups.map(row => <div className="evidence-row" key={row.key}>
        <div>
          <div className="branch-meta">{byTopic.get(row.id).title} · {replies[row.reply]}</div>
          {row.scene && <p>{row.scene}</p>}
          <p>{row.statement}</p>
        </div>
        <button type="button" className="survey-link" onClick={() => locate(row.id, row.key)}>看原答</button>
      </div>)}
    </details>}
    {score.verified.length > 0 && <details className="branch-references">
      <summary>已核对的立场（{score.verified.length}）</summary>
      {score.verified.map(r => <section key={r.name}>
        <strong>{r.name}</strong> · {referenceKinds[r.kind]}
        <p>{r.idea}</p>
        <ul>{r.core.map(id => <li key={id}>{sources.get(id).answer}</li>)}</ul>
        {r.supports.length > 0 && <p>其他相符　{names(r.supports)}</p>}
        {r.reservations.length > 0 && <p>存在分歧　{names(r.reservations)}</p>}
      </section>)}
    </details>}
    {score.fields.filter(field => field.topics.length).map(field =>
      <details key={field.id} id={'evidence-' + field.id}>
        <summary>{field.title} · {field.topics.length} 项{field.name && '　' + field.name}</summary>
        {field.topics.map(id => {
          const item = sources.get(id);
          return <div className="evidence-row" key={id}>
            <div>
              <div className="branch-meta">{item.title}{item.status !== item.answer && ' · ' + item.status}</div>
              <p>{item.answer}</p>
            </div>
            <button type="button" className="survey-link" onClick={() => locate(id)}>看原答</button>
          </div>;
        })}
      </details>)}
  </section>;
}
