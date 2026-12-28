import React, { useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Download, RefreshCcw } from 'lucide-react';
import {
  answerLabel, attemptCurrent, byCase, byTopic, decided, discrepancy, planPressure, primaryTopics, progress, responses, roundSubject,
} from '../lib/surveyEvidence.js';
import { corrections, firstMissing, noteLimit, roundRows } from '../lib/surveyState.js';
import { roundPrompt } from '../lib/surveyPrompts.js';
import { recordedAnswer } from '../lib/surveyFindings.js';
import { pressureSummary } from '../lib/surveySummary.js';
import {
  attemptTitle, kindNames, pastExcerpt, profile, reportGroups, surveyExcerpt, surveyText, tendency,
} from '../lib/surveyReport.js';
import { download } from '../lib/reportDownload.js';
import { publicReport } from '../lib/reportSnapshot.js';
import ReportComposition from './ReportComposition.jsx';

function Comparison({ attempt }) {
  const item = byCase.get(attempt.id);
  const comparable = item.context && attempt.basis.every(row => byCase.get(row.id).context === item.context);
  return <>
    <p>{item.statement}</p>
    <dl className="survey-pair">
      <dt>测试推测</dt><dd>{responses[attempt.expected]}</dd>
      <dt>你的回答</dt><dd>{answerLabel(attempt.answer)}</dd>
    </dl>
    {attempt.correction && <p>{corrections[attempt.correction]}</p>}
    {attempt.note && <q>{attempt.note}</q>}
    <details className="survey-basis">
      <summary>当时依据了哪些回答</summary>
      {attempt.rule === 'proposition-v2' && <p>{comparable ? '相近情境 · ' + item.context : '这些情境的适用条件不同，需要分别判断。'}</p>}
      {attempt.basis.map(row => {
        const item = byCase.get(row.id);
        return <p key={row.id}>{item.statement}<strong>{answerLabel(row)}</strong></p>;
      })}
    </details>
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
    <Comparison attempt={attempt} />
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

function ReviewGroup({ group, survey, initial, send }) {
  const { topic, rows, side, status } = group;
  const [expanded, setExpanded] = useState(false);
  const critique = topic.id + '/critique';
  const round = survey.rounds[topic.id];
  const open = round && roundPrompt(round, survey);
  const available = rows.length > 0;
  const downloadTopic = key => download('stance-' + key.replace('/', '-') + '.json', surveyExcerpt(survey, key));
  const rounds = [topic.id, critique].filter(key => survey.rounds[key] && (!initial || key === critique));
  const hint = side ? status === 'aligned' ? '方向相近' : '有保留' : tendency(group);
  const tested = !initial && pressureSummary(group);
  const subject = tested && (roundSubject(round) || topic.short);
  return <details className="survey-finding" data-topic={topic.id} onToggle={event => setExpanded(event.currentTarget.open)}>
    {tested ? <summary className="pressure-outcome">
      <b>{subject}</b>
      <span>{tested.startsWith(subject + '，') ? tested.slice(subject.length + 1) : tested}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </summary> : <summary className={`tendency-line ${side || 'undecided'} ${status}`} aria-label={`${topic.title}，${tendency(group)}${side ? '，' + hint : ''}`}>
      <span>{topic.poles[0]}</span>
      <span className="tendency-track" aria-hidden="true">{side ? <i /> : <small>{hint}</small>}</span>
      <span>{topic.poles[1]}</span>
    </summary>}
    {expanded && <div className="survey-evidence">
      <h3>{topic.title}</h3>
      {rows.map(({ item, ...row }) => <div key={item.id}>
        <p>{item.statement}</p>
        <strong>{answerLabel(row)}</strong>
        {send && <button className="survey-link" type="button" onClick={() => send({ type: 'edit', id: item.id })}>修改回答</button>}
      </div>)}
      {group.status === 'varied' && <p className="survey-hint">{topic.distinction}</p>}
      {send && group.status === 'revised' && <p className="survey-hint">你说看法有了变化。可以修改上面的原答，重新判断这一项。</p>}
      {rounds.map(key => {
        const round = survey.rounds[key];
        return <React.Fragment key={key}>
          {round.start === 'conflict' && <p>{round.refs.slice(1).map(id => {
            const item = byCase.get(id);
            return `你也${answerLabel(survey.answers[id])}「${item.short}」。`;
          })}</p>}
          {roundRows(survey, round).map((row, index) => <div key={row.id}>
            <h4>{kindNames[row.kind]}</h4>
            <p>{row.scene}{row.question}</p>
            <strong>{recordedAnswer(row)}</strong>{row.note && row.choice !== 'own' && <q>{row.note}</q>}
            {send && !initial && <button className="survey-link" type="button" onClick={() => send({ type: 'editRound', key, index })}>修改这一步</button>}
          </div>)}
        </React.Fragment>;
      })}
      {available && <div className="survey-actions">
        {send && (!round || open) && <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id })}>
          {open ? '继续追问' : '先谈这一项'}<ArrowRight size={15} />
        </button>}
        {send && (!survey.rounds[critique] || roundPrompt(survey.rounds[critique], survey)) &&
          <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id, challenge: true })}>我不同意这个概括</button>}
        {!initial && <button className="survey-link" type="button" onClick={() => downloadTopic(topic.id)}><Download size={15} />下载单题记录</button>}
        {!initial && rounds.includes(critique) && <button className="survey-link" type="button" onClick={() => downloadTopic(critique)}>下载异议记录</button>}
      </div>}
    </div>}
  </details>;
}

function Attempt({ survey, attempt }) {
  const [expanded, setExpanded] = useState(false);
  return <details onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{byTopic.get(byCase.get(attempt.id).topic).title} · {attemptTitle(attempt)}{!attemptCurrent(survey, attempt) && '（已修改过原答）'}</summary>
    {expanded && <Comparison attempt={attempt} />}
  </details>;
}

function Checks({ survey, send, stats }) {
  const { missing, inferred } = stats;
  const { attempts } = survey;
  const [history, setHistory] = useState(false);
  const needed = missing.length - inferred.length;
  const misses = attempts.filter(discrepancy).length;
  const unsure = attempts.filter(row => !decided(row.answer)).length;
  const verify = mode => send({ type: 'verify', mode });
  return <div className="survey-checks">
    {send && (survey.check ? <button type="button" className="survey-main" onClick={() => send({ type: 'resumeCheck' })}>
      继续{survey.check.mode === 'blind' ? '核对' : '补答'}<ArrowRight size={17}/></button>
      : inferred.length > 0 && <div className="survey-predictions">
        <button type="button" className="survey-main" onClick={() => verify('blind')}>
          你真的了解我吗？<ArrowRight size={17} />
        </button>
        <small>可核对 {inferred.length} 题</small>
      </div>)}
    {send && missing.length > 0 && <div className="survey-actions">
      {!!needed && !!inferred.length && <button className="survey-link" type="button" onClick={() => verify('needs')}>按需补答</button>}
      <button className="survey-link" type="button" onClick={() => verify('all')}>补答全部</button>
    </div>}
    {!!attempts.length && <details className="survey-history" onToggle={event => setHistory(event.currentTarget.open)}>
      <summary>核对了 {attempts.length} 题，猜错 {misses} 题{unsure ? '，拿不准 ' + unsure + ' 题' : ''}</summary>
      {history && attempts.map(attempt => <Attempt key={attempt.id} survey={survey} attempt={attempt} />)}
    </details>}
  </div>;
}

function Tendencies({ groups, survey, initial, send }) {
  const visible = groups.filter(group => group.rows.length);
  const tested = visible.filter(group => !initial && group.trail.length);
  const untested = visible.filter(group => !tested.includes(group));
  const primary = untested.filter(group => primaryTopics.includes(group.topic));
  const more = untested.filter(group => !primaryTopics.includes(group.topic));
  const show = group => <ReviewGroup key={group.topic.id} group={group} initial={initial} survey={survey} send={send} />;
  return <div className="tendencies">
    {tested.map(show)}
    {primary.map(show)}
    {more.length > 0 && <details className="more-topics">
      <summary>另有 {more.length} 个议题<ChevronDown size={15} aria-hidden="true" /></summary>
      {more.map(show)}
    </details>}
  </div>;
}

function InitialReport({ survey, send, canStart }) {
  const partial = firstMissing(survey);
  const groups = reportGroups(survey, true);
  return <article className="survey-report initial-report">
    <h1 tabIndex={-1}>初步倾向</h1>
    <Tendencies groups={groups} survey={survey} send={send} initial />
    {!groups.some(group => group.rows.length) && <p>完成初答后，这里会显示你的倾向。</p>}
    <div className="survey-actions report-start">
      {partial ? <button type="button" className="survey-main" onClick={() => send({ type: 'opening' })}>继续初答<ArrowRight size={18}/></button>
        : canStart && <button type="button" className="survey-main" onClick={() => send({ type: 'pressure' })}>
          {survey.run ? '继续压力测试' : '开始压力测试'}<ArrowRight size={18} /></button>}
      <button type="button" className="survey-link" onClick={() => send({ type: 'report' })}>{Object.keys(survey.rounds).length ? '回到最终报告' : '先看结果'}</button>
    </div>
  </article>;
}

function PastRounds({ history }) {
  const [expanded, setExpanded] = useState(false);
  if (!history?.length) return null;
  return <details className="survey-history" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>修改前的追问（不计入当前结果）</summary>
    {expanded && history.map((entry, index) => {
      const excerpt = pastExcerpt(entry);
      return <details key={index}>
        <summary>{excerpt.subject || excerpt.topic}</summary>
        {excerpt.answers.map((row, i) => <p key={i}>{row.situation}{row.question}
          <strong>{row.choice === 'own' ? row.note : row.label}</strong>
          {row.note && row.choice !== 'own' && <q>{row.note}</q>}
        </p>)}
      </details>;
    })}
  </details>;
}

function showEvidence(container, topic) {
  const group = container?.querySelector('[data-topic="' + topic + '"]');
  if (!group) return;
  container.open = true;
  group.open = true;
  const summary = group.querySelector('summary');
  summary.focus({ preventScroll: true });
  summary.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export default function SurveyReport({ survey, send, onSkill, onMethod, restart, onLocal, savedCard }) {
  const evidence = useRef(null);
  const canStart = Boolean(survey.run || planPressure(survey).length);
  if (survey.phase === 'initial') return <InitialReport survey={survey} send={send} canStart={canStart} />;
  const stats = progress(survey);
  const position = profile(survey);
  const card = savedCard || publicReport(survey);
  const readOnly = Boolean(savedCard);
  const partial = firstMissing(survey);
  const first = !readOnly && (partial || ((survey.run || !stats.examined) && canStart));
  const continuation = first ? <button type="button" className="survey-main"
    onClick={() => send({ type: partial ? 'opening' : 'pressure' })}>
    {partial ? '继续初答' : survey.run ? '继续压力测试' : '开始压力测试'}<ArrowRight size={17} /></button> : null;
  const overview = <ReportComposition position={position} card={card} survey={readOnly ? null : survey}
    continuation={continuation} onEvidence={topic => showEvidence(evidence.current, topic)} onLocal={onLocal} />;
  if (!stats.direct.length) return <article className="survey-report final-report">{overview}</article>;
  return <article className="survey-report final-report">
    {overview}
    <details className="report-evidence" ref={evidence}>
      <summary>{stats.examined ? '查看各项取舍与原答' : '查看倾向与原答'}<ChevronDown size={17} aria-hidden="true"/></summary>
      <Tendencies groups={position.groups} survey={survey} send={send} initial={false} />
      <PastRounds history={survey.history} />
      {!readOnly && canStart && !first && <button type="button" className="survey-link" onClick={() => send({ type: 'pressure' })}>
        {survey.run ? '继续压力测试' : '再谈几个主题'}<ArrowRight size={16} /></button>}
    </details>
    {(!readOnly || survey.attempts.length > 0) && <Checks survey={survey} stats={stats} send={send} />}
    {!readOnly && <div className="survey-actions next-resources">
      <button className="survey-link" type="button" onClick={onSkill}>用自己的问题试试 Skill</button>
      <button className="survey-link" type="button" onClick={onMethod}>完整方法论</button>
    </div>}
    <footer className="survey-actions">
      <button type="button" className="survey-link" onClick={() => download('political-choices.txt', surveyText(survey))}><Download size={15} />下载报告</button>
      <span>已答 {stats.direct.length} 题</span>
      {!readOnly && <button type="button" className="survey-link" onClick={restart}><RefreshCcw size={15}/>重新测试</button>}
    </footer>
  </article>;
}
