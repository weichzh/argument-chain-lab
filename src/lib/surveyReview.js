import { reportDomains } from '../data/reportDomains.js';
import { answerLabel, byCase, byTopic } from './surveyEvidence.js';
import { caseForVersion } from './surveyBank.js';
import { recordedAnswer } from './surveyFindings.js';
import { kindNames } from './surveyReport.js';
import { roundRows } from './surveyState.js';
import { inquiryPoles } from './surveyInquiries.js';

const labels = new Map(reportDomains.flatMap(domain =>
  domain.sections.flatMap(section => Object.entries(section.topics))));

function directEntry(survey, id) {
  const { topic, statement, short, context } = caseForVersion(id, survey.version);
  return {
    topic, target: { type: 'edit', id }, answer: answerLabel(survey.answers[id], byCase.get(id)),
    text: [statement, short, context],
  };
}

function roundEntries(survey, key, round) {
  const topic = round.topic;
  return roundRows(survey, round).map((row, index) => ({
    topic, target: { type: 'editRound', key, index }, answer: recordedAnswer(row),
    text: [kindNames[row.kind], row.scene, row.question, row.note, ...round.refs.map(id => byCase.get(id).short)],
  }));
}

function page(id, title, entries) {
  const rows = entries.map(({ topic, target, answer, text }, index) => {
    const label = labels.get(topic);
    const { title, poles } = byTopic.get(topic);
    return {
      number: index + 1, label, title, target, answer,
      search: [title, label, ...poles, ...inquiryPoles(topic), ...text, answer].join(' ').toLowerCase(),
    };
  });
  return { id, title, rows };
}

export function answerPages(survey) {
  const opening = new Set(survey.initialIds);
  const extra = Object.keys(survey.answers).filter(id => !opening.has(id));
  const entries = new Map(Object.entries(survey.rounds).map(([key, round]) => [key, roundEntries(survey, key, round)]));
  const followUps = survey.roundOrder ? survey.roundOrder.map(key => entries.get(key).shift()) : [...entries.values()].flat();
  return [
    page('initial', '初答', survey.initialIds.map(id => directEntry(survey, id))),
    page('rounds', '追问', followUps),
    page('extra', '补答与核对', extra.map(id => directEntry(survey, id))),
  ].filter(section => section.rows.length);
}

export function reviewPages(pages, input) {
  const term = input.trim().toLowerCase();
  if (!term) return pages;
  const number = Number(term);
  return pages.map(page => ({
    ...page, rows: page.rows.filter(row => row.number === number || row.search.includes(term)),
  })).filter(page => page.rows.length);
}
