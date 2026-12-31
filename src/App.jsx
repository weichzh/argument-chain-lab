import React, { useCallback, useEffect, useState } from 'react';
import Landing, { SkillPage, SurveyHeader } from './components/Landing.jsx';
import MethodPage from './components/MethodPage.jsx';
import LocalDataPanel from './components/LocalDataPanel.jsx';
import Survey from './components/Survey.jsx';
import { SavedReport } from './components/ReportRoute.jsx';
import { useSurveySession } from './hooks/useSurveySession.js';
import { schedule } from './lib/adaptive/engine.js';

export default function App({ destination }) {
  const { state, navigate, update, clear, error } = useSurveySession(destination);
  const [localOpen, setLocalOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const { view, adaptive } = state;
  const started = Boolean(adaptive && (Object.keys(adaptive.answers).length || Object.keys(adaptive.drafts).length));
  const completed = started && view !== 'adaptive' && schedule(adaptive.answers).done;
  const home = () => navigate('landing');
  const local = () => setLocalOpen(true);
  const close = useCallback(() => setLocalOpen(false), []);
  const onTest = () => navigate('adaptive');
  const entry = { onTest, started, completed };

  useEffect(() => {
    if (view === 'landing' || view === 'skill') globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);

  if (saved) return <SavedReport saved={saved} onBack={() => setSaved(null)} />;

  return <div className="app-root survey-app">
    {(view === 'skill' || view === 'method') && <SurveyHeader home={home} local={local}>
      {started && <button type="button" onClick={onTest}>回到测试</button>}
    </SurveyHeader>}
    {error && <p className="persistence-warning" role="alert">{error}</p>}
    {view === 'landing' && <Landing {...entry} onSkill={() => navigate('skill')} onMethod={() => navigate('method')} />}
    {view === 'skill' && <SkillPage {...entry} />}
    {view === 'method' && <MethodPage {...entry} />}
    {view === 'adaptive' && <Survey session={adaptive} update={update} home={home} local={local} />}
    {localOpen && <LocalDataPanel state={state} hasProgress={started} onReport={setSaved} onClear={clear} onClose={close} />}
  </div>;
}
