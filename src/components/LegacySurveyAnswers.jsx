import React from 'react';
import { byTopic } from '../lib/surveyBank.js';
import { download } from '../lib/reportDownload.js';

function codes(entries) {
  return Object.entries(entries ?? {}).filter(([, value]) => typeof value === 'string');
}

function RecordedChoices({ title, entries }) {
  if (!entries.length) return null;
  return <details>
    <summary>{title}</summary>
    <dl>
      {entries.map(([id, value]) => <React.Fragment key={id}>
        <dt>{id}</dt>
        <dd>{value}</dd>
      </React.Fragment>)}
    </dl>
  </details>;
}

export default function LegacySurveyAnswers({ report }) {
  const { card, survey } = report;
  const followUps = Object.entries(survey.special ?? {}).filter(([, choices]) =>
    Array.isArray(choices) && choices.length > 0 && choices.every(choice => typeof choice === 'string'));
  return <>
    <article className="shared-report">
      <h1 tabIndex={-1} style={{ '--characters': card.headline.length }}>{card.headline}</h1>
      {card.agreement && <section className="shared-agreement">
        <h2>认同</h2>
        <p>{card.agreement}</p>
      </section>}
      <button type="button" className="survey-link" onClick={() =>
        download('政治立场测试原始报告.json', report)}>下载原始报告</button>
    </article>
    <div className="branch answer-list">
      <h2>原答</h2>
      {Object.entries(survey.answers).map(([topic, rows]) => <section className="branch-record" key={topic}>
        <h3>{byTopic.get(topic)?.title || topic}</h3>
        {rows.map((answer, index) => {
          const note = survey.notes?.[topic + ':' + index];
          return <div key={index}>
            <h4>{index === 0 ? '初答' : '追问 ' + index}</h4>
            <p>{answer.text}</p>
            {typeof note === 'string' && note && <p>补充说明　{note}</p>}
          </div>;
        })}
      </section>)}
      <RecordedChoices title="立场确认（选项代码）" entries={codes(survey.endorsements)} />
      <RecordedChoices title="立场核对（选项代码）" entries={codes(survey.checks)} />
      <RecordedChoices title="补充追问（选项代码）" entries={followUps.map(([id, choices]) => [id,
        <ol key={id}>{choices.map((choice, index) => <li key={index}>{choice}</li>)}</ol>,
      ])} />
    </div>
  </>;
}
