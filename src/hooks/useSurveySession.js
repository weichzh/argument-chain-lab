import { useCallback, useEffect, useState } from 'react';
import { emptySession } from '../lib/adaptive/session.js';
import { newSurvey, reduceSurvey } from '../lib/surveyState.js';
import { clearProgress, emptyProgress, loadProgress, STORAGE_KEY } from '../lib/surveyStorage.js';

const methodLink = () => /^#method(?:-|$)/.test(location.hash);

function page(state, view) {
  if (view === 'adaptive' && !state.adaptive) return { ...state, view, adaptive: emptySession() };
  if (view === 'survey' && !state.survey) return { ...state, view, survey: newSurvey() };
  return state.view === view ? state : { ...state, view };
}

function initialProgress(destination) {
  let progress;
  try {
    progress = loadProgress(localStorage);
  } catch {
    progress = emptyProgress();
  }
  if (destination === 'survey') return page(progress, 'survey');
  if (destination === 'home') return page(progress, 'landing');
  return methodLink() ? page(progress, 'method') : progress;
}

function syncMethodLink(view) {
  const reading = view === 'method';
  if (reading === methodLink()) return;
  const url = new URL(location.href);
  url.hash = reading ? 'method' : '';
  history.replaceState(history.state, '', url);
}

export function useSurveySession(destination) {
  const [state, setState] = useState(() => initialProgress(destination));
  const [error, setError] = useState('');
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setError('');
    } catch {
      setError('浏览器无法保存进度。离开前可在本地数据中下载答卷。');
    }
  }, [state]);
  useEffect(() => {
    const followLink = () => {
      if (methodLink()) setState(previous => page(previous, 'method'));
    };
    globalThis.addEventListener('hashchange', followLink);
    return () => globalThis.removeEventListener('hashchange', followLink);
  }, []);
  const navigate = view => {
    syncMethodLink(view);
    setState(previous => page(previous, view));
  };
  const send = useCallback(event => {
    setState(previous => {
      if (previous.view !== 'survey') return previous;
      const survey = reduceSurvey(previous.survey, event);
      return survey === previous.survey ? previous : { ...previous, survey };
    });
  }, []);
  const clear = () => {
    try {
      clearProgress(localStorage, sessionStorage);
      syncMethodLink('landing');
      setState(emptyProgress());
      return true;
    } catch {
      return false;
    }
  };
  const updateAdaptive = adaptive => setState(previous => ({ ...previous, adaptive }));
  return { state, navigate, send, clear, error, updateAdaptive };
}
