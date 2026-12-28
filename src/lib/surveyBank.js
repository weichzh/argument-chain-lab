import bank from '../data/survey.json' with { type: 'json' };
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
export { links };
export const { topics, byTopic, cases, byCase } = compileSurveyCatalog([
  ...bank.topics, ...institutions, ...economy, ...rights, ...welfare, ...world, ...future,
]);
export const primaryTopics = surveyAreas.map(area => byTopic.get(area.base));
export const transferable = cases.filter(item => item.index >= 2);
