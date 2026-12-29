import React, { useRef } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';

export default function ReportSearch({ query, update, results, reader }) {
  const input = useRef(null);
  const clear = () => {
    update('');
    input.current.focus();
  };
  const escape = event => {
    if (event.key !== 'Escape' || event.isComposing || !query) return;
    event.preventDefault();
    clear();
  };
  return <section className="report-search" role="search" aria-label="当前报告">
    <div className="search-box">
      <Search size={17} aria-hidden="true" />
      <input ref={input} type="search" aria-label="检索当前报告" placeholder="搜索议题、题目或原话"
        value={query} onChange={event => update(event.target.value)} autoComplete="off" onKeyDown={escape} />
      {query && <button type="button" aria-label="清除搜索" onClick={clear}><X size={17} /></button>}
    </div>
    {query.trim() && <div className="search-results">
      <p role="status">{results.length ? '找到 ' + results.length + ' 项' : '当前报告中没有找到相关内容'}</p>
      {results.map(({ id, title, before, match, after, page }) =>
        <button type="button" key={id} id={'search-' + id} onClick={event => reader.enter(page, event.currentTarget)}>
          <strong>{title}</strong><span>{before}<mark>{match}</mark>{after}</span><ArrowRight size={16} aria-hidden="true" />
        </button>)}
    </div>}
  </section>;
}
