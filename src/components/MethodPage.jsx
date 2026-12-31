import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, ChevronDown } from 'lucide-react';
import { Comparison, Conflict, Contrast, Judgment, Practice, Premises, Questions, References, Revision, Tools } from './MethodChapters.jsx';

const chapters = [
  ['judgment', '立场的范围', '先把判断放回原来的情境', Judgment],
  ['premises', '事实与规范', '从一个事实到一项主张', Premises],
  ['contrast', '对照检验', '用两种解释设计下一问', Contrast],
  ['conflict', '冲突与例外', '把决定权和结果分开', Conflict],
  ['comparison', '价值的可比性', '必须作决定，也可以保留两种理由', Comparison],
  ['revision', '反例与修订', '用反例检验访谈者的解释', Revision],
  ['references', '流派与制度', '一个名称能概括哪些判断', References],
  ['practice', '访谈步骤', '自己做一次访谈', Practice],
  ['tools', '网页与 Skill', '同一方法的两种用法', Tools],
  ['questions', '常见问题', '常见问题', Questions],
];

function MethodContents({ active }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);
  const closeOnEscape = event => {
    if (!expanded || event.key !== 'Escape') return;
    setExpanded(false);
    toggle.current.focus();
  };
  return <nav className="method-contents" aria-label="方法论目录" onKeyDown={closeOnEscape}>
    <button ref={toggle} type="button" aria-expanded={expanded} aria-controls="method-sections" onClick={() => setExpanded(!expanded)}>
      目录<span>{chapters.find(([id]) => id === active)?.[1]}</span><ChevronDown size={16} />
    </button>
    <ol id="method-sections">
      {chapters.map(([id, label]) => <li key={id}>
        <a href={'#method-' + id} onClick={() => setExpanded(false)} aria-current={active === id ? 'location' : undefined}>{label}</a>
      </li>)}
    </ol>
  </nav>;
}

export default function MethodPage({ onTest, started, completed }) {
  const [active, setActive] = useState(chapters[0][0]);
  useLayoutEffect(() => {
    const link = document.getElementById(location.hash.slice(1));
    const title = link?.matches('.method-page h2') ? link : document.getElementById('method');
    title.focus({ preventScroll: true });
    if (title === link && title.id !== 'method') title.scrollIntoView({ behavior: 'instant' });
    else globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  useEffect(() => {
    const titles = chapters.map(([id]) => document.getElementById('method-' + id));
    const update = () => {
      const last = document.documentElement.scrollHeight <= globalThis.scrollY + globalThis.innerHeight + 1;
      const index = last ? chapters.length - 1 : titles.findLastIndex(title => title.getBoundingClientRect().top <= 110);
      setActive(chapters[Math.max(index, 0)][0]);
    };
    update();
    globalThis.addEventListener('scroll', update, { passive: true });
    globalThis.addEventListener('resize', update);
    return () => {
      globalThis.removeEventListener('scroll', update);
      globalThis.removeEventListener('resize', update);
    };
  }, []);
  return <main className="method-page">
    <MethodContents active={active} />
    <article>
      <header>
        <h1 id="method" tabIndex={-1}>完整方法论</h1>
        <p>两个人都选了“支持”。只换一个条件，其中一人就犹豫了。他们起初各自认同的是什么？</p>
        <p>我们把立场理解为一组有条件、有理由、可以修订的判断。先听取具体回答，再用新情境区分几种可能的解释。最后，连访谈者自己的概括也要经得起反例。</p>
      </header>
      {chapters.map(([id, , title, Chapter]) => <section key={id} aria-labelledby={'method-' + id}>
        <h2 id={'method-' + id} tabIndex={-1}>{title}</h2><Chapter />
      </section>)}
      <footer>
        <button className="survey-main" type="button" onClick={onTest}>{completed ? '查看答卷' : started ? '继续测试' : '开始测试'}<ArrowRight size={17} /></button>
        <a href="#method">回到开头<ArrowUp size={15} /></a>
      </footer>
    </article>
  </main>;
}
