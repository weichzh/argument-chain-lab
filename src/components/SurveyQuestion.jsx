import React from 'react';
import { allowed, instructions, preview } from '../lib/adaptive/engine.js';
import { pick } from '../lib/adaptive/session.js';

export default function Question({ card, history, draft, update }) {
  const { key, more, note } = draft;
  const follow = allowed(card).includes(key) && preview(history, card, key);
  const combo = card.combo;
  const choices = Object.keys(card.choices);
  const option = symbol => {
    const multiple = combo?.keys.includes(symbol);
    const checked = multiple ? key.includes(symbol) : key === symbol;
    return <label className="branch-choice" key={symbol}>
      <input type={multiple ? 'checkbox' : 'radio'} name={card.id} checked={checked}
        onChange={() => update(pick(card, draft, symbol))} />
      <span>{card.choices[symbol].text}{symbol === 'M' && card.comboHint && '（' + card.comboHint + '）'}</span>
    </label>;
  };
  return <section className="branch-question" aria-labelledby={card.id}>
    <div className="branch-meta">{card.title} · {card.stage ? '追问 ' + card.stage : '初答'}</div>
    {card.scope && <p>{card.scope}</p>}
    {card.caption && <p>{card.caption}</p>}
    <h2 id={card.id}>{card.q}</h2>
    {combo && <>
      <p>{combo.notice || instructions[combo.mode][0]}</p>
      {[...combo.keys].map(option)}
      <p>或单选以下一项</p>
    </>}
    {choices.filter(k => !combo?.keys.includes(k)).map(option)}
    {follow?.type === 'optional' && <label className="branch-extra">
      <input type="checkbox" checked={more} onChange={() => update({ ...draft, more: !more })} />
      我还想回答「{follow.name}」
    </label>}
    {follow && (more || follow.type === 'required' || follow.plainQuestion) &&
      <p>接下来会问　{more || follow.type === 'required' ? follow.q : follow.plainQuestion}</p>}
    <textarea aria-label={card.title + '补充说明'} placeholder="补充说明（选填）" rows={2}
      value={note} onChange={e => update({ ...draft, note: e.target.value })} />
  </section>;
}
