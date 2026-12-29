import government from '../data/survey/inquiries/government.json' with { type: 'json' };
import rights from '../data/survey/inquiries/rights.json' with { type: 'json' };
import society from '../data/survey/inquiries/society.json' with { type: 'json' };
import markets from '../data/survey/inquiries/markets.json' with { type: 'json' };
import distribution from '../data/survey/inquiries/distribution.json' with { type: 'json' };
import international from '../data/survey/inquiries/international.json' with { type: 'json' };
import future from '../data/survey/inquiries/future.json' with { type: 'json' };
import { byCase, isDirect, usesInquiries } from './surveyBank.js';
import { decided, sideFor } from './surveyRelations.js';

export const inquirySections = { government, rights, society, markets, distribution, international, future };
export const inquiries = new Map();
for (const section of Object.values(inquirySections)) {
  for (const [id, entry] of Object.entries(section)) {
    if (inquiries.has(id)) throw new Error('重复的追问议题 ' + id);
    inquiries.set(id, entry);
  }
}

export const inquiryKey = id => id + '/inquiry';
export const isScenario = kind => ['scenario', 'contrast', 'cross', 'control'].includes(kind);
export const inquiryKinds = {
  scenario: '情境判断', contrast: '另一种情境', cross: '改变条件', control: '核对条件',
  assumption: '当时的理解', given: '补充条件后的选择', interpret: '核对理由', unresolved: '判断的关系', hesitation: '犹豫的原因',
};

export function inquiryPoles(id) {
  const { a, b } = inquiries.get(id).directions;
  return [a, b];
}

export const mayStartInquiry = (count, endorsed) => count >= 2 && endorsed;
export const checkedDirection = (side, withdrawn, effect) => withdrawn || effect === 'changed' ? null : side;

export function routeForEvidence(count, endorsed, sideA, sideB, grid) {
  if (!mayStartInquiry(count, endorsed) || (!sideA && !sideB)) return null;
  if (sideA && sideB) return grid ? 'grid' : 'mixed';
  return sideA ? 'a' : 'b';
}

export function startInquiry(survey, topic) {
  if (!usesInquiries(survey.version) || !inquiries.has(topic.id)) return null;
  const refs = topic.cases.filter(item => !item.detail && decided(survey.answers[item.id])
    && (!isDirect(survey) || survey.answers[item.id].choice === 'yes')).map(item => item.id);
  if (isDirect(survey) && refs.length < 2 && sideFor(topic.main, survey.answers[topic.main.id])) {
    return { topic: topic.id, start: 'inquiry', refs: [topic.main.id], trail: [] };
  }
  const round = { topic: topic.id, start: 'inquiry', refs, trail: [] };
  return inquiryRoute(round, survey) ? round : null;
}

export function inquiryRoute(round, survey) {
  const { refs, topic } = round;
  if (refs.length === 1 && byCase.get(refs[0]).main) return sideFor(byCase.get(refs[0]), survey.answers[refs[0]]);
  const endorsed = refs.some(id => survey.answers[id].choice === 'yes');
  const sides = new Set(refs.map(id => sideFor(byCase.get(id), survey.answers[id])));
  return routeForEvidence(refs.length, endorsed, sides.has('a'), sides.has('b'), Boolean(inquiries.get(topic).grid));
}

export function retainsInquiry(before, after, hadAssumption, hasAssumption) {
  return before !== null && before === after && hadAssumption === hasAssumption;
}

export function inquiryStillApplies(round, survey, topic) {
  const current = startInquiry(survey, topic);
  if (byCase.get(round.refs[0]).main) return Boolean(sideFor(topic.main, survey.answers[topic.main.id]));
  const ref = inquiries.get(topic.id).assumption?.ref;
  return retainsInquiry(inquiryRoute(round, survey), current && inquiryRoute(current, survey),
    round.refs.includes(ref), Boolean(current?.refs.includes(ref)));
}

export function classifyPattern(a, b, c, d) {
  if (![a, b, c, d].every(choice => choice === 'yes' || choice === 'no') || a === b) return 'pending';
  if (a === c && b === d) return 'context';
  if (a === d && b === c) return 'condition';
  return 'complex';
}

export function permitsExplanation(choices) {
  if (!choices.every(choice => choice === 'yes' || choice === 'no')) return false;
  const [a, b, c, d] = choices;
  if (choices.length === 2) return true;
  if (choices.length === 3) return a === b;
  return choices.length === 4 && ['context', 'condition'].includes(classifyPattern(a, b, c, d));
}

export function explanationScope(candidate, choice) {
  if (!candidate) return 'none';
  if (choice === 'applies') return 'general';
  if (choice === 'limited') return 'local';
  return 'none';
}

export function confirmedRule(rows) {
  const last = rows.at(-1);
  if (last?.kind !== 'interpret' || last.explanation !== last.scene) return null;
  const choices = rows.filter(row => isScenario(row.kind)).map(row => row.choice);
  return explanationScope(permitsExplanation(choices), last.choice) === 'general' ? last.scene : null;
}

export function conditionEffect(original, choice) {
  if (!['yes', 'no'].includes(original)) return 'none';
  if (choice === 'reject') return 'rejected';
  if (choice === 'unsure') return 'uncertain';
  if (!['yes', 'no'].includes(choice)) return 'none';
  return original === choice ? 'same' : 'changed';
}

export const personalCondition = row => (row.kind === 'assumption' && row.choice === 'other')
  || (['assumption', 'given'].includes(row.kind) && row.choice === 'own');

export function inquiryFinding(rows) {
  const given = rows.find(row => row.kind === 'given');
  const effect = conditionEffect(given?.original, given?.choice);
  const principle = confirmedRule(rows);
  const last = rows.at(-1);
  const decision = last?.choice;
  const conditional = effect === 'changed' || ['limited', 'exception', 'separate'].includes(decision);
  const personal = rows.some(personalCondition);
  const open = personal || ['rejected', 'uncertain'].includes(effect) || ['reject', 'own', 'unsure', 'mismatch', 'open', 'independent', 'incomparable', 'equal', 'facts'].includes(decision);
  return { given, effect, principle, conditional, open };
}
