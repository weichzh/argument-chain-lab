import { surveyVersion } from '../lib/surveyBank.js';
import React, { useState } from 'react';
import { BookOpen, ChevronRight, Download } from 'lucide-react';
import { ReportSheet } from './ReportDetails.jsx';
import { version } from '../../package.json';
import { edition, replies } from '../lib/adaptive/engine.js';
import { download } from '../lib/reportDownload.js';
import './research.css';

const origin = import.meta.env.VITE_RESEARCH_ORIGIN;
const enabled = location.protocol !== 'file:' && (/^https:\/\/[a-z0-9.-]+$/.test(origin)
  || (import.meta.env.DEV && origin === 'http://127.0.0.1:8793'));

async function send(method, body) {
  const response = await fetch(origin + '/v1/responses', {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 204) throw Error();
}

function newReceipt() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
}

export function Withdrawal() {
  const [receipt, setReceipt] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  if (!enabled) return null;
  async function remove() {
    setBusy(true);
    try {
      await send('DELETE', { receipt });
      setStatus('已处理。若凭证对应有效答卷，其内容已删除。');
      setReceipt('');
    } catch {
      setStatus('未能确认撤回，请保留凭证并重试。');
    } finally {
      setBusy(false);
    }
  }
  return <section className="local-entry research-withdrawal">
    <h3>撤回研究答卷</h3>
    <p>清除本地数据不会撤回已提交的答卷。请粘贴保存的撤回凭证。</p>
    <div>
      <input aria-label="撤回凭证" autoComplete="off" spellCheck={false} disabled={busy} value={receipt}
        onChange={e => { setReceipt(e.target.value.trim()); setStatus(''); }} />
      <button type="button" disabled={busy || !/^[a-f0-9]{64}$/.test(receipt)} onClick={remove}>确认撤回</button>
    </div>
    {status && <p role="status">{status}</p>}
  </section>;
}

const ratings = { 准确: '符合', 遗漏条件: '漏了条件', 不符: '不符合', 无法判断: '说不准' };
const titles = { confirm: '自愿贡献研究答卷', review: '核对提交内容', privacy: '隐私说明' };

function Rating({ value, onChange }) {
  return <fieldset className="research-rating">
    <legend>报告符合你的观点吗？<span>选填</span></legend>
    <div>
      {Object.entries(ratings).map(([key, label]) => <button type="button" key={key} aria-pressed={value === key}
        onClick={() => onChange(value === key ? null : key)}>{label}</button>)}
    </div>
  </fieldset>;
}

function DownloadReceipt({ receipt }) {
  return <button type="button" className="survey-link" onClick={() => download('撤回凭证.txt', receipt)}>
    <Download size={16} />下载撤回凭证
  </button>;
}

function Privacy() {
  return <div className="research research-privacy">
    <section>
      <h3>谁能看到我的回答？</h3>
      <p>项目维护者会查看答卷，用来改进题目和报告。答卷保存在 Cloudflare 的私有数据库中，不对外公开。</p>
    </section>
    <section>
      <h3>别人能从回答中认出我吗？</h3>
      <p>多道题的回答放在一起，可能让人认出你。请检查补充说明，避免提交姓名、联系方式等个人信息。</p>
      <p>为防止批量提交，系统会检查 IP 地址，但不会把它写入答卷。</p>
    </section>
    <section>
      <h3>如何撤回？</h3>
      <p>下载并保存撤回凭证。要删除答卷，请在“本地数据”中粘贴凭证，点击“确认撤回”。答卷保存满 90 天后，系统会自动删除。</p>
      <p>提交时会一并发送凭证。数据库只保存凭证摘要，无法找回原件。</p>
    </section>
  </div>;
}

function Review({ rows, data, receipt }) {
  return <div className="research research-review">
    <div className="research-row">
      <strong>{rows.length} 道题的回答</strong>
      {data.rating && <span className="research-note">报告评价 · {ratings[data.rating]}</span>}
    </div>
    <ol aria-label="本次提交的回答" tabIndex={0}>
      {data.answers.map(({ key, reply, note }, index) => <li key={key}>
        <div>
          <p>{rows[index].scene && rows[index].scene + ' '}{rows[index].statement}</p>
          <strong>{replies[reply]}</strong>
        </div>
        {note && <p className="research-note">{note}</p>}
      </li>)}
    </ol>
    <div className="research-row">
      <button type="button" className="survey-link" onClick={() => download('研究答卷.json', data)}>
        <Download size={16} />下载提交数据
      </button>
      <DownloadReceipt receipt={receipt} />
    </div>
  </div>;
}

function SubmissionResult({ receipt, retry }) {
  return <div className="research">
    <p role="status">{retry ? '未能确认提交。你可以重试，也可以凭撤回凭证删除可能已提交的答卷。' : '研究答卷已提交。感谢你的参与！'}</p>
    <p className="research-note">请下载并妥善保存撤回凭证。要提前删除答卷，请在“本地数据”中粘贴凭证，点击“确认撤回”。</p>
    <div className="research-row">
      <DownloadReceipt receipt={receipt} />
      {retry && <button type="button" className="survey-main" onClick={retry}>重试提交</button>}
    </div>
  </div>;
}

export function Research({ rows }) {
  const [view, setView] = useState(null);
  const [notes, setNotes] = useState(false);
  const [rating, setRating] = useState(null);
  const [receipt] = useState(newReceipt);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState('ready');
  if (!enabled) return null;
  const noteCount = rows.filter(row => row.note).length;
  const data = {
    version, modelVersion: surveyVersion, edition, consent: 1, notes, rating,
    answers: rows.map(({ key, reply, note }) => notes ? { key, reply, note } : { key, reply }),
  };
  async function submit() {
    setState('sending');
    try {
      await send('POST', { receipt, data });
      setState('sent');
    } catch {
      setState('error');
    }
  }
  function content() {
    if (view === 'review') return <Review rows={rows} data={data} receipt={receipt} />;
    if (view === 'privacy') return <Privacy />;
    if (state === 'sending') return <p role="status">正在提交…</p>;
    if (state !== 'ready') return <SubmissionResult receipt={receipt} retry={state === 'error' && submit} />;
    return <div className="research">
      <p>你的答卷能帮我们找出表述不清的题目，补上报告遗漏的观点。</p>
      <Rating value={rating} onChange={value => { setRating(value); setConsent(false); }} />
      <div className="research-scope">
        <div className="research-row">
          <strong>提交 {rows.length} 道题的回答</strong>
          <button type="button" className="survey-link" onClick={() => setView('review')}>核对内容<ChevronRight size={16} /></button>
        </div>
        {noteCount > 0 && <label><input type="checkbox" checked={notes}
          onChange={e => { setNotes(e.target.checked); setConsent(false); }} />一并提交 {noteCount} 条补充说明</label>}
        <p className="research-note">答卷不公开，但回答可能透露你的身份。我们会在 90 天后删除答卷。提交后，你可以用下载的凭证提前撤回。
          <button type="button" className="survey-link" onClick={() => setView('privacy')}>隐私说明</button>
        </p>
      </div>
      <div className="research-row research-confirm">
        <label><input type="checkbox" checked={consent}
          onChange={e => setConsent(e.target.checked)} />我同意将这份答卷用于研究</label>
        <button type="button" className="survey-main" disabled={!consent} onClick={submit}>提交研究答卷</button>
      </div>
    </div>;
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setView('confirm')}><BookOpen size={17} />{titles.confirm}</button>
    {view && <ReportSheet wide title={titles[view]}
      onBack={view === 'confirm' ? undefined : () => setView('confirm')} onDismiss={() => { setConsent(false); setView(null); }}>
      {content()}
    </ReportSheet>}
  </>;
}
