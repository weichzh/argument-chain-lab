import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react';
import {
  answerLabel, attemptCurrent, byCase, byTopic, decided, discrepancy, planPressure, progress, responses,
} from '../lib/surveyEvidence.js';
import { blindCheckSize, corrections, firstMissing, noteLimit } from '../lib/surveyState.js';
import { attemptTitle, profile, reportGroups } from '../lib/surveyReport.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import { comparableCases } from '../lib/surveyRelations.js';
import { caseForVersion, isDirect } from '../lib/surveyBank.js';
import { pendingClarifications } from '../lib/surveyClarification.js';
import { useReportReader } from '../hooks/useReportReader.js';
import { ReportFooter, ReportSheet } from './ReportDetails.jsx';
import ReportComposition from './ReportComposition.jsx';
import ReportReader from './ReportReader.jsx';
import TopicMap from './TopicMap.jsx';

function Comparison({ attempt, version, reviewing }) {
  const item = caseForVersion(attempt.id, version);
  const comparable = attempt.basis.every(row => comparableCases(item, byCase.get(row.id)));
  const basis = <>
      {attempt.rule === 'proposition-v2' && <p>{comparable ? '相近情境 · ' + item.context : '这些情境的适用条件不同，需要分别判断。'}</p>}
      {attempt.basis.map(row => {
        const item = caseForVersion(row.id, version);
        return <p key={row.id}>{item.statement}<strong>{answerLabel(row)}</strong></p>;
      })}
  </>;
  return <>
    <p>{item.statement}</p>
    <dl className="survey-pair">
      <dt>测试推测</dt><dd>{responses[attempt.expected]}</dd>
      <dt>你的回答</dt><dd>{answerLabel(attempt.answer)}</dd>
    </dl>
    {attempt.correction && <p>{corrections[attempt.correction]}</p>}
    {attempt.note && <q>{attempt.note}</q>}
    {reviewing ? <div className="survey-basis"><h3>当时依据的回答</h3>{basis}</div> :
      <details className="survey-basis"><summary>当时依据了哪些回答</summary>{basis}</details>}
  </>;
}

export function PredictionReveal({ survey, send }) {
  const [correction, setCorrection] = useState('');
  const [note, setNote] = useState('');
  const attempt = survey.attempts.at(-1);
  const last = survey.check.index === survey.check.ids.length - 1;
  const submit = stop => send({ type: 'next', correction, note, stop });
  return <article className="survey-reveal">
    <h1 tabIndex={-1}>{attemptTitle(attempt)}</h1>
    {!attemptCurrent(survey, attempt) && <p className="survey-hint">核对后你修改了回答。下方保留核对时的记录，报告采用最新回答。</p>}
    <Comparison attempt={attempt} version={survey.version} />
    {discrepancy(attempt) && <p>保留你的实际选择。这个主题的其他情境将留给你亲自回答。</p>}
    <details className="survey-correction">
      <summary>{decided(attempt.answer) ? '说说原因' : '补充想法'}（可选）</summary>
      <div>{Object.entries(corrections).map(([id, text]) =>
        <button key={id} aria-pressed={correction === id} onClick={() => setCorrection(id === correction ? '' : id)} type="button">{text}</button>)}</div>
      <textarea rows={2} aria-label="补充原因" placeholder="我还考虑了……" maxLength={noteLimit} value={note} onChange={event => setNote(event.target.value)} />
    </details>
    <div className="survey-actions">
      <button className="survey-main" type="button" onClick={() => submit(last)}>{last ? '查看报告' : '下一题'}<ArrowRight size={17} /></button>
      {!last && <button className="survey-link" type="button" onClick={() => submit(true)}>到这里，查看报告</button>}
    </div>
  </article>;
}

function CheckOption({ title, detail, start }) {
  return <button className="check-option" type="button" onClick={start} aria-label={title} aria-description={detail}>
    {title}<small>{detail}</small><ChevronRight size={16} aria-hidden="true" />
  </button>;
}

function Checks({ survey, send, stats }) {
  const { missing, inferred } = stats;
  const { attempts, check } = survey;
  const [selected, inspect] = useState(null);
  const last = useRef(null);
  const open = (attempt, button) => {
    const body = button.closest('.report-sheet-body');
    last.current = { body, top: body.scrollTop, source: button.id };
    inspect(attempt);
  };
  useLayoutEffect(() => {
    if (!last.current) return;
    const { body, top, source } = last.current;
    body.scrollTop = selected ? 0 : top;
    document.getElementById(selected ? 'back-to-checks' : source)?.focus({ preventScroll: true });
  }, [selected]);
  const needed = missing.length - inferred.length;
  const misses = attempts.filter(discrepancy).length;
  const unsure = attempts.filter(row => !decided(row.answer)).length;
  const verify = mode => send({ type: 'verify', mode });
  const batch = send && !check && inferred.length ? blindCheckSize(survey, inferred) : 0;
  if (selected) return <div className="survey-history">
    <button type="button" className="survey-link" id="back-to-checks" onClick={() => inspect(null)}><ArrowLeft size={16} />核对记录</button>
    <h3>{attemptTitle(selected)}</h3>
    <Comparison attempt={selected} version={survey.version} reviewing />
  </div>;
  return <>
    {send && missing.length > 0 && <div className="check-choices">
      {check && <CheckOption title={check.mode === 'blind' ? '继续核对' : '继续补答'}
        detail="接着上次的题目" start={() => send({ type: 'resumeCheck' })} />}
      {!!batch && <CheckOption title="核对推测" detail={'从 ' + inferred.length + ' 题中选 ' + batch + ' 题'} start={() => verify('blind')} />}
      {!!needed && !!inferred.length && check?.mode !== 'needs' && <CheckOption title="只答无法推测的题目"
        detail={'目前 ' + needed + ' 题'} start={() => verify('needs')} />}
      {check?.mode !== 'all' && <CheckOption title="补答全部" detail={'剩余 ' + missing.length + ' 题'} start={() => verify('all')} />}
    </div>}
    {!!attempts.length && <section className="survey-history">
      <h3>核对了 {attempts.length} 题，猜错 {misses} 题{unsure ? '，拿不准 ' + unsure + ' 题' : ''}</h3>
      {attempts.map(attempt => <button key={attempt.id} type="button" id={'check-' + attempt.id}
        onClick={event => open(attempt, event.currentTarget)}>
        <span>{byTopic.get(byCase.get(attempt.id).topic).title} · {attemptTitle(attempt)}{!attemptCurrent(survey, attempt) && '（已修改过原答）'}</span>
        <ChevronRight size={15} />
      </button>)}
    </section>}
  </>;
}

function InitialReport({ survey, send, canStart }) {
  const partial = firstMissing(survey);
  const direct = isDirect(survey);
  const pending = pendingClarifications(survey);
  const uncertain = pending.filter(key => survey.answers[byTopic.get(key.split('/')[0]).main.id].choice === 'unsure').length;
  const groups = useMemo(() => reportGroups(survey, true), [survey]);
  const reader = useReportReader(survey);
  return <article className="survey-report initial-report" data-direct={direct || undefined}>
    <div className="report-primary">
      <TopicMap groups={groups} reader={reader} />
      {!groups.some(group => group.rows.length) && <p>完成初答后，这里会显示你的倾向。</p>}
      {send && <div className="survey-actions report-start">
        {direct && !!uncertain && <p className="pending-hint">有 {uncertain} 题选了“我拿不准”，可以在追问中说明。</p>}
        {partial ? <button type="button" className="survey-main" onClick={() => send({ type: 'opening' })}>继续初答<ArrowRight size={18}/></button>
          : null}
        {canStart && (!partial || direct) && <button type="button" className={partial ? 'survey-link' : 'survey-main'} onClick={() => send({ type: 'pressure' })}>
          {pressureLabel(survey)}<ArrowRight size={18} /></button>}
        <button type="button" className="survey-link" onClick={() => send({ type: 'report' })}>{Object.keys(survey.rounds).length ? '回到最终报告' : '先看结果'}</button>
      </div>}
    </div>
    {reader.page && <ReportReader reader={reader} position={{ groups }} survey={survey} send={send} initial />}
  </article>;
}

function pressureLabel(survey) {
  if (isDirect(survey)) return survey.run || Object.keys(survey.rounds).length ? '继续追问' : '开始追问';
  return survey.run ? '继续压力测试' : '开始压力测试';
}

function nextActions(survey, stats, canStart) {
  const { check, run } = survey;
  let next;
  if (firstMissing(survey)) next = { type: 'opening', label: '继续初答' };
  else if (run || (canStart && (!stats.examined || pendingClarifications(survey).length))) next = { type: 'pressure', label: pressureLabel(survey) };
  if (check) return {
    primary: { type: 'resumeCheck', label: check.mode === 'blind' ? '继续核对' : '继续补答' },
    secondary: next,
  };
  if (next) return { primary: next };
  return canStart ? { secondary: { type: 'pressure', label: '再谈几个主题' } } : {};
}

export default function SurveyReport({ survey, ...actions }) {
  const canStart = Boolean(survey.run || planPressure(survey).length);
  if (survey.phase === 'initial') return <InitialReport survey={survey} send={actions.send} canStart={canStart} />;
  return <FinalReport survey={survey} canStart={canStart} {...actions} />;
}

function FinalReport({ survey, canStart, send, onSkill, onMethod, restart, onLocal, readOnly }) {
  const [checking, setChecking] = useState(false);
  const reader = useReportReader(survey);
  const { position, stats, cards, primary, secondary } = useMemo(() => {
    const stats = progress(survey);
    const actions = readOnly ? {} : nextActions(survey, stats, canStart);
    return { position: profile(survey), stats, cards: shareChoices(survey), ...actions };
  }, [survey, canStart, readOnly]);
  const checkTitle = send && stats.missing.length ? '核对与补答' : survey.attempts.length ? '核对记录' : '';
  const continuation = primary && <button type="button" className="survey-main" onClick={() => send({ type: primary.type })}>
    {primary.label}<ArrowRight size={17} /></button>;
  return <article className="survey-report final-report" data-direct={isDirect(survey) || undefined}>
    <ReportComposition position={position} cards={cards}
      survey={readOnly ? null : survey} continuation={continuation} reader={reader} onLocal={onLocal}>
      {reader.page && <ReportReader reader={reader} survey={survey} position={position} send={send}
        initial={false} secondary={secondary} />}
    </ReportComposition>
    {!!stats.direct.length && <ReportFooter survey={survey} count={stats.direct.length} reader={reader}
      checkTitle={checkTitle} check={() => setChecking(true)}
      restart={readOnly ? null : restart} onSkill={onSkill} onMethod={onMethod} />}
    {checking && <ReportSheet onDismiss={() => setChecking(false)} title={checkTitle}>
      <Checks survey={survey} stats={stats} send={send} />
    </ReportSheet>}
  </article>;
}
