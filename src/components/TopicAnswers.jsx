import React from 'react';
import { Download } from 'lucide-react';
import { topicAnswers } from '../lib/reportAnswers.js';
import { inquiryKey } from '../lib/surveyInquiries.js';
import { clarificationKey } from '../lib/surveyClarification.js';
import { pressureSummary } from '../lib/surveySummary.js';
import { surveyExcerpt } from '../lib/surveyReport.js';
import { download } from '../lib/reportDownload.js';
import { subjectView } from '../lib/reportSubjects.js';
import { TopicPoles } from './TopicMap.jsx';

function Answer({ row, target }) {
  const answer = <strong>{row.choice}</strong>;
  return <div id={'answer-' + row.id} data-found={target?.includes(row.id) || undefined}>
    {row.label && <h4>{row.label}</h4>}
    {!row.main && <p>{row.text}</p>}
    {answer}
    {row.notes.map((text, index) => <q key={index}>{text}</q>)}
  </div>;
}

export default function TopicAnswers({ group, survey, target }) {
  const { topic } = group;
  const { rows, rounds } = topicAnswers(survey, group, false);
  const critique = topic.id + '/critique';
  const round = survey.rounds[topic.id];
  const clarification = clarificationKey(topic.id);
  const key = inquiryKey(topic.id);
  const inquiry = survey.rounds[key];
  const hasScenes = Boolean(inquiry?.trail.length);
  const summary = pressureSummary(group);
  const available = rows.length > 0;
  const downloadTopic = key => download('stance-' + key.replace('/', '-') + '.json', surveyExcerpt(survey, key));
  return <div className="survey-evidence" data-topic={topic.id}>
    <TopicPoles item={subjectView(group, topic.short)} />
    {summary && <p className="topic-conclusion">{summary}</p>}
    {!available && <p>这份报告还没有单独询问这个议题。</p>}
    {rows.map(row => <Answer key={row.id} row={row} target={target} />)}
    {group.status === 'varied' && <p className="survey-hint">{topic.distinction}</p>}
    {rounds.map(({ key, context, rows }) => <React.Fragment key={key}>
      {context && <p>{context}</p>}
      {rows.map(row => <Answer key={row.id} row={row} target={target} />)}
    </React.Fragment>)}
    {available && <div className="survey-actions">
      <button className="survey-link topic-download" type="button" aria-label="下载单题记录" title="下载单题记录"
        onClick={() => downloadTopic(group.main ? clarification : hasScenes && !round?.trail.length ? key : topic.id)}><Download size={16} /><span>下载单题记录</span></button>
      {group.main && !!round?.trail.length && <button className="survey-link" type="button" onClick={() => downloadTopic(topic.id)}>下载补答追问</button>}
      {hasScenes && (group.main || !!round?.trail.length) && <button className="survey-link" type="button" onClick={() => downloadTopic(key)}>下载情境判断</button>}
      {rounds.some(round => round.key === critique) && <button className="survey-link" type="button" onClick={() => downloadTopic(critique)}>下载异议记录</button>}
    </div>}
  </div>;
}
