import React, { useState } from 'react';
import { byTopic } from '../lib/surveyBank.js';
import { promptAt, startRound } from '../lib/surveyPrompts.js';

const example = {
  answers: {
    'power.1': { choice: 'yes', note: '' },
    'power.2': { choice: 'no', note: '' },
    'power.3': { choice: 'yes', note: '' },
  },
};
const interpretations = {
  no: '“只要民生改善就可以免于改选”解释不了这两次回答。还需确认，改变判断的是禁令本身、它带来的后果，还是当事人重新考虑了原题。',
  yes: '当事人在有禁令的情况下仍接受免于改选。他完全可能同时反对禁令。还要确认他只接受这一例、允许其他做法，还是要求同类情形一律如此。',
  unsure: '当事人没有在新情境中作出取舍。可以先请他指出缺少的事实，或说明哪些理由让他为难。目前只知道他支持原题中的安排。',
  reject: '先停在题设。也许当事人怀疑禁止批评后还能否持续改善民生。除非他自己这样解释，否则连这个理由也只能算猜测。',
};

export default function MethodExample() {
  const [choice, setChoice] = useState('no');
  const round = startRound(example, byTopic.get('power'), false);
  const question = promptAt(round, example);
  const trail = [{ kind: question.kind, choice, note: '' }];
  const follow = promptAt({ ...round, trail }, example);
  return <figure className="method-example">
    <figcaption>对照示例<span>切换示例回答，不计入答卷</span></figcaption>
    <p>{question.scene}{question.question}</p>
    <div className="example-options" role="group" aria-label="示例回答">
      {Object.entries(question.options).map(([value, label]) =>
        <button key={value} type="button" aria-pressed={choice === value} onClick={() => setChoice(value)}>{label}</button>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <p>{interpretations[choice]}</p>
      <p className="example-follow">{follow ? <>网页接着问「{follow.question}」</> : '网页在这里结束这组追问。'}</p>
    </div>
  </figure>;
}
