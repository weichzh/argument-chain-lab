import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Download } from 'lucide-react';
import {
  answerLabel, attemptCurrent, byCase, byTopic, decided, discrepancy, planPressure, progress, responses, roundSubject,
} from '../lib/surveyEvidence.js';
import { blindCheckSize, corrections, firstMissing, noteLimit, roundRows } from '../lib/surveyState.js';
import { roundPrompt } from '../lib/surveyPrompts.js';
import { recordedAnswer } from '../lib/surveyFindings.js';
import { pressureSummary } from '../lib/surveySummary.js';
import {
  attemptTitle, kindNames, pastExcerpt, profile, reportGroups, surveyExcerpt, surveyText, tendency,
} from '../lib/surveyReport.js';
import { download } from '../lib/reportDownload.js';
import { shareChoices } from '../lib/reportSnapshot.js';
import { reportDomains } from '../data/reportDomains.js';
import { subjectTone, subjectView } from '../lib/reportSubjects.js';
import { markers } from '../lib/reportArt.js';
import { DomainFilter, ReportFooter, ReportSheet } from './ReportDetails.jsx';
import ReportComposition, { ReportBasis } from './ReportComposition.jsx';
import TopicMap, { DirectionMark, topicDescription, TopicMark, TopicPoles } from './TopicMap.jsx';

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
    {!attemptCurrent(survey, attempt) && <p className="survey-hint">核对后你修改了回答。下方保留核对时的记录，报告采用最新回答。</p>}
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

function TopicAnswers({ group, survey, send, initial }) {
  const { topic, rows } = group;
  const critique = topic.id + '/critique';
  const round = survey.rounds[topic.id];
  const open = round && roundPrompt(round, survey);
  const available = rows.length > 0;
  const downloadTopic = key => download('stance-' + key.replace('/', '-') + '.json', surveyExcerpt(survey, key));
  const rounds = [topic.id, critique].filter(key => survey.rounds[key] && (!initial || key === critique));
  return <div className="survey-evidence">
    <TopicPoles item={subjectView(group, topic.short)} />
    {!available && <p>初答还没有涉及这个议题。</p>}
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
  </div>;
}

function ReviewGroup({ group, survey, send, item, index, reveal }) {
  const initial = Boolean(item);
  const { topic, side, status } = group;
  const tone = subjectTone(group);
  const [expanded, setExpanded] = useState(false);
  const round = survey.rounds[topic.id];
  const hint = side ? status === 'aligned' ? '方向相近' : '有保留' : tendency(group);
  const tested = !initial && pressureSummary(group);
  const subject = tested && (roundSubject(round) || topic.short);
  const toggle = event => {
    const entry = event.currentTarget;
    setExpanded(entry.open);
    if (!initial || !entry.open) return;
    const summary = entry.querySelector('summary');
    const { top, bottom } = summary.getBoundingClientRect();
    if (top < 64 || bottom > innerHeight - 150) summary.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  return <details className="survey-finding" data-topic={topic.id} data-kind={item?.kind}
    name={initial ? 'initial-topic' : undefined} style={initial ? { '--index': index } : undefined}
    onToggle={toggle}>
    {initial ? <summary className="topic-select" aria-label={topicDescription(item)} title={topicDescription(item)} onClick={reveal}>
      <TopicMark item={item} directions />
    </summary> : tested ? <summary className="pressure-outcome">
      <b>{subject}</b>
      <span>{tested.startsWith(subject + '，') ? tested.slice(subject.length + 1) : tested}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </summary> : <summary className={`tendency-line ${side || 'undecided'} ${status}`} style={{ '--tone': markers[tone].ink }}
      aria-label={`${topic.title}，${tendency(group)}${side ? '，' + hint : ''}`}>
      <span>{topic.poles[0]}</span>
      <span className="tendency-track" aria-hidden="true">{side ? <DirectionMark tone={tone} outline={status !== 'aligned'} /> : <small>{hint}</small>}</span>
      <span>{topic.poles[1]}</span>
    </summary>}
    {expanded && <TopicAnswers group={group} survey={survey} send={send} initial={initial} />}
  </details>;
}

function Attempt({ survey, attempt }) {
  const [expanded, setExpanded] = useState(false);
  return <details onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{byTopic.get(byCase.get(attempt.id).topic).title} · {attemptTitle(attempt)}{!attemptCurrent(survey, attempt) && '（已修改过原答）'}</summary>
    {expanded && <Comparison attempt={attempt} />}
  </details>;
}

function CheckOption({ title, detail, start }) {
  return <button className="check-option" type="button" onClick={start} aria-label={title} aria-description={detail}>
    {title}<small>{detail}</small><ChevronRight size={16} aria-hidden="true" />
  </button>;
}

function Checks({ survey, send, stats }) {
  const { missing, inferred } = stats;
  const { attempts, check } = survey;
  const [history, setHistory] = useState(false);
  const needed = missing.length - inferred.length;
  const misses = attempts.filter(discrepancy).length;
  const unsure = attempts.filter(row => !decided(row.answer)).length;
  const verify = mode => send({ type: 'verify', mode });
  const batch = send && !check && inferred.length ? blindCheckSize(survey, inferred) : 0;
  return <>
    {send && missing.length > 0 && <div className="check-choices">
      {check && <CheckOption title={check.mode === 'blind' ? '继续核对' : '继续补答'}
        detail="接着上次的题目" start={() => send({ type: 'resumeCheck' })} />}
      {!!batch && <CheckOption title="核对推测" detail={'从 ' + inferred.length + ' 题中选 ' + batch + ' 题'} start={() => verify('blind')} />}
      {!!needed && !!inferred.length && check?.mode !== 'needs' && <CheckOption title="只答无法推测的题目"
        detail={'目前 ' + needed + ' 题'} start={() => verify('needs')} />}
      {check?.mode !== 'all' && <CheckOption title="补答全部" detail={'剩余 ' + missing.length + ' 题'} start={() => verify('all')} />}
    </div>}
    {!!attempts.length && <details className="survey-history" onToggle={event => setHistory(event.currentTarget.open)}>
      <summary>核对了 {attempts.length} 题，猜错 {misses} 题{unsure ? '，拿不准 ' + unsure + ' 题' : ''}</summary>
      {history && attempts.map(attempt => <Attempt key={attempt.id} survey={survey} attempt={attempt} />)}
    </details>}
  </>;
}

function Tendencies({ groups, survey, send, field }) {
  const answered = new Map(groups.filter(group => group.rows.length).map(group => [group.topic.id, group]));
  return <div className="tendencies">
    {reportDomains.map(domain => {
      if (field && domain.id !== field.id) return null;
      const rows = domain.sections.flatMap(section => Object.keys(section.topics)).map(id => answered.get(id)).filter(Boolean);
      if (!rows.length) return null;
      const ordered = [...rows.filter(group => group.trail.length), ...rows.filter(group => !group.trail.length)];
      return <section key={domain.id} data-area={domain.id}>
        {!field && <h3>{domain.title}</h3>}
        {ordered.map(group => <ReviewGroup key={group.topic.id} group={group} survey={survey} send={send} />)}
      </section>;
    })}
  </div>;
}

function InitialReport({ survey, send, canStart }) {
  const partial = firstMissing(survey);
  const groups = reportGroups(survey, true);
  return <article className="survey-report initial-report">
    <TopicMap groups={groups} renderTopic={(group, item, index, reveal) =>
      <ReviewGroup key={item.id} group={group} survey={survey} send={send} item={item} index={index} reveal={reveal} />} />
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

function nextActions(survey, stats, canStart) {
  const { check, run } = survey;
  let next;
  if (firstMissing(survey)) next = { type: 'opening', label: '继续初答' };
  else if (run) next = { type: 'pressure', label: '继续压力测试' };
  else if (canStart && !stats.examined) next = { type: 'pressure', label: '开始压力测试' };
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

function FinalReport({ survey, canStart, send, onSkill, onMethod, restart, onLocal, savedCard }) {
  const [sheet, open] = useState(null);
  const dismiss = () => open(null);
  const { position, stats, cards, primary, secondary } = useMemo(() => {
    const stats = progress(survey);
    const actions = savedCard ? {} : nextActions(survey, stats, canStart);
    return { position: profile(survey), stats, cards: shareChoices(survey), ...actions };
  }, [survey, canStart, savedCard]);
  const field = position.fields.find(row => row.id === sheet?.domain);
  const selected = position.groups.find(group => group.topic.id === sheet?.topic);
  const readOnly = Boolean(savedCard);
  const checkTitle = send && stats.missing.length ? '核对与补答' : survey.attempts.length ? '核对记录' : '';
  const continuation = primary && <button type="button" className="survey-main" onClick={() => send({ type: primary.type })}>
    {primary.label}<ArrowRight size={17} /></button>;
  const overview = <ReportComposition position={position} card={savedCard || cards.main} fieldCards={cards.fields} survey={readOnly ? null : survey}
    continuation={continuation} onEvidence={topic => open({ name: 'report-evidence', topic })} onLocal={onLocal} />;
  if (!stats.direct.length) return <article className="survey-report final-report">{overview}</article>;
  return <article className="survey-report final-report">
    {overview}
    <ReportFooter survey={survey} count={stats.direct.length} open={open} checkTitle={checkTitle}
      restart={readOnly ? null : restart} onSkill={onSkill} onMethod={onMethod} />
    <ReportSheet name="report-evidence" active={sheet?.name === 'report-evidence'} onDismiss={dismiss}
      title={selected?.topic.title || '依据与原答'} scope={field?.id}
      filter={!selected && <DomainFilter fields={position.fields} selected={field?.id || ''}
        choose={domain => open({ name: 'report-evidence', domain })} />}>
      {selected ? <div className="report-topic" data-topic={selected.topic.id}>
        <TopicAnswers group={selected} survey={survey} send={send} initial={false} />
      </div> : <>
        {(!field || field.match) && <ReportBasis position={position} field={field} showName />}
        <Tendencies groups={position.groups} survey={survey} send={send} field={field} />
        {!field && <PastRounds history={survey.history} />}
        {!field && secondary && <button type="button" className="survey-link" onClick={() => send({ type: secondary.type })}>
          {secondary.label}<ArrowRight size={16} /></button>}
      </>}
    </ReportSheet>
    {checkTitle && <ReportSheet name="survey-checks" active={sheet?.name === 'survey-checks'} onDismiss={dismiss} title={checkTitle}>
      <Checks survey={survey} stats={stats} send={send} />
    </ReportSheet>}
  </article>;
}
