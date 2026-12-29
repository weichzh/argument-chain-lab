import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { clearReports } from '../lib/reportStorage.js';
import { newSurvey, reduceSurvey, restoreSurvey } from '../lib/surveyState.js';
import {
  PHASES,
  answer,
  back,
  backToAnswer,
  createSession,
  openPolicy,
  recordUncertainty,
  skipPolicy,
  startSession,
} from '../lib/decisionEngine.js';
import { migrateLegacySessionV09 } from '../lib/sessionMigration.js';
import { answerStance, extendStance, newStanceTest, readStanceTest, restoreStanceTest } from '../lib/stanceTest.js';

export const STORAGE_KEY = 'argument-chain-lab:progress:v10';
const LEGACY_STORAGE_KEYS = Array.from(
  { length: 9 },
  (_, index) => `argument-chain-lab:progress:v${9 - index}`,
);
const DRAFT_PREFIX = 'argument-chain-lab:draft:v10:';
const STORAGE_VERSION = 10;

export const VIEWS = Object.freeze({
  LANDING: 'landing',
  SURVEY: 'survey',
  SKILL: 'skill',
  METHOD: 'method',
  QUESTIONNAIRE: 'questionnaire',
  OVERVIEW: 'overview',
  RESULTS: 'results',
  STANCE: 'stance',
  STANCE_REPORT: 'stance_report',
});

const interviewState = () => ({
  storageVersion: STORAGE_VERSION,
  startedAt: null,
  view: VIEWS.LANDING,
  migrationNotice: null,
  legacyArchive: null,
  surveyArchive: null,
  entertainmentEnabled: false,
  stanceTest: null,
  survey: null,
});

const freshState = (model, retained = {}) => ({
  ...(model ? startSession(model, createSession(model)) : { interviewOnly: true, policyResults: {}, history: [], answerLog: [] }),
  ...interviewState(),
  ...retained,
});

function hasArchivedAnswers(survey) {
  return survey?.version === '2.0.0' && survey.format === 'proposition'
    && survey.answers && typeof survey.answers === 'object' && Object.keys(survey.answers).length > 0;
}

function restoreInterviews(value) {
  const survey = restoreSurvey(value.survey);
  const previous = hasArchivedAnswers(value.survey);
  const surveyArchive = [value.survey, value.surveyArchive].find(hasArchivedAnswers) || null;
  const migrationNotice = previous ? '题目和追问已更新，需要重新作答。原记录已保存在「本地数据」中。'
    : typeof value.migrationNotice === 'string' ? value.migrationNotice : null;
  const stanceTest = restoreStanceTest(value.stanceTest);
  let view = Object.values(VIEWS).includes(value.view) ? value.view : VIEWS.LANDING;
  if (!survey && view === VIEWS.SURVEY) view = VIEWS.LANDING;
  if (!stanceTest && [VIEWS.STANCE, VIEWS.STANCE_REPORT].includes(view)) view = VIEWS.LANDING;
  if (view === VIEWS.STANCE && !readStanceTest(stanceTest).current) view = VIEWS.STANCE_REPORT;
  return { survey, surveyArchive, migrationNotice, stanceTest, view };
}

export function loadInterviewState() {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return LEGACY_STORAGE_KEYS.some(key => globalThis.localStorage.getItem(key)) ? null : freshState(null);
    const current = JSON.parse(raw);
    if (current?.storageVersion !== STORAGE_VERSION || current.interviewOnly !== true || current.modelVersion) return null;
    const restored = restoreInterviews(current);
    if ([VIEWS.QUESTIONNAIRE, VIEWS.OVERVIEW, VIEWS.RESULTS].includes(restored.view)) return null;
    return freshState(null, restored);
  } catch {
    return null;
  }
}

// Older v4 sessions stopped at the first accepted/uncertain revision. Only
// those sequentially implied answers are recoverable; never infer preferences.
const recoverRevisionAnswers = (model, value, policyId = value?.currentPolicyId) => {
  if (value?.revisionAnswers && typeof value.revisionAnswers === 'object') return value.revisionAnswers;
  if (value?.rootAnswer !== 'no') return {};
  const policy = model.policies.find(item => item.id === policyId);
  if (!policy) return {};
  const answers = {};
  if (value.diagnosisClaimId === policy.fallbackOpposeClaimId) {
    policy.diagnostics.forEach(item => { answers[item.candidateFrameId] = 'reject'; });
    return answers;
  }
  const terminalFrame = value.acceptedRevisionFrameId || value.unresolvedRevisionFrameId;
  const terminalIndex = policy.diagnostics.findIndex(item => item.candidateFrameId === terminalFrame);
  const index = terminalIndex >= 0 ? terminalIndex
    : value.phase === PHASES.REVISION_TEST && Number.isInteger(value.diagnosticIndex) ? value.diagnosticIndex : 0;
  policy.diagnostics.slice(0, index).forEach(item => { answers[item.candidateFrameId] = 'reject'; });
  if (terminalIndex >= 0) answers[terminalFrame] = value.acceptedRevisionFrameId ? 'accept' : 'uncertain';
  return answers;
};

export const normalizeCurrentState = (value, model) => {
  const compatibleModel = value?.modelVersion === model.meta.version
    || (model.meta.compatibleSessionVersions || ['1.0.0', '1.1.0', '1.2.0']).includes(value?.modelVersion);
  if (value?.storageVersion !== STORAGE_VERSION || !compatibleModel) return null;
  const allPolicyIds = [...model.policies]
    .sort((left, right) => left.order - right.order)
    .map((policy) => policy.id);
  const defaultPolicyIds = model.product.defaultPolicyIds?.length
    ? model.product.defaultPolicyIds
    : allPolicyIds;
  const savedPolicyIds = Array.isArray(value.policyIds) ? value.policyIds : [];
  const extraPolicyIds = [...savedPolicyIds, ...Object.keys(value.policyResults || {}), value.currentPolicyId]
    .filter((policyId, index, items) => (
      allPolicyIds.includes(policyId)
      && !defaultPolicyIds.includes(policyId)
      && items.indexOf(policyId) === index
    ));
  const policyIds = [...defaultPolicyIds, ...extraPolicyIds];
  const currentPolicyId = policyIds.includes(value.currentPolicyId) ? value.currentPolicyId : policyIds[0];
  const policyPosition = Math.max(0, policyIds.indexOf(currentPolicyId));
  const savedPolicyResults = value.policyResults && typeof value.policyResults === 'object'
    ? value.policyResults : {};
  const policyResults = Object.fromEntries(Object.entries(savedPolicyResults).map(([policyId, result]) => [
    policyId,
    {
      ...result,
      sourceModelVersion: result?.sourceModelVersion || value.modelVersion,
      revisionAnswers: recoverRevisionAnswers(model, result, policyId),
      ...(['yes', 'no'].includes(result?.rootAnswer) && result.counterClaimId && result.counterImpact == null
        ? { counterImpact: 'uncertain' } : {}),
    },
  ]));
  return {
    ...freshState(model),
    ...value,
    modelVersion: model.meta.version,
    progressSourceModelVersion: value.progressSourceModelVersion || value.modelVersion,
    revisionAnswers: recoverRevisionAnswers(model, value),
    policyDrafts: value.policyDrafts && typeof value.policyDrafts === 'object' ? value.policyDrafts : {},
    policyIds,
    policyPosition,
    currentPolicyId,
    policyResults,
    history: Array.isArray(value.history)
      ? value.history.map((snapshot) => ({
        ...snapshot,
        progressSourceModelVersion: snapshot.progressSourceModelVersion || snapshot.modelVersion || value.modelVersion,
        revisionAnswers: recoverRevisionAnswers(model, snapshot),
        modelVersion: model.meta.version,
        policyResults: Object.fromEntries(Object.entries(snapshot.policyResults || {}).map(([id, result]) => [
          id, { ...result, sourceModelVersion: result?.sourceModelVersion || snapshot.modelVersion || value.modelVersion },
        ])),
      }))
      : [],
    answerLog: Array.isArray(value.answerLog) ? value.answerLog : [],
    notes: Array.isArray(value.notes) ? value.notes : [],
    entertainmentEnabled: value.entertainmentEnabled === true,
    ...restoreInterviews(value),
  };
};

const loadState = (model) => {
  try {
    const current = globalThis.localStorage.getItem(STORAGE_KEY);
    if (current) return normalizeCurrentState(JSON.parse(current), model) || freshState(model);
    const legacyRaw = LEGACY_STORAGE_KEYS
      .map((key) => globalThis.localStorage.getItem(key))
      .find(Boolean);
    if (!legacyRaw) return freshState(model);
    const migrated = migrateLegacySessionV09(JSON.parse(legacyRaw), model);
    return freshState(model, {
      legacyArchive: migrated.legacyArchive,
      migrationNotice: migrated.migrationNotice,
    });
  } catch {
    return freshState(model, {
      migrationNotice: '本地旧进度无法读取，当前已从新版问卷重新开始。原文件不会自动上传。',
    });
  }
};

const clearDrafts = (keepStance = false) => {
  try {
    for (let index = globalThis.sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = globalThis.sessionStorage.key(index);
      if (keepStance && (key === sessionDraftKey('stance') || key?.startsWith(sessionDraftKey('survey:')))) continue;
      if (key?.startsWith(DRAFT_PREFIX)) globalThis.sessionStorage.removeItem(key);
    }
  } catch {
    // Draft persistence is optional.
  }
};

export const sessionDraftKey = (claimId) => `${DRAFT_PREFIX}${claimId || 'unknown'}`;

const nextUnansweredPolicy = (model, state) => (
  state.policyIds
    .map((policyId) => model.policies.find((policy) => policy.id === policyId))
    .find((policy) => policy && !state.policyResults[policy.id])?.id || null
);

function openSurvey(state) {
  return { ...state, view: VIEWS.SURVEY, survey: state.survey || newSurvey() };
}

function initialState(model, entry) {
  if (entry.destination) {
    const state = entry.interview || loadState(model);
    return entry.destination === 'survey' ? openSurvey(state) : { ...state, view: VIEWS.LANDING };
  }
  if (!model) return entry.interview;
  if (!entry.interview) return loadState(model);
  const { survey, surveyArchive, migrationNotice, stanceTest } = entry.interview;
  const next = freshState(model, { survey, surveyArchive, migrationNotice, stanceTest });
  if (entry.action.type === 'OPEN_OVERVIEW') return { ...next, view: VIEWS.OVERVIEW };
  if (entry.action.type === 'OPEN_POLICY') {
    return { ...openPolicy(model, next, entry.action.policyId), view: VIEWS.QUESTIONNAIRE };
  }
  return { ...next, startedAt: next.updatedAt, view: VIEWS.QUESTIONNAIRE };
}

export function useSession(model, entry) {
  const [state, setState] = useState(() => initialState(model, entry));
  const [persistenceError, setPersistenceError] = useState(null);
  const reportPersistence = useEffectEvent(error => {
    if (error !== persistenceError) setPersistenceError(error);
  });

  useEffect(() => {
    let error = null;
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      LEGACY_STORAGE_KEYS.forEach((key) => globalThis.localStorage.removeItem(key));
    } catch {
      error = '这个浏览器暂时无法保存进度。当前页面仍可继续，刷新或关闭后可能丢失；请先导出已完成结果。';
    }
    reportPersistence(error);
  }, [state]);

  const dispatch = useCallback((action) => {
    setState((current) => {
      let next = current;
      switch (action.type) {
        case 'OPEN_METHOD':
          return { ...current, view: VIEWS.METHOD };
        case 'OPEN_SKILL':
          return { ...current, view: VIEWS.SKILL };
        case 'OPEN_SURVEY':
          return openSurvey(current);
        case 'SURVEY':
          if (current.view !== VIEWS.SURVEY) return current;
          return { ...current, survey: reduceSurvey(current.survey, action.event) };
        case 'OPEN_STANCE': {
          const stanceTest = current.stanceTest || newStanceTest();
          return { ...current, stanceTest, view: readStanceTest(stanceTest).current ? VIEWS.STANCE : VIEWS.STANCE_REPORT };
        }
        case 'ANSWER_STANCE': {
          if (current.view !== VIEWS.STANCE) return current;
          const stanceTest = answerStance(current.stanceTest, action.answer);
          return { ...current, stanceTest, view: readStanceTest(stanceTest).current ? VIEWS.STANCE : VIEWS.STANCE_REPORT };
        }
        case 'EXTEND_STANCE': {
          const stanceTest = extendStance(current.stanceTest, action.id);
          if (stanceTest === current.stanceTest) return current;
          return { ...current, stanceTest, view: VIEWS.STANCE };
        }
        case 'REVIEW_STANCE': {
          if (!current.stanceTest || !Number.isInteger(action.cursor) || !current.stanceTest.answers[action.cursor]) return current;
          return { ...current, stanceTest: { ...current.stanceTest, cursor: action.cursor }, view: VIEWS.STANCE };
        }
        case 'SHOW_STANCE_REPORT': {
          if (!current.stanceTest) return current;
          const stanceTest = { ...current.stanceTest, cursor: current.stanceTest.answers.length };
          return { ...current, stanceTest, view: VIEWS.STANCE_REPORT };
        }
        case 'RESTART_STANCE':
          return { ...current, stanceTest: newStanceTest(), view: VIEWS.STANCE };
        case 'START': {
          if (!current.startedAt) {
            next = startSession(model, {
              ...createSession(model),
              storageVersion: STORAGE_VERSION,
              legacyArchive: current.legacyArchive,
              migrationNotice: current.migrationNotice,
              stanceTest: current.stanceTest,
              survey: current.survey,
              surveyArchive: current.surveyArchive,
            });
          } else if (current.phase === PHASES.RESULTS) {
            const policyId = nextUnansweredPolicy(model, current);
            next = policyId ? openPolicy(model, current, policyId) : current;
          }
          return { ...next, view: next.phase === PHASES.RESULTS ? VIEWS.RESULTS : VIEWS.QUESTIONNAIRE };
        }
        case 'ANSWER':
          next = answer(model, current, action.optionId, action.extra);
          return { ...next, view: next.phase === PHASES.RESULTS ? VIEWS.RESULTS : VIEWS.QUESTIONNAIRE };
        case 'GO_BACK':
          return { ...back(current), view: VIEWS.QUESTIONNAIRE };
        case 'BACK_TO_ANSWER':
          return { ...backToAnswer(current, action.answerId), view: VIEWS.QUESTIONNAIRE };
        case 'SKIP_POLICY':
          next = skipPolicy(model, current);
          return { ...next, view: next.phase === PHASES.RESULTS ? VIEWS.RESULTS : VIEWS.QUESTIONNAIRE };
        case 'OPEN_POLICY':
          return { ...openPolicy(model, current, action.policyId), view: VIEWS.QUESTIONNAIRE };
        case 'RESTART_POLICY':
          return { ...openPolicy(model, current, action.policyId, { restart: true }), view: VIEWS.QUESTIONNAIRE };
        case 'RECORD_UNCERTAINTY':
          return recordUncertainty(model, current, action.extra);
        case 'OPEN_OVERVIEW':
          return { ...current, view: VIEWS.OVERVIEW };
        case 'SHOW_RESULTS':
          return { ...current, view: VIEWS.RESULTS };
        case 'ENABLE_ENTERTAINMENT':
          return { ...current, entertainmentEnabled: true };
        case 'EXIT_TO_LANDING':
          return { ...current, view: VIEWS.LANDING };
        case 'DISMISS_MIGRATION':
          return { ...current, migrationNotice: null };
        case 'RESET':
          clearDrafts();
          return freshState(model);
        default:
          return current;
      }
    });
  }, [model]);

  const clearLocalData = useCallback(() => {
    try {
      clearReports(globalThis.localStorage);
      globalThis.localStorage.removeItem(STORAGE_KEY);
      LEGACY_STORAGE_KEYS.forEach((key) => globalThis.localStorage.removeItem(key));
    } catch {
      // Continue with the in-memory reset.
    }
    dispatch({ type: 'RESET' });
  }, [dispatch]);

  const resetPolicies = useCallback(() => {
    clearDrafts(true);
    setState(current => freshState(model, {
      survey: current.survey, surveyArchive: current.surveyArchive, stanceTest: current.stanceTest,
      legacyArchive: current.legacyArchive, migrationNotice: current.migrationNotice,
    }));
  }, [model]);

  const controls = useMemo(() => {
    const results = Object.values(state.policyResults);
    const currentAnswers = (state.answerLog || []).filter((entry) => entry.policyId === state.currentPolicyId);
    return {
      clearLocalData,
      resetPolicies,
      persistenceError,
      hasSavedProgress: Boolean(state.startedAt),
      canGoBack: state.history.length > 0,
      answerHistory: currentAnswers,
      completedCount: results.filter((result) => result.rootAnswer !== 'skipped').length,
      answeredCount: results.length,
      nextPolicyId: model ? nextUnansweredPolicy(model, state) : null,
    };
  }, [clearLocalData, resetPolicies, model, state, persistenceError]);

  return [state, dispatch, controls];
}
