import { surveyVersion } from '../lib/surveyBank.js';
import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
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
  return <details className="research">
    <summary>撤回研究答卷</summary>
    <p>清除本地数据不会撤回已提交的答卷。请输入提交时保存的凭证。</p>
    <input aria-label="撤回凭证" autoComplete="off" disabled={busy} value={receipt}
      onChange={e => { setReceipt(e.target.value.trim()); setStatus(''); }} />
    <button type="button" disabled={busy || !/^[a-f0-9]{64}$/.test(receipt)} onClick={remove}>确认撤回</button>
    <p role="status">{status}</p>
  </details>;
}

export function Research({ rows }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(false);
  const [rating, setRating] = useState('');
  const [receipt] = useState(newReceipt);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState('ready');
  if (!enabled) return null;
  const data = {
    version, modelVersion: surveyVersion, edition, consent: 1, notes, rating: rating || null,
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
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}><BookOpen size={17} />自愿贡献研究答卷</button>
    {open && <ReportSheet wide title="自愿贡献研究答卷" onDismiss={() => setOpen(false)}>
      <div className="research">
        <p>项目维护者将使用你的政治立场回答改进题目和报告。答卷存入 Cloudflare D1 私有数据库，满 90 天后每日清理。服务使用 IP 地址限制请求频率。回答组合可能识别个人，请勿填写身份信息。</p>
        <fieldset disabled={state !== 'ready'}>
          <label>报告是否符合你的观点？
            <select value={rating} onChange={e => { setRating(e.target.value); setConsent(false); }}>
              <option value="">暂不评价</option>
              {['准确', '遗漏条件', '不符', '无法判断'].map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
          {rows.some(row => row.note) && <label><input type="checkbox" checked={notes}
            onChange={e => { setNotes(e.target.checked); setConsent(false); }} />一并提交全部补充说明</label>}
          <p>提交预览 · 应用 {version} · 模型 {surveyVersion} · 题库 {edition} · 授权版本 1</p>
          <ol>{rows.map(row => <li key={row.key}>{row.scene} {row.statement} <strong>{replies[row.reply]}</strong>
            {notes && row.note && <p>{row.note}</p>}</li>)}</ol>
          <details><summary>查看完整数据</summary><pre>{JSON.stringify(data, null, 2)}</pre></details>
        </fieldset>
        <p>请保存撤回凭证。提交时会同时发送凭证，数据库仅保存其摘要。可在“本地数据”中凭此撤回。</p>
        <code>{receipt}</code>
        <button type="button" className="survey-link" onClick={() => download('撤回凭证.txt', receipt)}>下载撤回凭证</button>
        <label><input type="checkbox" checked={consent} disabled={state !== 'ready'}
          onChange={e => setConsent(e.target.checked)} />我同意提交以上内容用于项目研究</label>
        {state !== 'sent' && <button type="button" className="survey-main" disabled={!consent || state === 'sending'}
          onClick={submit}>{state === 'error' ? '重试提交' : '提交研究答卷'}</button>}
        <p role="status">{({ sending: '正在提交…', sent: '研究答卷已提交。', error: '未能确认提交，请保留凭证。可重试或凭此撤回。' })[state]}</p>
      </div>
    </ReportSheet>}
  </>;
}
