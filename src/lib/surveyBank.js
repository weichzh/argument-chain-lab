import bank from '../data/survey.json' with { type: 'json' };
import main from '../data/survey/main.json' with { type: 'json' };
import links from '../data/survey/conflicts.json' with { type: 'json' };
import institutions from '../data/survey/institutions.json' with { type: 'json' };
import economy from '../data/survey/economy.json' with { type: 'json' };
import rights from '../data/survey/rights.json' with { type: 'json' };
import welfare from '../data/survey/welfare.json' with { type: 'json' };
import world from '../data/survey/world.json' with { type: 'json' };
import future from '../data/survey/future.json' with { type: 'json' };
import { surveyAreas } from '../data/surveyAreas.js';
import { compileSurveyCatalog } from './surveyCatalog.js';

export const surveyVersion = bank.version;
export const directFormat = main.format;
export const isDirect = survey => survey.format === directFormat;
export const surveyVersions = ['2.0.1', '2.1.0', '2.2.0', '2.3.0'];
export const isLegacySurvey = version => version === '2.0.1' || version === '2.1.0';
export const usesInquiries = version => surveyVersions.indexOf(version) >= surveyVersions.indexOf('2.3.0');
export const availableCase = (item, version) => !item.since || surveyVersions.indexOf(item.since) >= 0
  && surveyVersions.indexOf(version) >= surveyVersions.indexOf(item.since);
export const openingFor = (topic, version) => isLegacySurvey(version) ? topic.cases.slice(0, 6)
  : version === '2.2.0' ? topic.previousOpening : topic.openingCases;
export { links };
export const { topics, byTopic, cases, byCase } = compileSurveyCatalog([
  ...bank.topics, ...institutions, ...economy, ...rights, ...welfare, ...world, ...future,
]);
export const mainQuestions = topics.map(topic => {
  const { question, choices, directions, alternatives, conditions } = main.topics[topic.id];
  const item = {
    id: topic.id + '.main', topic: topic.id, index: -1, main: true, short: topic.title,
    statement: question, options: { ...choices, unsure: '我拿不准' }, directions: { ...choices, ...directions }, alternatives, conditions,
  };
  topic.main = item;
  byCase.set(item.id, item);
  return item;
});
const formerCases = new Map(cases.filter(item => item.previousStatement).map(item =>
  [item.id, { ...item, statement: item.previousStatement }]));
export const caseForVersion = (id, version) => !usesInquiries(version) && formerCases.has(id) ? formerCases.get(id) : byCase.get(id);
export const primaryTopics = surveyAreas.map(area => byTopic.get(area.base));
export const transferable = cases.filter(item => item.index >= 2 && !item.detail);
