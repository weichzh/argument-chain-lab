import React from 'react';
import { Info } from 'lucide-react';
import { referenceKinds } from '../data/surveySchools.js';
import { resultSummary } from '../lib/adaptive/summary.js';
import { byTopic } from '../lib/surveyBank.js';
import AnswerChecks from './AnswerChecks.jsx';

export default function AdaptiveResult({ plan, score, position, showEvidence }) {
  const { title, idea, type } = resultSummary(plan, score, position);
  return <section className="branch-result" aria-label="意识形态匹配">
    <div className="result-title">
      <h2 aria-live="polite">{title}</h2>
      <button type="button" id={score.overall ? 'overall' : undefined} className="survey-link"
        aria-haspopup="dialog" onClick={showEvidence}>{type}<Info aria-hidden="true" size={16} /></button>
    </div>
    {idea && <p>{idea}</p>}
  </section>;
}

function RelatedPositions({ plan, score, position }) {
  const { title } = resultSummary(plan, score, position);
  const related = score.verified.filter(row => row.name !== title).map(row => row.name);
  if (score.match && score.match !== title && !related.includes(score.match)) related.unshift(score.match);
  const self = position.match?.domains?.includes('economy') && plan.positions.power === 'local';
  return <>
    {self && <p>{position.match.agreement[0].text}。</p>}
    {score.arrangement && score.authority !== title && <p>{score.arrangement}</p>}
    {related.length > 0 && <p>还有{related.slice(0, 3).join('、')}{related.length > 3 && '等'}主张与你的回答相符。</p>}
  </>;
}

function References({ title, entries, sources, preliminary }) {
  if (!entries.length) return null;
  const names = ids => ids.map(id => byTopic.get(id).title).join('、');
  return <details className={preliminary ? 'preliminary-references' : 'branch-references'}>
    <summary>{title}（{entries.length}）　{entries.map(r => r.name).join('、')}</summary>
    {preliminary && <p>这些主张方向相符，还需要核对具体情境或区分相近的立场。</p>}
    {entries.map(r => <section key={r.name}>
      <strong>{r.name}</strong> · {referenceKinds[r.kind]}
      <p>{r.idea}</p>
      <ul>{r.core.map(id => {
        const source = sources.get(id);
        return <li key={id}>{source.title}　{source.answer}{!source.confirmed && '（待核对）'}</li>;
      })}</ul>
      {r.supports.length > 0 && <p>其他相符　{names(r.supports)}</p>}
      {r.reservations.length > 0 && <p>存在分歧　{names(r.reservations)}</p>}
    </section>)}
  </details>;
}

export function Evidence({ score, plan, position, locate, respond }) {
  const confirmed = score.sources.filter(s => s.confirmed).length;
  const sources = new Map(score.sources.map(s => [s.id, s]));
  const finished = new Set([...sources.keys(), ...plan.skipped.map(row => row.id)]);
  for (const row of plan.queue) finished.delete(row.id);
  return <section className="branch-evidence" id="match-details" tabIndex={-1}>
    <RelatedPositions plan={plan} score={score} position={position} />
    <p>已结束 {finished.size} / {byTopic.size} 个议题{plan.skipped.length > 0 && '，其中 ' + plan.skipped.length + ' 个未采用'}。</p>
    <p>已涉及 {score.answered} 个议题，{score.comparable} 个可比较{score.comparable > 0 && '，' + confirmed + ' 个通过情境核对'}。</p>
    {!score.overall && <p>暂未确定整体流派。{score.match && <>已核对的局部参照　<strong>{score.match}</strong></>}</p>}
    <References title="已核对的立场" entries={score.verified} sources={sources} />
    <References title="初步匹配" entries={score.references} sources={sources} preliminary />
    <AnswerChecks plan={plan} sources={sources} locate={locate} respond={respond} />
  </section>;
}
