import { answerLabel, attemptCurrent, byCase } from './surveyEvidence.js';
import { recordedAnswer } from './surveyFindings.js';
import { kindNames } from './surveyReport.js';
import { corrections, roundRows } from './surveyState.js';
import { inquiryKey } from './surveyInquiries.js';
import { clarificationKey } from './surveyClarification.js';

function answerRows(survey, group, initial) {
  const rows = group.rows.map(({ item, ...row }) => {
    const check = !initial && survey.attempts.find(entry => entry.id === item.id && attemptCurrent(survey, entry));
    const notes = [row.note, corrections[check?.correction], check?.note].filter(Boolean);
    const label = item.main ? '初答' : item.detail ? item.context + ' · 单独记录' : null;
    return { id: item.id, main: item.main, label, short: item.short, text: item.statement, choice: answerLabel(row, item), notes };
  });
  return rows;
}

function followUps(survey, key) {
  const round = survey.rounds[key];
  const context = round.start === 'conflict' ? round.refs.slice(1).map(id =>
    '你也' + answerLabel(survey.answers[id]) + '「' + byCase.get(id).short + '」。').join('') : '';
  const rows = roundRows(survey, round).map(row => ({
    id: row.id, label: kindNames[row.kind], text: row.scene + row.question, choice: recordedAnswer(row),
    notes: row.note && row.choice !== 'own' ? [row.note] : [],
  }));
  return { key, context, rows };
}

export function topicAnswers(survey, group, initial) {
  const id = group.topic.id;
  const keys = initial ? [id + '/critique'] : [clarificationKey(id), id, inquiryKey(id), id + '/critique'];
  const rounds = keys.filter(key => survey.rounds[key]).map(key => followUps(survey, key));
  return { rows: answerRows(survey, group, initial), rounds };
}
