import React, { useCallback, useEffect, useState } from 'react';
import Landing, { SkillPage, SurveyHeader } from './components/Landing.jsx';
import MethodPage from './components/MethodPage.jsx';
import LocalDataPanel from './components/LocalDataPanel.jsx';
import AdaptiveSurvey from './components/AdaptiveSurvey.jsx';
import Survey from './components/Survey.jsx';
import { SavedReport } from './components/ReportRoute.jsx';
import { useSurveySession } from './hooks/useSurveySession.js';

export default function App({ destination }) {
  const { state, navigate, send, clear, error, updateAdaptive } = useSurveySession(destination);
  const [localOpen, setLocalOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const { view, survey, adaptive } = state;
  const hasProgress = Boolean(
    (survey && Object.keys(survey.answers).length) ||
    (adaptive && (Object.keys(adaptive.answers).length || Object.keys(adaptive.drafts).length))
  );
  const home = () => navigate('landing');
  const local = () => setLocalOpen(true);
  const close = useCallback(() => setLocalOpen(false), []);
  const onTest = () => navigate('survey');
  const onSkill = () => navigate('skill');
  const onMethod = () => navigate('method');
  const information = view === 'skill' || view === 'method';

  useEffect(() => {
    if (view === 'landing' || view === 'skill') globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);

  if (saved) return <SavedReport saved={saved} onBack={() => setSaved(null)} />;

  return <div className="app-root survey-app">
    {information && <SurveyHeader home={home} local={local}>
      {survey && <button type="button" onClick={onTest}>回到测试</button>}
    </SurveyHeader>}
    {error && <p className="persistence-warning" role="alert">{error}</p>}
    {view === 'landing' && <Landing survey={survey} adaptive={adaptive} onAdaptive={() => navigate('adaptive')} onTest={onTest} onSkill={onSkill} onMethod={onMethod} />}
    {view === 'skill' && <SkillPage onTest={onTest} started={Boolean(survey)} />}
    {view === 'method' && <MethodPage onTest={onTest} started={Boolean(survey)} />}
    {view === 'adaptive' && <AdaptiveSurvey session={adaptive} update={updateAdaptive} home={home} local={local} />}
    {view === 'survey' && <Survey survey={survey} send={send} home={home} local={local} onSkill={onSkill} onMethod={onMethod} />}
    {localOpen && <LocalDataPanel state={state} hasProgress={hasProgress} onReport={setSaved} onClear={clear} onClose={close} />}
  </div>;
}
