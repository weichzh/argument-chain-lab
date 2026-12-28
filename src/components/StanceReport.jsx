import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Download, House, PencilLine, RotateCcw } from 'lucide-react';
import { readStanceTest, STANCE_VERSION } from '../lib/stanceTest.js';
import { stanceReport, stanceExport, stanceMarkdown, stanceExcerpt, stepNames } from '../lib/stanceReport.js';
import { DownloadSkill } from './Landing.jsx';
import { clearStanceDraft } from './StanceTest.jsx';

function InterviewSkill() {
  return <details className="interview-skill">
    <summary>用自己的问题继续访谈</summary>
    <p>解压后，将整个文件夹交给能运行 Python 3.10 或更高版本的对话助手。可以说出自己的困惑，也可以交给它一份单题记录。</p>
    <DownloadSkill />
  </details>;
}

function download(text, file, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  link.download = file;
  link.click();
  globalThis.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function CopyText({ label, value }) {
  const [status, setStatus] = useState('');
  const content = useRef(null);
  useEffect(() => {
    if (status !== 'copied') return;
    const timer = globalThis.setTimeout(() => setStatus(''), 2200);
    return () => globalThis.clearTimeout(timer);
  }, [status]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('manual');
      requestAnimationFrame(() => content.current?.select());
    }
  };
  return <>
    <button type="button" className="stance-link" onClick={copy}>
      {status === 'copied' ? <Check size={16} /> : <Copy size={16} />}
      <span aria-live="polite">{status === 'copied' ? '已复制' : label}</span>
    </button>
    {status === 'manual' && <label className="manual-copy">浏览器无法自动复制，请复制下面的文字。
      <textarea readOnly rows={5} value={value} ref={content} onFocus={e => e.target.select()} />
    </label>}
  </>;
}

function Record({ entry, onEdit, onPolicy }) {
  return <div className="stance-record">
    <div className="record-label">
      <span>{entry.kind === 'opening' ? entry.topic : stepNames[entry.kind]}</span>
      <button className="stance-link" type="button" onClick={() => onEdit(entry)} aria-label={`修改回答 · ${entry.topic} · ${stepNames[entry.kind]}`}><PencilLine size={15} aria-hidden="true" />修改</button>
    </div>
    {entry.situation && <p>{entry.situation}</p>}
    <p>{entry.question}</p>
    {entry.choice !== 'own' && <strong>{entry.label}</strong>}
    {entry.note && <p className="stance-note">{entry.note}</p>}
    {entry.kind === 'opening' && <button className="stance-link policy-link" type="button" onClick={() => onPolicy(entry)}>
      进入逐题论证<ArrowRight size={16} />
    </button>}
  </div>;
}

function Handoff({ round }) {
  const json = JSON.stringify(stanceExcerpt(round), null, 2);
  const prompt = `请用 $stance-interview 接着聊「${round.topic}」。下面是我选的这组题设和回答，请保留我明确想停下的地方。\n\n${json}`;
  return <div className="stance-handoff">
    <p>只带走这件事的题设和回答，交给已加载访谈 Skill 的助手继续讨论。</p>
    <div className="button-row">
      <CopyText label="复制这段去访谈" value={prompt} />
      <button className="stance-link" type="button" onClick={() => download(json, 'stance-interview-topic.json', 'application/json')}>
        <Download size={16} />下载本题记录
      </button>
    </div>
  </div>;
}

function ReviewRound({ round, lead, ...actions }) {
  const { topic, trail, sources } = round;
  return <article className="stance-round">
    <div className="finding-title"><h3>{topic}</h3><span>{round.heading}</span></div>
    <p className={lead ? 'stance-finding stance-highlight' : 'stance-finding'}>{round.summary}</p>
    <details>
      <summary>{trail[0].version === STANCE_VERSION ? '核对、修改或继续访谈' : '核对原题与修改回答'}</summary>
      {[...sources, ...trail].map(entry => <Record key={entry.key} entry={entry} {...actions} />)}
      {trail[0].version === STANCE_VERSION && <Handoff round={round} />}
    </details>
  </article>;
}

export default function StanceReport({ test, dispatch }) {
  const heading = useRef(null);
  const { entries, next } = readStanceTest(test);
  const { remaining, rounds } = stanceReport(entries);
  const finished = !next;
  const edit = entry => dispatch({ type: 'REVIEW_STANCE', cursor: entries.indexOf(entry) });
  const policy = entry => dispatch({ type: 'OPEN_POLICY', policyId: entry.policyIds[0] });
  const restart = () => {
    if (!globalThis.confirm('重新测试会清除本轮立场测试的回答和草稿，逐题论证的进度会保留。确认重新测试吗？')) return;
    clearStanceDraft();
    dispatch({ type: 'RESTART_STANCE' });
  };

  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return <main className="stance-reader stance-report">
    <nav className="stance-nav" aria-label="测试结果导航">
      <button className="icon-button" type="button" aria-label="回到主页" onClick={() => dispatch({ type: 'EXIT_TO_LANDING' })}><House size={18} /></button>
      <button className="stance-link" type="button" onClick={() => download(stanceMarkdown(entries, finished), 'stance-test.md', 'text/markdown')}><Download size={16} />导出记录</button>
      {!finished ? <button type="button" className="button primary" onClick={() => dispatch({ type: 'OPEN_STANCE' })}>继续测试<ArrowRight size={16} /></button>
        : rounds.length > 0 && <CopyText label="复制小结" value={rounds.map(r => `${r.topic}\n${r.summary}`).join('\n\n')} />}
    </nav>
    <h1 ref={heading} tabIndex={-1}>{finished ? '这次选择的理由与边界' : '目前的选择'}</h1>
    {rounds.length > 0 ? <section aria-label="追问记录" className="stance-rounds">
      {rounds.map((round, index) => <ReviewRound key={round.number} lead={index === 0} round={round} onEdit={edit} onPolicy={policy} />)}
    </section> : <p className="stance-intro">{finished
      ? '这次只记录了初答。你可以展开一题重新考虑。' : '初答已保存。继续测试后，会根据你的回答选择追问。'}</p>}
    {remaining.length > 0 && <section className="stance-openings">
      <h2>{rounds.length ? '其他初答' : '最初的选择'}</h2>
      <p>{finished && test.version === STANCE_VERSION
        ? '还有想多谈一会儿的题目？展开一题，可以只追问这一件事。'
        : '展开可修改回答，或另行核对同一主题的完整政策。'}</p>
      {remaining.map(entry => <details key={entry.key}>
        <summary><span>{entry.topic}</span><strong>{entry.label}</strong></summary>
        <Record entry={entry} onEdit={edit} onPolicy={policy} />
        {finished && test.version === STANCE_VERSION && entry.choice !== 'skip' &&
          <button type="button" className="button secondary" onClick={() => dispatch({ type: 'EXTEND_STANCE', id: entry.policyIds[0] })}>
            再想想这道题<ArrowRight size={16} />
          </button>}
      </details>)}
    </section>}
    <InterviewSkill />
    <footer className="stance-report-actions">
      <button className="button quiet" type="button" onClick={() => download(JSON.stringify(stanceExport(entries, finished), null, 2), 'stance-test.json', 'application/json')}>导出 JSON</button>
      <button className="stance-link" type="button" onClick={restart}><RotateCcw size={16} />重新测试</button>
    </footer>
  </main>;
}
