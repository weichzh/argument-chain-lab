import React from 'react';
import { ArrowRight, Download, PencilLine } from 'lucide-react';
import { topicAnswers } from '../lib/reportAnswers.js';
import { roundPrompt } from '../lib/surveyPrompts.js';
import { inquiryKey, startInquiry } from '../lib/surveyInquiries.js';
import { clarificationKey } from '../lib/surveyClarification.js';
import { pressureSummary } from '../lib/surveySummary.js';
import { surveyExcerpt } from '../lib/surveyReport.js';
import { download } from '../lib/reportDownload.js';
import { subjectView } from '../lib/reportSubjects.js';
import { TopicPoles } from './TopicMap.jsx';

function Answer({ row, label, edit, target }) {
  const answer = <strong>{row.choice}</strong>;
  return <div id={'answer-' + row.id} data-found={target?.includes(row.id) || undefined}>
    {row.label && <h4>{row.label}</h4>}
    {!row.main && <p>{row.text}</p>}
    {edit ? <button className="edit-answer" type="button" onClick={edit} aria-label={label} aria-description={row.choice} title={label}>
      {answer}<PencilLine size={15} aria-hidden="true" />
    </button> : answer}
    {row.notes.map((text, index) => <q key={index}>{text}</q>)}
  </div>;
}

export default function TopicAnswers({ group, survey, send, initial, target }) {
  const { topic } = group;
  const { rows, rounds } = topicAnswers(survey, group, initial);
  const critique = topic.id + '/critique';
  const round = survey.rounds[topic.id];
  const clarification = clarificationKey(topic.id);
  const follow = survey.rounds[clarification];
  const canClarify = group.main && (!follow || roundPrompt(follow, survey));
  const hasContext = group.rows.some(row => !row.item.main);
  const key = inquiryKey(topic.id);
  const inquiry = survey.rounds[key];
  const changeScene = inquiry ? roundPrompt(inquiry, survey) : startInquiry(survey, topic);
  const hasScenes = Boolean(inquiry?.trail.length);
  const open = round && roundPrompt(round, survey);
  const summary = !initial && pressureSummary(group);
  const available = rows.length > 0;
  const downloadTopic = key => download('stance-' + key.replace('/', '-') + '.json', surveyExcerpt(survey, key));
  return <div className="survey-evidence" data-topic={topic.id}>
    <TopicPoles item={subjectView(group, topic.short)} />
    {summary && <p className="topic-conclusion">{summary}</p>}
    {!available && <p>这份报告还没有单独询问这个议题。</p>}
    {rows.map(row => <Answer key={row.id} row={row} target={target} label="修改回答"
      edit={send && (() => send({ type: 'edit', id: row.id }))} />)}
    {group.status === 'varied' && <p className="survey-hint">{topic.distinction}</p>}
    {send && group.status === 'revised' && <p className="survey-hint">
      {group.clarified?.revised ? '你想重新考虑初答。' : '你说看法有了变化。'}可以修改上面的原答，重新判断这一项。
    </p>}
    {rounds.map(({ key, context, rows }) => <React.Fragment key={key}>
      {context && <p>{context}</p>}
      {rows.map((row, index) => <Answer key={row.id} row={row} target={target} label="修改这一步"
        edit={send && !initial && (() => send({ type: 'editRound', key, index }))} />)}
    </React.Fragment>)}
    {available && <div className="survey-actions">
      {send && canClarify && <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id })}>
        {follow ? '继续追问' : group.main.choice === 'unsure' ? '说明我的选择' : '看看具体情况'}<ArrowRight size={15} />
      </button>}
      {send && changeScene && <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id, inquiry: true })}>
        {hasScenes ? '继续情境判断' : '换个情境'}<ArrowRight size={15} />
      </button>}
      {send && hasContext && (!round || open) && <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id, context: true })}>
        {group.main ? '讨论补答' : open ? '继续追问' : '先谈这一项'}<ArrowRight size={15} />
      </button>}
      {send && (!survey.rounds[critique] || roundPrompt(survey.rounds[critique], survey)) &&
        <button className="survey-link" type="button" onClick={() => send({ type: 'pressure', topic: topic.id, challenge: true })}>我不同意这个概括</button>}
      {!initial && <button className="survey-link topic-download" type="button" aria-label="下载单题记录" title="下载单题记录"
        onClick={() => downloadTopic(group.main ? clarification : hasScenes && !round?.trail.length ? key : topic.id)}><Download size={16} /><span>下载单题记录</span></button>}
      {!initial && group.main && !!round?.trail.length && <button className="survey-link" type="button" onClick={() => downloadTopic(topic.id)}>下载补答追问</button>}
      {!initial && hasScenes && (group.main || !!round?.trail.length) && <button className="survey-link" type="button" onClick={() => downloadTopic(key)}>下载情境判断</button>}
      {!initial && rounds.some(round => round.key === critique) && <button className="survey-link" type="button" onClick={() => downloadTopic(critique)}>下载异议记录</button>}
    </div>}
  </div>;
}
