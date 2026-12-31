import React from 'react';
import { referenceKinds } from '../data/surveySchools.js';

function Check({ prompt, respond }) {
  return <fieldset>
    <legend>{prompt.question}</legend>
    {Object.entries(prompt.options).map(([key, label]) => <label key={key} className="branch-choice">
      <input type="radio" disabled={!respond} name={'verify-' + prompt.key} checked={prompt.choice === key}
        onChange={() => respond(prompt.key, key)} />
      <span>{label}</span>
    </label>)}
    {respond && prompt.choice && <button type="button" className="survey-link" onClick={() => respond(prompt.key, null)}>撤销核对</button>}
  </fieldset>;
}

function Evidence({ item, respond, endorse }) {
  const { id, title, question, answer, check, specific, confirmed, conditional, position } = item;
  const status = item.pending ? '需要另行确认' : conditional ? '分情形' : confirmed ? '已核对' : '未确认';
  return <section className="branch-evidence">
    <div className="branch-meta">{title} · {status}</div>
    <p>{question}</p>
    <strong>{answer}</strong>
    {item.endorsement && <>
      <p>这道题与评分所用的主张有差别。只有你也同意下面的完整说法，才会纳入正式核对。</p>
      <label className="branch-choice">
        <input type="checkbox" disabled={!endorse} checked={item.endorsement.accepted}
          onChange={event => endorse(id, event.target.checked ? item.side : null)} />
        <span>{item.endorsement.question}　{item.endorsement.text}</span>
      </label>
    </>}
    {specific && <p>{specific.question}　{specific.answer}</p>}
    {position && <Check prompt={position} respond={respond} />}
    {check && <Check prompt={check} respond={respond} />}
  </section>;
}

function SpecialChecks({ groups, answer }) {
  if (!groups.length) return null;
  return <section className="branch-special">
    <h3>进一步核对</h3>
    {answer && <p>这些情境可以帮助区分相近的立场。可任选一组回答。改选后只保留仍适用的追问。整体匹配还需要核对各领域的核心主张。</p>}
    {groups.map(({ id, title, items }) => <details key={id}>
      <summary>{title} · {items.at(-1).choice ? '已答' : items.length > 1 ? '继续回答' : '可选'}</summary>
      {items.map(({ scene, question, options, choice }, index) => <div className="branch-evidence" key={index}>
        {scene && <p>{scene}</p>}
        <fieldset>
          <legend>{question}</legend>
          {Object.entries(options).map(([key, label]) => <label key={key} className="branch-choice">
            <input type="radio" disabled={!answer} name={'special-' + id + '-' + index} checked={choice === key}
              onChange={() => answer(id, index, key)} />
            <span>{label}</span>
          </label>)}
        </fieldset>
        {answer && choice && <button type="button" className="survey-link" onClick={() => answer(id, index, null)}>撤销这一步</button>}
      </div>)}
    </details>)}
  </section>;
}

function References({ title, entries, items }) {
  if (!entries.length) return null;
  const topicName = item => item.position ? '一般市场经营' : item.title;
  const names = ids => ids.map(id => topicName(items.get(id))).join('、');
  return <details className="branch-references">
    <summary>{title}（{entries.length}）　{entries.map(r => r.name).join('、')}</summary>
    {entries.map(r => <section className="branch-evidence" key={r.name}>
      <strong>{r.name}</strong> · {referenceKinds[r.kind]}
      <p>{r.idea}</p>
      <ul>{r.core.map(id => {
        const item = items.get(id);
        const answer = item.position ? item.position.options[item.position.choice] : item.endorsement?.text || item.answer;
        return <li key={id}>{topicName(item)}　{answer}
          {!item.confirmed && '（待核对）'}</li>;
      })}</ul>
      {r.supports.length > 0 && <p>其他相符　{names(r.supports)}</p>}
      {r.reservations.length > 0 && <p>存在分歧　{names(r.reservations)}</p>}
    </section>)}
  </details>;
}

export default function AdaptiveResult({ score, respond, endorse, answerSpecial }) {
  const { sources, fields, references, verified, overall, match } = score;
  const items = new Map(sources.map(item => [item.id, item]));
  return <section className="branch-result" tabIndex={-1} id="match-details" aria-label="意识形态匹配">
    <h2 aria-live="polite">{overall || '暂未确定整体流派'}</h2>
    {match && match !== overall && <p>已核对的局部参照　<strong>{match}</strong></p>}
    <p>已涉及 {score.answered} 个议题，其中 {score.comparable} 个可比较，{sources.filter(s => s.confirmed).length} 个通过情境核对。</p>
    {verified.length > 0 && <>
      <p>以下参照分别说明哪些主张相符。不同领域可以同时符合多个流派。</p>
      <References title="已核对的立场" entries={verified} items={items} />
    </>}
    <SpecialChecks groups={score.special} answer={answerSpecial} />
    {!sources.length ? !match && !score.special.length && <p>还没有足够的明确回答。略过、未定和无法对应的选项不计入匹配。</p> : <>
      <p>展开各领域核对具体情境。初步匹配只表示主张方向相符，整体流派需要跨领域的证据。</p>
      <References title="初步匹配" entries={references} items={items} />
      {fields.filter(field => field.topics.length).map(field => <details key={field.id} id={'evidence-' + field.id}>
        <summary>{field.title} · {field.topics.length} 项{field.name && '　' + field.name}</summary>
        {field.topics.map(id => <Evidence key={id} item={items.get(id)} respond={respond} endorse={endorse} />)}
      </details>)}
    </>}
  </section>;
}
