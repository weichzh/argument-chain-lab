import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, Check, ChevronDown, Copy, Download, ImageDown, Share2, X } from 'lucide-react';
import { encodeReport, headlineParts, siteAddress } from '../lib/reportSnapshot.js';
import { savePoster } from '../lib/reportDownload.js';
import { savedReportKey, storeReport } from '../lib/reportStorage.js';

const poster = (card, site) => import('../lib/reportPoster.js').then(module => module.reportPoster(card, site));

function SharePreview({ option, site }) {
  const { kind, card } = option;
  const [image, setImage] = useState(null);
  const [error, setError] = useState('');
  const url = site && site + encodeReport(card);
  useEffect(() => {
    let current = true;
    poster(card, site).then(png => {
      if (current) setImage(png);
    }).catch(() => {
      if (current) setError('图片生成失败，请重试。');
    });
    return () => { current = false; };
  }, [card, site]);
  const visible = kind === '摘要' ? '当前结果和简短说明' : card.agreement ? kind + '和一条认同' : '“还没有明确的流派”';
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
  return <>
    <div className="share-preview">
      {image ? <img src={image} alt={[card.headline, card.agreement].filter(Boolean).join('，')} /> : <p role="status">{error || '正在生成报告图片…'}</p>}
    </div>
    <p id="share-privacy">{url ? '链接和图片只展示' : '离线图片只展示'}{visible}。</p>
    {manual && <input type="text" ref={input} value={url} readOnly aria-label="分享链接" onFocus={event => event.target.select()} />}
    <div className="share-controls">
      {url && <button className="survey-main" type="button" onClick={copy}><Copy size={17} />复制链接</button>}
      <button className={url ? 'report-button' : 'survey-main'} type="button" disabled={!image}
        onClick={() => savePoster(image)}><Download size={18} />保存图片</button>
      {url && navigator.share && <button className="report-button" type="button" onClick={share} title="系统分享链接" aria-label="系统分享链接"><Share2 size={18} /></button>}
    </div>
    <div role="status" className="share-status">{message}</div>
  </>;
}

function ShareDialog({ cards, field, site, onClose }) {
  const dialog = useRef(null);
  const [selected, select] = useState(field?.id || cards.defaultId);
  const options = field && !cards.options.some(row => row.id === field.id)
    ? [{ id: field.id, title: field.title, card: cards.fields.get(field.id) }, ...cards.options.filter(row => row.id !== 'none')]
    : cards.options;
  const current = options.find(row => row.id === selected);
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
        <div className="share-selection">
          <h2 id="share-title">分享报告{current.title && ' · ' + current.title}</h2>
          {options.length > 1 && <>
            <ChevronDown size={17} aria-hidden="true" />
            <select aria-label="分享范围" value={current.id} onChange={event => select(event.target.value)}>
              {options.map(row => <option key={row.id} value={row.id}>{row.title} · {headlineParts(row.card.headline).name}</option>)}
            </select>
          </>}
        </div>
        <button type="button" aria-label="关闭" onClick={onClose}><X size={21} /></button>
      </header>
      <SharePreview key={current.id} option={current} site={site} />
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

export default function ReportActions({ card, cards, field, survey, onStart, onLocal, continuation }) {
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
      savePoster(await poster(card, site));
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
        title={field ? '分享' + field.title + '的立场' : '分享报告或保存图片'} onClick={() => setSharing(true)}>
        <Share2 size={17} /><span>分享<span>报告</span></span>
      </button>}
      {survey && <button type="button" className="save-report" onClick={save} aria-label={saved ? '已保存' : '保存报告'}
        title={saved ? '查看本地数据' : '将完整答卷保存在本机'}>
        {saved ? <><Check size={17} />已保存</> : <><Bookmark size={17} /><span>保存<span>报告</span></span></>}
      </button>}
    </div>
    <div role="status" className="report-notice">{!sharing && imageError ? imageError : notice}</div>
    {sharing && <ShareDialog cards={cards} field={field} site={site} onClose={() => setSharing(false)} />}
  </div>;
}
