import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, Check, Copy, Download, ImageDown, Share2, X } from 'lucide-react';
import { encodeReport, siteAddress } from '../lib/reportSnapshot.js';
import { saveBlob } from '../lib/reportDownload.js';
import { savedReportKey, storeReport } from '../lib/reportStorage.js';

function ShareDialog({ image, error, url, card, onClose }) {
  const dialog = useRef(null);
  const visible = card.agreement ? '流派和一条认同' : '“还没有明确的流派”';
  const [preview, setPreview] = useState('');
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const input = useRef(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element.showModal();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!image) return;
    const src = URL.createObjectURL(image);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [image]);
  useEffect(() => {
    if (manual) {
      input.current.focus();
      input.current.select();
    }
  }, [manual]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('已复制分享链接');
      setManual(false);
    } catch {
      setManual(true);
      setMessage('请手动复制下方链接');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: '政治立场测试', url });
    } catch (e) {
      if (e.name !== 'AbortError') setMessage('暂时无法分享，请复制链接。');
    }
  };
  return <dialog ref={dialog} className="share-dialog" aria-labelledby="share-title" aria-describedby="share-privacy"
    onCancel={onClose} onClick={event => {
      if (event.currentTarget === event.target) onClose();
    }}>
    <div className="share-sheet">
      <header>
        <h2 id="share-title">分享报告</h2>
        <button type="button" aria-label="关闭" onClick={onClose}><X size={21} /></button>
      </header>
      <div className="share-preview">
        {preview ? <img src={preview} alt="公开的报告图片预览" /> : <p role="status">{error || '正在生成报告图片…'}</p>}
      </div>
      <p id="share-privacy">{url ? '链接和图片只展示' : '离线版可分享图片，只展示'}{visible}。</p>
      {manual && <input type="text" ref={input} value={url} readOnly aria-label="分享链接" onFocus={event => event.target.select()} />}
      <div className="share-controls">
        {url && <button className="survey-main" type="button" onClick={copy}><Copy size={17} />复制链接</button>}
        <button className={url ? 'report-button' : 'survey-main'} type="button" disabled={!image}
          onClick={() => saveBlob('political-report.png', image)}><Download size={18} />保存图片</button>
        {url && navigator.share && <button className="report-button" type="button" onClick={share} title="系统分享链接" aria-label="系统分享链接"><Share2 size={18} /></button>}
      </div>
      <div role="status" className="share-status">{message}</div>
    </div>
  </dialog>;
}

function existingReport(survey) {
  if (!survey || typeof document === 'undefined') return null;
  try {
    return savedReportKey(localStorage, survey);
  } catch {
    return null;
  }
}

export default function ReportActions({ card, survey, onStart, onLocal, continuation }) {
  const [sharing, setSharing] = useState(false);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(() => existingReport(survey));
  const [saveFailed, setSaveFailed] = useState(false);
  const site = siteAddress(globalThis.location?.href);
  const poster = useRef(null);
  const prepare = async mode => {
    setImageError('');
    if (mode === 'preview') setSharing(true);
    else setBusy(true);
    try {
      poster.current ??= import('../lib/reportPoster.js').then(module => module.reportPoster(card, site));
      const png = await poster.current;
      setImage(png);
      if (mode === 'download') saveBlob('political-report.png', png);
    } catch {
      poster.current = null;
      setImageError('图片生成失败，请重试。');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!survey) return;
    const refresh = () => setSaved(existingReport(survey));
    globalThis.addEventListener('storage', refresh);
    globalThis.addEventListener('report-removed', refresh);
    return () => {
      globalThis.removeEventListener('storage', refresh);
      globalThis.removeEventListener('report-removed', refresh);
    };
  }, [survey]);

  const save = () => {
    try {
      if (saved && localStorage.getItem(saved)) return onLocal();
      setSaved(storeReport(localStorage, survey, card));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };
  const notice = saveFailed ? '本机存储不可用或空间不足，请下载报告。'
    : saved ? '已保存完整答卷，可在“本地数据”中查看。' : '';
  return <div className="report-tools">
    {continuation}
    <div className={continuation ? 'report-buttons after-resume' : 'report-buttons'}>
      {onStart ? <button type="button" className="survey-main" onClick={onStart}>我也来测<ArrowRight size={18} /></button>
        : <button type="button" className={continuation ? 'report-button' : 'survey-main'} onClick={() => prepare('preview')}><Share2 size={18} />分享报告</button>}
      <button type="button" className="report-button" disabled={busy} onClick={() => prepare('download')}>
        <ImageDown size={18} />{busy ? '生成中…' : '保存图片'}
      </button>
      {survey && <button type="button" className="save-report" onClick={save} title="将完整答卷保存在本机">
        {saved ? <><Check size={17} />已保存</> : <><Bookmark size={17} />保存报告</>}
      </button>}
    </div>
    <div role="status" className="report-notice">{!sharing && imageError ? imageError : notice}</div>
    {sharing && <ShareDialog card={card} image={image} error={imageError} url={site && site + encodeReport(card)} onClose={() => setSharing(false)} />}
  </div>;
}
