import React, { useLayoutEffect, useRef } from 'react';
import { BookOpen, ChevronDown, Download, Ellipsis, FileText, ListChecks, MessagesSquare, RefreshCcw, X } from 'lucide-react';
import { download } from '../lib/reportDownload.js';
import { surveyText } from '../lib/surveyReport.js';

export function DomainFilter({ fields, selected, choose }) {
  const available = fields.filter(field => field.covered);
  if (available.length < 2) return null;
  return <label className="report-filter">
    <select aria-label="筛选领域" value={selected} onChange={event => choose(event.target.value)}>
      <option value="">全部领域</option>
      {available.map(field => <option value={field.id} key={field.id}>{field.title}</option>)}
    </select>
    <ChevronDown size={14} aria-hidden="true" />
  </label>;
}

export function ReportSheet({ name, title, active, onDismiss, filter, scope, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!active) return;
    ref.current.showModal();
    ref.current.querySelector('h2').focus({ preventScroll: true });
    ref.current.querySelector('.report-sheet-body').scrollTop = 0;
  }, [active]);
  return <dialog ref={ref} className={'report-sheet ' + name} id={name} aria-labelledby={name + '-title'}
    onClose={onDismiss} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="report-sheet-content">
      <header>
        <h2 id={name + '-title'} tabIndex={-1}>{title}</h2>
        {filter}
        <button type="button" aria-label={'关闭' + title} onClick={() => ref.current.close()}><X size={21} /></button>
      </header>
      <div className="report-sheet-body" key={scope}>{children}</div>
    </div>
  </dialog>;
}

export function ReportFooter({ survey, count, open, checkTitle, restart, onSkill, onMethod }) {
  const save = <button type="button" onClick={() => download('political-choices.txt', surveyText(survey))}>
    <Download size={16} />下载报告
  </button>;
  return <footer className="report-footer">
    <span>已答 {count} 题</span>
    <button type="button" aria-haspopup="dialog" aria-controls="report-evidence" onClick={() => open({ name: 'report-evidence' })}>
      <BookOpen size={16} aria-hidden="true" />依据与原答
    </button>
    {checkTitle && <button type="button" aria-haspopup="dialog" aria-controls="survey-checks" onClick={() => open({ name: 'survey-checks' })}>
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
