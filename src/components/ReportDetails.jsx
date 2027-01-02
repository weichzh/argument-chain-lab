import React, { useLayoutEffect, useRef } from 'react';
import { ChevronLeft, Search, Download, ListChecks, X } from 'lucide-react';
import { download } from '../lib/reportDownload.js';
import { surveyText } from '../lib/surveyReport.js';

export function ReportSheet({ title, onDismiss, onBack, children, targetId, wide }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const target = targetId && document.getElementById(targetId);
    dialog.querySelector('.report-sheet-body').scrollTop = 0;
    (target || dialog.querySelector('h2')).focus({ preventScroll: true });
    if (target) target.scrollIntoView({ block: 'nearest' });
  }, [targetId, title]);
  return <dialog ref={ref} className={wide ? 'report-sheet result-sheet' : 'report-sheet survey-checks'} id="survey-checks" aria-labelledby="survey-checks-title"
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      if (onBack) return onBack();
      event.currentTarget.close();
    }}
    onClose={event => { if (!event.currentTarget.open) onDismiss(); }} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="report-sheet-content">
      <header>
        {onBack && <button type="button" aria-label="返回" onClick={onBack}><ChevronLeft size={22} /></button>}
        <h2 id="survey-checks-title" tabIndex={-1}>{title}</h2>
        <button type="button" aria-label={'关闭' + title} onClick={() => ref.current.close()}><X size={21} /></button>
      </header>
      <div className="report-sheet-body">{children}</div>
    </div>
  </dialog>;
}

export function ReportFooter({ survey, count, reader, check }) {
  const save = <button type="button" onClick={() => download('political-choices.txt', surveyText(survey))}>
    <Download size={16} />下载报告
  </button>;
  return <footer className="report-footer">
    <span>已答 {count} 题</span>
    <button type="button" id="report-directory" onClick={event => reader.start({ kind: 'index' }, event.currentTarget)}>
      <Search size={16} aria-hidden="true" />依据与原答
    </button>
    {check && <button type="button" aria-haspopup="dialog" onClick={check}>
      <ListChecks size={17} aria-hidden="true" />核对记录
    </button>}
    {save}
  </footer>;
}
