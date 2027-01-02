import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, Check, Copy, Download, ImageDown, Share2, X } from 'lucide-react';
import { reportDomains } from '../data/reportDomains.js';
import { chartDescription } from '../lib/reportChart.js';
import { encodeReport, siteAddress } from '../lib/reportSnapshot.js';
import { downloadFile } from '../lib/reportDownload.js';
import { savedReportKey, storeReport } from '../lib/reportStorage.js';

const poster = (card, site) => import('../lib/reportPoster.js').then(module => module.reportPoster(card, site));

function SharePreview({ card, site }) {
  const [image, setImage] = useState(null);
  const description = card.chart
    ? [card.headline, card.idea, ...card.fields.map((row, index) =>
      reportDomains[index].title + '，' + row.map(item => item.text).join('、')), chartDescription(card.chart)].join(' ')
    : [card.headline, card.agreement].filter(Boolean).join('，');
  const [error, setError] = useState('');
  const url = site && site + encodeReport(card);
  useEffect(() => {
    let current = true;
    let source;
    poster(card, site).then(file => {
      if (!current) return;
      source = URL.createObjectURL(file);
      setImage({ source, file, shareable: navigator.canShare?.({ files: [file] }) });
    }).catch(() => {
      if (current) setError('图片生成失败，请重试。');
    });
    return () => {
      current = false;
      if (source) URL.revokeObjectURL(source);
    };
  }, [card, site]);
  const native = navigator.share && image && (image.shareable || url);
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  const input = useRef(null);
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
      setMessage('请手动复制选中的链接');
    }
  };
  const share = async () => {
    try {
      await navigator.share(image.shareable ? { files: [image.file] } : { title: '政见图谱 · 政治立场测试', url });
    } catch (e) {
      if (e.name !== 'AbortError') setMessage('暂时无法分享，请先保存图片。');
    }
  };
  return <>
    <div className="share-preview">
      {image ? <img src={image.source} alt={description} /> : <p role="status">{error || '正在生成报告图片…'}</p>}
    </div>
    <p id="share-privacy">{!url && '离线图片不含二维码。'}原答和补充说明留在本机。</p>
    {manual && <input type="text" ref={input} value={url} readOnly aria-label="分享链接" onFocus={event => event.target.select()} />}
    <div className="share-controls">
      {native && <button className="survey-main" type="button" onClick={share}>
        <Share2 size={17} />{image.shareable ? '分享图片' : '分享链接'}
      </button>}
      <button className={native ? 'report-button' : 'survey-main'} type="button" disabled={!image}
        onClick={() => downloadFile(image.file)}><Download size={18} />保存图片</button>
      {url && <button className="report-button" type="button" onClick={copy}><Copy size={17} />复制链接</button>}
    </div>
    <div role="status" className="share-status">{message}</div>
  </>;
}

function ShareDialog({ card, site, onClose }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element.showModal();
    return () => {
      element.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="share-dialog" aria-labelledby="share-title" aria-describedby="share-privacy"
    onCancel={onClose} onClick={event => {
      if (event.currentTarget === event.target) onClose();
    }}>
    <div className="share-sheet">
      <header>
        <h2 id="share-title">分享报告</h2>
        <button type="button" aria-label="关闭" onClick={onClose}><X size={21} /></button>
      </header>
      <SharePreview card={card} site={site} />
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
  const [imageError, setImageError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(() => existingReport(survey));
  const [saveFailed, setSaveFailed] = useState(false);
  const site = siteAddress(globalThis.location?.href);
  const download = async () => {
    setImageError('');
    setBusy(true);
    try {
      downloadFile(await poster(card, site));
    } catch {
      setImageError('图片生成失败，请重试。');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!survey) return;
    const refresh = () => setSaved(existingReport(survey));
    refresh();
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
      setSaved(storeReport(localStorage, survey));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };
  const notice = saveFailed ? '本机存储不可用或空间不足，请下载报告。'
    : saved ? '已保存完整答卷，可在“本地数据”中查看。' : '';
  return <div className="report-tools">
    <div className={continuation ? 'report-buttons after-resume' : 'report-buttons'}>
      {continuation}
      {onStart ? <>
        <button type="button" className="survey-main" onClick={onStart}>我也来测<ArrowRight size={18} /></button>
        <button type="button" className="report-button" disabled={busy} onClick={download}>
          <ImageDown size={18} />{busy ? '生成中…' : '保存图片'}
        </button>
      </> : <button type="button" className={continuation ? 'share-report' : 'survey-main'} aria-label="分享报告"
        title="分享报告或保存图片" aria-haspopup="dialog" onClick={() => setSharing(true)}>
        <Share2 size={17} /><span>分享<span>报告</span></span>
      </button>}
      {survey && <button type="button" className="save-report" onClick={save} aria-label={saved ? '已保存' : '保存报告'}
        title={saved ? '查看本地数据' : '将完整答卷保存在本机'}>
        {saved ? <><Check size={17} />已保存</> : <><Bookmark size={17} /><span>保存<span>报告</span></span></>}
      </button>}
    </div>
    <div role="status" className="report-notice">{!sharing && imageError ? imageError : notice}</div>
    {sharing && <ShareDialog card={card} site={site} onClose={() => setSharing(false)} />}
  </div>;
}
