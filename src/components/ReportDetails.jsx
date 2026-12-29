import React, { useLayoutEffect, useRef } from 'react';
import { Search, Download, Ellipsis, FileText, ListChecks, MessagesSquare, RefreshCcw, X } from 'lucide-react';
import { download } from '../lib/reportDownload.js';
import { surveyText } from '../lib/surveyReport.js';

export function ReportSheet({ title, onDismiss, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.showModal();
    ref.current.querySelector('h2').focus({ preventScroll: true });
    ref.current.querySelector('.report-sheet-body').scrollTop = 0;
  }, []);
  return <dialog ref={ref} className="report-sheet survey-checks" id="survey-checks" aria-labelledby="survey-checks-title"
    onClose={onDismiss} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="report-sheet-content">
      <header>
        <h2 id="survey-checks-title" tabIndex={-1}>{title}</h2>
        <button type="button" aria-label={'关闭' + title} onClick={() => ref.current.close()}><X size={21} /></button>
      </header>
      <div className="report-sheet-body">{children}</div>
    </div>
  </dialog>;
}

export function ReportFooter({ survey, count, reader, check, checkTitle, restart, onSkill, onMethod }) {
  const save = <button type="button" onClick={() => download('political-choices.txt', surveyText(survey))}>
    <Download size={16} />下载报告
  </button>;
  return <footer className="report-footer">
    <span>已答 {count} 题</span>
    <button type="button" id="report-directory" onClick={event => reader.start({ kind: 'index' }, event.currentTarget)}>
      <Search size={16} aria-hidden="true" />依据与原答
    </button>
    {checkTitle && <button type="button" aria-haspopup="dialog" onClick={check}>
      <ListChecks size={17} aria-hidden="true" />{checkTitle}
    </button>}
    {restart ? <>
      <button type="button" className="report-options" popoverTarget="report-more" aria-label="更多操作" title="更多操作">
        <Ellipsis size={20} />
      </button>
      <div id="report-more" className="report-more" popover="auto"
        onClick={event => { if (event.target.closest('button')) event.currentTarget.hidePopover(); }}>
        {save}
        <button type="button" onClick={onMethod}><FileText size={16} />完整方法论</button>
        <button type="button" onClick={onSkill}><MessagesSquare size={16} />访谈 Skill</button>
        <button type="button" onClick={restart}><RefreshCcw size={16} />重新测试</button>
      </div>
    </> : save}
  </footer>;
}
