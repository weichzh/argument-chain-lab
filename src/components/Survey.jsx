import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Grid3X3 } from 'lucide-react';
import { currentPrompt, currentRound, roundKey } from '../lib/surveyState.js';
import { SurveyHeader } from './Landing.jsx';
import SurveyReport, { PredictionReveal } from './SurveyReport.jsx';
import SurveyQuestion, { clearDrafts, draftKey, saveDraft } from './SurveyQuestion.jsx';
import AnswerSheet from './AnswerSheet.jsx';

function previous(survey) {
  if (survey.edit) return { type: 'cancelEdit' };
  if (survey.phase === 'opening') {
    const id = survey.initialIds.at(-1);
    return id ? { type: 'edit', id } : null;
  }
  if (survey.phase !== 'pressure') return null;
  const { keys, index } = survey.run;
  const key = survey.roundOrder?.findLast(id => keys.includes(id)) || (currentRound(survey).trail.length ? roundKey(survey) : keys[index - 1]);
  return key && survey.rounds[key]?.trail.length ? { type: 'editRound', key, index: survey.rounds[key].trail.length - 1 } : null;
}

export default function Survey({ survey, send, home, local, onSkill, onMethod }) {
  const [review, setReview] = useState(false);
  const prompt = currentPrompt(survey);
  const prev = prompt && previous(survey);
  const backLabel = survey.edit ? '取消修改' : '上一题';
  const back = prev && <button type="button" className="survey-previous" aria-label={backLabel} title={backLabel} onClick={() => {
    if (survey.edit) saveDraft(draftKey(survey, prompt), '');
    send(prev);
  }}><ArrowLeft size={19} />{survey.edit && <span>{backLabel}</span>}</button>;
  const key = [survey.edit ? 'review' : survey.phase, prompt ? draftKey(survey, prompt) : '', survey.attempts.length].join('-');
  const main = useRef(null);
  useEffect(() => {
    globalThis.scrollTo({ top: 0, behavior: 'instant' });
    const focus = main.current.querySelector('.survey-question, h1');
    focus?.focus({ preventScroll: true });
  }, [key]);

  return <>
    <SurveyHeader home={home} local={local}>
      {Object.keys(survey.answers).length > 0 && <button type="button" className="open-answers" aria-haspopup="dialog" onClick={() => setReview(true)}>
        <Grid3X3 size={15} aria-hidden="true" />答题卡
      </button>}
      {prompt && !survey.edit && <button type="button" onClick={() => send({ type: 'report' })}>先看结果</button>}
      {survey.phase === 'result' && !survey.edit && <button type="button" onClick={() => send({ type: 'initial' })}>回看初答</button>}
    </SurveyHeader>
    {review && <AnswerSheet survey={survey} send={send} onClose={() => setReview(false)} />}
    <main className={prompt ? 'survey-body' : 'survey-body survey-wide'} ref={main}>
      {prompt ? <SurveyQuestion key={key} survey={survey} prompt={prompt} send={send} inSheet={false} rememberDraft back={back} /> :
        survey.phase === 'reveal' ? <PredictionReveal key={key} survey={survey} send={send} /> :
          <SurveyReport key={key} survey={survey} send={send} onLocal={local} onSkill={onSkill} onMethod={onMethod} restart={() => {
            if (!globalThis.confirm('重新开始会清除本次测试、核对记录和草稿。已保存的报告会保留。确认重新开始吗？')) return;
            clearDrafts(survey);
            send({ type: 'restart' });
          }} />}
    </main>
  </>;
}
