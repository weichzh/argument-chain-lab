import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  answerLabel, attemptCurrent, byCase, byTopic, decided, discrepancy, progress, responses,
} from '../lib/surveyEvidence.js';
import { corrections } from '../lib/surveyState.js';
import { attemptTitle, profile } from '../lib/surveyReport.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import { comparableCases } from '../lib/surveyRelations.js';
import { caseForVersion, isDirect } from '../lib/surveyBank.js';
import { useReportReader } from '../hooks/useReportReader.js';
import { ReportFooter, ReportSheet } from './ReportDetails.jsx';
import ReportComposition from './ReportComposition.jsx';
import ReportReader from './ReportReader.jsx';

function Comparison({ attempt, version }) {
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
    <div className="survey-basis"><h3>当时依据的回答</h3>{basis}</div>
  </>;
}

function Checks({ survey }) {
  const { attempts } = survey;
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
  const misses = attempts.filter(discrepancy).length;
  const unsure = attempts.filter(row => !decided(row.answer)).length;
  if (selected) return <div className="survey-history">
    <button type="button" className="survey-link" id="back-to-checks" onClick={() => inspect(null)}><ArrowLeft size={16} />核对记录</button>
    <h3>{attemptTitle(selected)}</h3>
    <Comparison attempt={selected} version={survey.version} />
  </div>;
  return <>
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

export default function SurveyReport({ survey }) {
  const [checking, setChecking] = useState(false);
  const reader = useReportReader(survey);
  const { position, stats, cards } = useMemo(() => ({
    position: profile(survey), stats: progress(survey), cards: shareChoices(survey),
  }), [survey]);
  return <article className="survey-report final-report" data-direct={isDirect(survey) || undefined}>
    <ReportComposition position={position} cards={cards} reader={reader}>
      {reader.page && <ReportReader reader={reader} survey={survey} position={position} />}
    </ReportComposition>
    {!!stats.direct.length && <ReportFooter survey={survey} count={stats.direct.length} reader={reader}
      check={survey.attempts.length ? () => setChecking(true) : null} />}
    {checking && <ReportSheet onDismiss={() => setChecking(false)} title="核对记录">
      <Checks survey={survey} />
    </ReportSheet>}
  </article>;
}
