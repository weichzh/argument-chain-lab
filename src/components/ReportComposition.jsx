import React from 'react';
import { ChevronDown, CircleCheck, CircleMinus, MessageCircle } from 'lucide-react';
import ReportActions from './ReportActions.jsx';
import ReportWheel from './ReportWheel.jsx';

function EvidenceDetail({ finding }) {
  return <div className="match-detail">
    {finding.evidence.map(({ id, statement, answer, note }) => <p key={id}>
      {statement}<strong>{answer}</strong>{note && <q>{note}</q>}
    </p>)}
  </div>;
}

function MatchRow({ label, entries, mixed }) {
  const Icon = ['认同', '坚持'].includes(label) ? CircleCheck : label === '保留' ? CircleMinus : MessageCircle;
  return <div className="match-row">
    <h2><Icon size={18} aria-hidden="true" />{label}</h2>
    {entries?.length ? <details>
      <summary><span>{entries[0].text}</span><ChevronDown size={16} aria-hidden="true"/></summary>
      {entries.map((entry, i) => <React.Fragment key={i}>
        {!!i && <h3>{mixed && (entry.label || '保留') !== label && (entry.label || '保留') + ' · '}{entry.text}</h3>}
        <EvidenceDetail finding={entry} />
      </React.Fragment>)}
    </details> : <p>暂未发现明确分歧</p>}
  </div>;
}

function Findings({ match, reflection }) {
  if (!match && !reflection) return null;
  const label = reflection?.label || match?.limits[0]?.label || '保留';
  return <section className="match-contrast" aria-label={match ? '认同与' + label : '压力测试中的取舍'}>
    {match && <MatchRow label="认同" entries={match.agreement} />}
    <MatchRow label={label} entries={reflection?.entries || match?.limits} mixed={!reflection} />
  </section>;
}

export default function ReportComposition({ card, position, survey, onLocal, onEvidence, continuation }) {
  const { headline, idea, groups, match, reflection } = position;
  const intro = match?.scope ? '在' + match.scope + '上，你更接近' : '你的立场最接近';
  const empty = !groups.some(group => group.rows.length);
  return <div className={'report-hero' + (empty ? ' empty-report' : '')}>
    <div className="school-heading">
      <h1 tabIndex={-1} style={{ '--characters': headline.length }}>
        {match && <span>{intro}</span>}{headline}
      </h1>
      {idea && <p>{idea}</p>}
    </div>
    {empty ? continuation : <>
      <ReportWheel groups={groups} onEvidence={onEvidence} />
      <Findings match={match} reflection={reflection} />
      <ReportActions card={card} survey={survey} onLocal={onLocal} continuation={continuation} />
    </>}
  </div>;
}
