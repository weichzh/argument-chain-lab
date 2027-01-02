import { Withdrawal } from './Research.jsx';
import React, { useState } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import useDialogFocus from '../hooks/useDialogFocus.js';
import { readReport, storedReports } from '../lib/reportStorage.js';
import { download } from '../lib/reportDownload.js';
import { archivedRecords } from '../lib/surveyStorage.js';

const downloadProgress = state => download('argument-chain-local-progress.json', {
  schema: 'argument-chain-local-progress-export',
  version: 1,
  progress: state,
});

function SavedReports({ onReport }) {
  const [reports, setReports] = useState(() => {
    try {
      return storedReports(localStorage);
    } catch {
      return null;
    }
  });
  const [error, setError] = useState('');
  if (!reports) return <p role="alert">浏览器无法访问已保存的报告。</p>;
  if (!reports.length) return null;
  const view = key => {
    try {
      const report = readReport(localStorage, key);
      if (report) return onReport(report);
    } catch {
      setError('无法读取这份报告。');
      return;
    }
    setError('这份报告已移除或与当前版本不兼容。');
  };
  const remove = key => {
    if (!globalThis.confirm('删除这份报告及其保存的答卷？当前答题进度会保留。')) return;
    try {
      localStorage.removeItem(key);
      globalThis.dispatchEvent(new Event('report-removed'));
      setReports(reports.filter(row => row.key !== key));
      setError('');
    } catch {
      setError('浏览器无法删除这份报告。');
    }
  };
  return <section className="saved-reports" aria-label="已保存的报告">
    <h3>已保存的报告</h3>
    {reports.map(({ key, savedAt, card }) => <div key={key}>
      <button type="button" className="saved-report" onClick={() => view(key)}>
        <strong>{card.headline}</strong>
        <span>{new Date(savedAt).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
      </button>
      <button type="button" className="icon-button" onClick={() => remove(key)} aria-label={'删除' + card.headline + '报告'}><Trash2 size={16} /></button>
    </div>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}

function ArchiveDownload({ archive }) {
  const [records] = useState(() => {
    try {
      return archivedRecords(localStorage, archive);
    } catch {
      return null;
    }
  });
  if (!records) return <p role="alert">浏览器无法读取归档记录。</p>;
  if (!Object.keys(records).length) return null;
  return <section className="local-entry">
    <h3>归档记录</h3>
    <p>下载过去的测试进度和无法恢复的记录。</p>
    <button type="button" onClick={() => download('argument-chain-archive.json', records)}><Download size={16} />下载归档记录</button>
  </section>;
}

export default function LocalDataPanel({ state, hasProgress, onReport, onClear, onClose }) {
  const dialogRef = useDialogFocus(true, onClose);
  const [clearArmed, setClearArmed] = useState(false);
  const [error, setError] = useState('');
  const { archive, ...progress } = state;
  const clear = () => {
    if (!clearArmed) return setClearArmed(true);
    if (onClear()) return onClose();
    setError('浏览器无法清除全部数据。请检查存储权限后再试。');
  };
  return <div className="side-panel-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <aside ref={dialogRef} className="local-data-panel" role="dialog" aria-modal="true" aria-labelledby="local-data-title">
      <header>
        <h2 id="local-data-title">本地数据</h2>
        <button className="icon-button" type="button" onClick={onClose} aria-label="关闭"><X /></button>
      </header>
      <SavedReports onReport={onReport} />
      <section className="local-entry">
        <h3>答题进度</h3>
        <p>{hasProgress ? '下载文件包括本机保存的回答、补充说明和未提交的草稿。' : '还没有提交回答。'}</p>
        <button type="button" onClick={() => downloadProgress(progress)} disabled={!hasProgress}><Download size={16} />下载本地进度</button>
      </section>
      <ArchiveDownload archive={archive} />
      <Withdrawal />
      <div className="local-data-actions">
        {clearArmed && <p role="alert">将清除本测试在当前浏览器中的全部记录，包括已保存的报告和临时草稿。</p>}
        {error && <p role="alert">{error}</p>}
        <button type="button" onClick={clear}><Trash2 size={16} />{clearArmed ? '确认清除本地数据' : '清除本地数据'}</button>
        {clearArmed && <button type="button" onClick={() => { setClearArmed(false); setError(''); }}>取消</button>}
      </div>
    </aside>
  </div>;
}
