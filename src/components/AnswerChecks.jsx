import React, { useId } from 'react';
import { byTopic } from '../lib/surveyBank.js';
import { probes } from '../lib/surveyProbes.js';
import { replies } from '../lib/adaptive/ballot.js';
import { canWithdraw, reviewQuestions } from '../lib/adaptive/session.js';

const kinds = {
  gate: '适用前提', position: '一般主张', alternative: '其他方案', institution: '制度安排',
  check: '情境核对', special: '进一步核对', detail: '补充问题',
};

const subjects = {
  selfRule: '自愿结社与共同决策',
  'power.3': '专家委员会与市长留任',
  workerControl: probes.ownership.subject,
  cooperative: '职工合作社与企业所有权',
};

function Check({ row, respond, locate }) {
  const label = useId();
  const { kind, key, reply, scene, statement } = row;
  const editable = respond && kind !== 'gate';
  return <div className="answer-check" data-question={key} id={'check-' + key} tabIndex={-1}>
    <div className="evidence-row">
      <div>
        <div className="branch-meta">{kinds[kind]} · {replies[reply] || '待回答'}</div>
        <div id={label}>
          {scene && <p className="check-scene">{scene}</p>}
          <p>{statement}</p>
        </div>
      </div>
      {reply && <button type="button" className="survey-link" onClick={() => locate(row.id, key)}>看原答</button>}
    </div>
    {editable && <div className="check-actions">
      <div className="check-options" role="radiogroup" aria-labelledby={label}>
        {Object.entries(replies).map(([value, text]) => <label key={value}>
          <input type="radio" name={'verify-' + key} checked={reply === value} onChange={() => respond(key, value)} />
          {text}
        </label>)}
      </div>
      {canWithdraw(row) && <button type="button" className="survey-link" onClick={() => respond(key, null)}>
        {kind === 'check' ? '撤销核对' : '撤销这一步'}
      </button>}
    </div>}
  </div>;
}

function SpecialChecks({ groups, locate, respond, expanded }) {
  if (!groups.size) return null;
  return <section className="branch-special">
    <h3>进一步核对</h3>
    {Array.from(groups, ([group, prompts]) => {
      const title = subjects[group] || probes[group]?.subject || byTopic.get(prompts[0].id).title;
      const answered = prompts.filter(row => row.reply).length;
      const status = answered === prompts.length ? '已答' : answered ? '继续回答' : '可选';
      return <details open={expanded} key={group} className="followup-evidence" data-group={group}>
        <summary>{title} · {status}</summary>
        {prompts.map(row => <Check key={row.key} row={row} respond={respond} locate={locate} />)}
      </details>;
    })}
  </section>;
}

export default function AnswerChecks({ plan, field, sources, respond, locate, topic }) {
  const prompts = respond ? reviewQuestions(plan) : plan.rows;
  if (topic) return prompts.filter(row => row.id === topic && !row.reply).map(row =>
    <Check key={row.key} row={row} respond={respond} locate={locate} />);
  const special = new Map();
  for (const row of prompts) {
    if (row.kind !== 'special') continue;
    if (field && !field.topics.includes(row.id) && !(field.id === 'economy' && row.type === 'production')) continue;
    if (!special.has(row.group)) special.set(row.group, []);
    special.get(row.group).push(row);
  }
  return <>
    {field && <section id={'evidence-' + field.id}>
      {field.topics.map(id => {
        const item = sources.get(id);
        const rows = prompts.filter(row => row.id === id && row.kind !== 'special');
        const same = rows.some(row => row.statement === item.answer);
        return <section key={id} className="topic-checks">
          <h3>{item.title}{item.status !== item.answer && <span> · {item.status}</span>}</h3>
          {!same && <p>{item.answer}</p>}
          {rows.map(row => <Check key={row.key} row={row} respond={respond} locate={locate} />)}
        </section>;
      })}
      {!field.topics.length && !special.size && <p>该领域暂无可核对的回答。</p>}
    </section>}
    <SpecialChecks groups={special} respond={respond} locate={locate} expanded={Boolean(field)} />
  </>;
}
