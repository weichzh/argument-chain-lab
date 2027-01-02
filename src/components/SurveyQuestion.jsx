import React, { useEffect } from 'react';
import { ArrowLeft, MessageSquarePlus } from 'lucide-react';
import { replies } from '../lib/adaptive/engine.js';
import { reportDomains, domainOf } from '../data/reportDomains.js';

const choices = Object.entries(replies);
const domainLabels = new Map(reportDomains.map(field => [field.id, field.title]));

export function questionPrompt({ statement, scene, kind }) {
  if (statement.endsWith('？') || scene?.endsWith('？')) return '';
  return kind === 'check' ? '在这种情况下，你还支持吗？' : '你支持吗？';
}

export default function Question({ question, number, note, write, choose, previous, editing, selected, blocked }) {
  const { id, scene, statement } = question;
  const prompt = questionPrompt(question);
  useEffect(() => {
    if (blocked) return;
    const press = event => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
        || event.isComposing || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (/^[123]$/.test(event.key)) {
        event.preventDefault();
        choose(choices[Number(event.key) - 1][0]);
      }
    };
    globalThis.addEventListener('keydown', press);
    return () => globalThis.removeEventListener('keydown', press);
  }, [choose, blocked]);
  return <section className="branch-question" aria-labelledby="proposition">
    <div className="branch-meta">
      <span>第 {number} 题</span><span>{domainLabels.get(domainOf.get(id))}</span>
      {editing && <span>修改回答</span>}
    </div>
    <div className="proposition" aria-live="polite" aria-atomic="true">
      {scene && <p className="question-scene">{scene}</p>}
      <h1 id="proposition">{statement}</h1>
      {prompt && <p className="question-prompt">{prompt}</p>}
    </div>
    <div className="vote-options" role="group" aria-labelledby="proposition">
      {choices.map(([key, title], index) =>
        <button type="button" key={key} data-vote={key} aria-keyshortcuts={String(index + 1)}
          aria-pressed={editing ? key === selected : undefined} onClick={() => choose(key)}>
          {title}<kbd aria-hidden="true">{index + 1}</kbd>
        </button>)}
    </div>
    <div className="question-tools">
      {previous && <button type="button" onClick={previous}><ArrowLeft size={16} />上一题</button>}
      <details open={Boolean(note) || editing}>
        <summary><MessageSquarePlus size={16} />补充说明</summary>
        <textarea aria-label="补充说明" rows={3} value={note} maxLength={360} placeholder="可以写下条件、其他主张或拿不准的地方"
          onChange={event => write(event.target.value)} />
      </details>
    </div>
  </section>;
}
