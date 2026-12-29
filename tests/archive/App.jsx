import React, { useEffect, useState } from 'react';
import AIConfigPanel from '../../src/components/AIConfigPanel.jsx';
import CandidateReview from '../../src/components/CandidateReview.jsx';
import Header from '../../src/components/Header.jsx';
import { SkillPage, SurveyHeader } from '../../src/components/Landing.jsx';
import { SavedReport } from '../../src/components/ReportRoute.jsx';
import LocalDataPanel from '../../src/components/LocalDataPanel.jsx';
import PolicyOverview from '../../src/components/PolicyOverview.jsx';
import Questionnaire from '../../src/components/Questionnaire.jsx';
import ResultSummary from '../../src/components/ResultSummary.jsx';
import StanceTest, { StanceNavigation } from '../../src/components/StanceTest.jsx';
import StanceReport from '../../src/components/StanceReport.jsx';
import { loadFormalBank } from '../../src/data/bank.js';
import { VIEWS, loadInterviewState, useSession } from '../../src/hooks/useSession.js';
import { proposeWithPiAgent } from '../../src/lib/aiAgent.js';
import { configureModelV4, getClaimV4, getModelV4, getPolicyV4 } from '../../src/lib/modelV4.js';
import { validateArgumentCandidate } from '../../src/lib/sessionOverlay.js';
import { getReasonDirection, getReasonTargetId } from '../../src/lib/decisionEngine.js';

import ArchiveMenu from './ArchiveMenu.jsx';

function LoadingScreen({ error, onRetry, onBack }) {
  return (
    <main className="boot-screen">
      <div className="brand-wordmark">逐题论证</div>
      {error ? (
        <div className="boot-message" role="alert">
          <h1>逐题论证题库没有加载成功</h1>
          <p>{error}</p>
          <button className="button primary" type="button" onClick={onRetry}>重新读取题库</button>
        </div>
      ) : (
        <div className="boot-message" aria-live="polite"><span className="loading-line" /><p>正在读取题库…</p></div>
      )}
      {onBack && <button type="button" className="button quiet" onClick={onBack}>返回上一页</button>}
    </main>
  );
}

function ReadyApp({ bankManifest, entry, requestBank }) {
  const [state, send, sessionControls] = useSession(bankManifest && getModelV4(), entry);
  const dispatch = action => {
    if (!bankManifest && ['START', 'OPEN_OVERVIEW', 'OPEN_POLICY'].includes(action.type)) {
      requestBank({ interview: state, action });
      return;
    }
    send(action);
  };
  const [configOpen, setConfigOpen] = useState(false);
  const [localDataOpen, setLocalDataOpen] = useState(false);
  const [saved, setSaved] = useState(null);
  const [aiConfig, setAiConfig] = useState(null);
  const [aiStatus, setAiStatus] = useState({ loading: false, error: null });
  const [pendingAiRequest, setPendingAiRequest] = useState(null);
  const [candidateReview, setCandidateReview] = useState(null);

  const runAiRequest = async (request, config = aiConfig) => {
    if (!config) {
      setPendingAiRequest(request);
      setConfigOpen(true);
      return;
    }
    const claim = getClaimV4(request.claimId);
    const policy = getPolicyV4(state.currentPolicyId);
    if (!claim || !policy) return;
    const requestContext = {
      updatedAt: state.updatedAt,
      policyId: state.currentPolicyId,
      claimId: request.claimId,
    };
    const expectedDirection = getReasonDirection(getModelV4(), state);
    setAiStatus({ loading: true, error: null });
    try {
      const candidate = await proposeWithPiAgent({
        config,
        userText: request.text,
        scope: 'current_target',
        expectedDirection,
        context: {
          modelVersion: state.modelVersion,
          policy: { title: policy.title, scenario: policy.scenario.summary },
          currentTarget: { text: claim.text, kind: claim.kind },
          currentDirection: expectedDirection,
          currentPath: state.currentPath,
        },
      });
      setCandidateReview({ candidate, request, requestContext, scope: 'current_target', expectedDirection });
    } catch (error) {
      setAiStatus({ loading: false, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    setAiStatus({ loading: false, error: null });
  };

  const applyAiConfig = (config) => {
    setAiConfig(config);
    setConfigOpen(false);
    if (pendingAiRequest) {
      const request = pendingAiRequest;
      setPendingAiRequest(null);
      globalThis.setTimeout(() => runAiRequest(request, config), 0);
    }
  };

  const confirmCandidate = (candidate) => {
    if (!candidateReview
      || candidateReview.requestContext.updatedAt !== state.updatedAt
      || candidateReview.requestContext.policyId !== state.currentPolicyId
      || candidateReview.requestContext.claimId !== getReasonTargetId(state)) {
      setCandidateReview(null);
      setAiStatus({ loading: false, error: '当前问题已经改变，请在新步骤重新整理理由。' });
      return;
    }
    const validation = validateArgumentCandidate(candidate, 'current_target', candidateReview.expectedDirection);
    if (!validation.ok || candidate.target.text !== getClaimV4(getReasonTargetId(state))?.text) {
      setAiStatus({ loading: false, error: validation.error || '候选不能改写当前正在说明的判断。' });
      return;
    }
    candidateReview.request.onConfirm({ candidate: validation.value });
    setCandidateReview(null);
  };

  const home = () => dispatch({ type: 'EXIT_TO_LANDING' });
  const local = () => setLocalDataOpen(true);
  const onSkill = () => dispatch({ type: 'OPEN_SKILL' });
  const menu = [VIEWS.LANDING, VIEWS.SKILL].includes(state.view);

  useEffect(() => {
    if (state.view !== VIEWS.SURVEY) globalThis.scrollTo({ top: 0, behavior: 'instant' });
  }, [state.view]);

  if (saved) return <SavedReport saved={saved} onBack={() => {
    setSaved(null);
    setLocalDataOpen(true);
  }} />;

  return (
    <div className={menu ? 'app-root survey-app' : 'app-root'}>
      {!menu && <Header state={state} aiConfigured={Boolean(aiConfig)} onConfig={() => setConfigOpen(true)} onLocalData={local}>
        {state.view === VIEWS.STANCE && <StanceNavigation test={state.stanceTest} dispatch={dispatch} />}
      </Header>}
      {state.view === VIEWS.SKILL && <SurveyHeader home={home} local={local} />}
      {sessionControls.persistenceError ? <p className="persistence-warning" role="alert">{sessionControls.persistenceError}</p> : null}
      {aiStatus.error ? <div className="global-alert" role="alert"><span>{aiStatus.error}</span><button type="button" onClick={() => setAiStatus((value) => ({ ...value, error: null }))}>关闭</button></div> : null}
      {state.migrationNotice ? (
        <div className="migration-notice" role="status"><span>{state.migrationNotice}</span><div><button type="button" onClick={() => setLocalDataOpen(true)}>查看旧版记录</button><button type="button" onClick={() => dispatch({ type: 'DISMISS_MIGRATION' })}>知道了</button></div></div>
      ) : null}
      {state.view === VIEWS.LANDING && <ArchiveMenu test={state.stanceTest} dispatch={dispatch} controls={sessionControls} onSkill={onSkill} />}
      {state.view === VIEWS.SKILL && <SkillPage onTest={home} started={false} />}
      {state.view === VIEWS.STANCE ? <StanceTest test={state.stanceTest} dispatch={dispatch} /> : null}
      {state.view === VIEWS.STANCE_REPORT ? <StanceReport test={state.stanceTest} dispatch={dispatch} /> : null}
      {state.view === VIEWS.QUESTIONNAIRE ? <Questionnaire state={state} dispatch={dispatch} sessionControls={sessionControls} onAskAi={runAiRequest} aiLoading={aiStatus.loading} /> : null}
      {state.view === VIEWS.OVERVIEW ? <PolicyOverview state={state} dispatch={dispatch} sessionControls={sessionControls} /> : null}
      {state.view === VIEWS.RESULTS ? <ResultSummary state={state} dispatch={dispatch} sessionControls={sessionControls} bankManifest={bankManifest} /> : null}
      <AIConfigPanel open={configOpen} value={aiConfig} onApply={applyAiConfig} onClear={() => setAiConfig(null)} onClose={() => { setPendingAiRequest(null); setConfigOpen(false); }} />
      {localDataOpen && <LocalDataPanel state={state} onReport={report => {
        setLocalDataOpen(false);
        setSaved(report);
      }} hasProgress={Boolean(state.startedAt || state.stanceTest?.answers.length)} onClear={() => { setAiConfig(null); sessionControls.clearLocalData(); return true; }} onClose={() => setLocalDataOpen(false)} />}
      <CandidateReview review={candidateReview} onConfirm={confirmCandidate} onClose={() => setCandidateReview(null)} />
    </div>
  );
}

export default function ArchiveApp() {
  const [entry, setEntry] = useState(() => ({ interview: loadInterviewState(), action: null }));
  const [bankState, setBankState] = useState({ loading: true, error: null, manifest: null });
  const needsBank = !entry.interview || Boolean(entry.action);

  useEffect(() => {
    if (!needsBank) return;
    let active = true;
    setBankState({ loading: true, error: null, manifest: null });
    loadFormalBank()
      .then(({ manifest, model }) => {
        if (!active) return;
        configureModelV4(model);
        setBankState({ loading: false, error: null, manifest });
      })
      .catch((error) => {
        if (!active) return;
        setBankState({ loading: false, error: error instanceof Error ? error.message : String(error), manifest: null });
      });
    return () => { active = false; };
  }, [entry, needsBank]);

  if (needsBank && (bankState.loading || bankState.error)) {
    const onBack = entry.interview && (() => setEntry({ interview: entry.interview, action: null }));
    return <LoadingScreen error={bankState.error} onRetry={() => setEntry({ ...entry })} onBack={onBack} />;
  }
  return <ReadyApp bankManifest={bankState.manifest} entry={entry} requestBank={setEntry} />;
}
