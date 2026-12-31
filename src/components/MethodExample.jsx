import React, { useState } from 'react';

const responses = [
  {
    label: '仍然接受',
    interpretation: '当事人在有禁令的情况下仍接受免于改选。他完全可能同时反对禁令。',
    follow: '你是接受这一次免于改选，还是认为处境相同的政府都可以免于改选？',
  },
  {
    label: '不再接受',
    interpretation: '“只要民生改善就可以免于改选”解释不了这两次回答。',
    follow: '改变判断的是禁令本身、它带来的后果，还是你重新考虑了原题？',
  },
  {
    label: '还没想好',
    interpretation: '当事人没有在新情境中作出取舍。目前只知道他支持原题中的安排。',
    follow: '你还想知道哪些事实，或者有哪些理由需要再比较？',
  },
  {
    label: '不接受题设',
    interpretation: '当事人可能怀疑禁止批评后还能否持续改善民生。先请他指出自己不接受的条件。',
    follow: '你觉得哪项条件无法与其他条件同时成立？',
  },
];

export default function MethodExample() {
  const [choice, setChoice] = useState(responses[1]);
  return <figure className="method-example">
    <figcaption>对照示例<span>切换示例回答，不计入答卷</span></figcaption>
    <p>政府仍然改善民生，但现在禁止居民公开批评政府。你还接受这届政府免于改选吗？</p>
    <div className="example-options" role="group" aria-label="示例回答">
      {responses.map(response =>
        <button key={response.label} type="button" aria-pressed={choice === response} onClick={() => setChoice(response)}>{response.label}</button>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <p>{choice.interpretation}</p>
      <p className="example-follow">可以接着问「{choice.follow}」</p>
    </div>
  </figure>;
}
