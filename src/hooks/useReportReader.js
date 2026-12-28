import { useEffect, useLayoutEffect, useRef, useState } from 'react';

function visit(page, button, scroll) {
  return { page, source: button.id, scroll };
}

export function useReportReader(survey) {
  const [reading, setReading] = useState({ survey, path: [] });
  const restore = useRef(null);
  const path = reading.survey === survey ? reading.path : [];
  const page = path.at(-1)?.page;
  const setPath = path => setReading({ survey, path });
  const enter = (next, button) => setPath([...path, visit(next, button, window.scrollY)]);
  const start = (next, button) => setPath([visit(next, button, page ? 0 : window.scrollY)]);
  const replace = next => setPath([...path.slice(0, -1), { ...path.at(-1), page: next }]);
  const back = () => {
    restore.current = path.at(-1);
    setPath(path.slice(0, -1));
  };
  const field = (domain, button) => {
    if (page?.kind === 'field' && page.domain === domain) {
      restore.current = { source: button.id, scroll: 0 };
      setPath([]);
      return;
    }
    start({ kind: 'field', domain }, button);
  };

  useLayoutEffect(() => {
    const last = restore.current;
    restore.current = null;
    if (!last && !page && reading.survey === survey) return;
    const target = last ? document.getElementById(last.source) :
      page ? document.getElementById('reading-title') : document.querySelector('.survey-report h1');
    if (last || !document.activeElement?.closest('.reading-neighbors')) target?.focus({ preventScroll: true });
    window.scrollTo({ top: last?.scroll || 0, behavior: 'instant' });
    if (!last && page?.answers) {
      const row = document.getElementById('answer-' + page.answers[0]);
      if (row && row.getBoundingClientRect().bottom > window.innerHeight - 32) {
        row.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
  }, [page, survey]);

  useEffect(() => {
    if (!page) return;
    if (window.CloseWatcher) {
      const watcher = new window.CloseWatcher();
      watcher.onclose = back;
      return () => watcher.destroy();
    }
    const escape = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.target.closest('dialog, [popover]')) return;
      event.preventDefault();
      back();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [page]);

  return { page, parent: path.at(-2)?.page, enter, start, replace, field, back };
}
