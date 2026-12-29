import { schools } from '../data/surveySchools.js';
import { surveyAreas } from '../data/surveyAreas.js';
import { consentTopics, reasonPriority } from '../data/survey/routing.js';
import { domainOf } from '../data/reportDomains.js';
import { byTopic, usesInquiries } from './surveyBank.js';
import { inquiries, inquiryKey, startInquiry } from './surveyInquiries.js';
import { probeFor, probes } from './surveyProbes.js';
import { comparesAnswers } from './surveyRelations.js';

const branchTopics = new Set(surveyAreas.flatMap(area => Object.values(area.branches)));
const reasonMatches = schools.filter(school => school.reason);

export function variedOrder(survey, items) {
  let seed = 17;
  const choices = { yes: 1, no: 2, unsure: 3, a: 1, b: 2 };
  for (const id of survey.initialIds) seed = (seed * 31 + choices[survey.answers[id].choice]) >>> 0;
  const order = items.slice();
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function inquiryPlaces(planned, selected, pending, limit) {
  const add = Math.min(pending, Math.max(0, limit - planned, 2 - selected));
  return { add, remove: Math.max(0, planned + add - 6) };
}

function makeRoom(plan, eligible, groups, start) {
  const priorities = [
    id => !groups.get(id).clear.length,
    id => start.get(id) === 'unclear',
    id => start.get(id) === 'conflict',
    () => true,
  ];
  for (const match of priorities) {
    const index = plan.findLastIndex(id => !eligible.has(id) && match(id));
    if (index < 0) continue;
    plan.splice(index, 1);
    return;
  }
}

function completePlan(survey, groups, start, plan, mix, limit) {
  const eligible = new Set(mix.filter(id => {
    const kind = start.get(id);
    if (probes[kind] || kind === 'conflict' || (kind === 'reason' && reasonPriority.includes(id))) return false;
    return startInquiry(survey, groups.get(id).topic);
  }));
  const paired = id => eligible.has(id) && groups.get(id).comparison && inquiries.get(id).grid;
  const pending = mix.filter(id => eligible.has(id) && !plan.includes(id));
  const selected = plan.filter(id => eligible.has(id)).length;
  const { add, remove } = inquiryPlaces(plan.length, selected, pending.length, limit);
  for (let i = 0; i < remove; i++) makeRoom(plan, eligible, groups, start);
  for (let i = 0; i < add; i++) {
    const domains = new Set(plan.map(id => domainOf.get(id)));
    const fresh = id => !domains.has(domainOf.get(id));
    const pairs = plan.some(paired) ? [] : pending.filter(paired);
    const next = pairs.find(fresh) || pairs[0] || pending.find(fresh) || pending[0];
    pending.splice(pending.indexOf(next), 1);
    plan.push(next);
  }
  for (const id of mix) {
    if (plan.length >= limit) break;
    if (!plan.includes(id)) plan.push(id);
  }
  return plan.map(id => eligible.has(id) ? inquiryKey(id) : id);
}

export function selectPressure(survey, groups, start) {
  const adaptive = usesInquiries(survey.version);
  const available = [...start.keys()].map(id => groups.get(id));
  const matching = core => Object.entries(core).every(([id, side]) => groups.get(id)?.side === side);
  const distinctive = reasonPriority.find(id => start.get(id) === 'reason'
    && reasonMatches.some(school => school.reason.topic === id && matching(school.core)));
  const limit = 4 + Number(available.some(g => g.comparison)) + Number(available.some(g => g.status === 'open'));
  const plan = [];
  const add = id => {
    if (plan.length < limit && start.has(id) && !plan.includes(id)) plan.push(id);
  };
  const select = (kind, preferred, condition) => {
    const eligible = id => start.get(id) === kind && !plan.includes(id) && (!condition || condition(groups.get(id)));
    add(preferred.find(eligible) || [...start.keys()].find(eligible));
  };
  const mix = variedOrder(survey, [...start.keys()]);
  const branches = mix.filter(id => branchTopics.has(id));
  const localVote = matching({ local: 'a', referendum: 'a', federal: 'a' });
  const ecology = matching({ ecosystem: 'a', climate: 'a' }) || matching({ ecosystem: 'a', climate: 'b', transport: 'a' });
  const workplace = matching({ labour: 'a', workplace: 'a', welfare: 'a' });
  const transition = matching({ climate: 'b', workplace: 'a' }) && groups.get('ecosystem')?.clear.some(row => row.choice === 'yes' && row.side === 'a');
  const priorities = [
    ...matching({ power: 'a', referendum: 'b' }) ? ['referendum'] : [],
    ...ecology ? ['climate', 'ecosystem'] : [],
    ...transition && localVote ? ['climate'] : [],
    ...localVote ? ['court', 'local'] : [],
    ...workplace ? ['workplace', 'welfare'] : [],
  ];
  const focus = [...priorities, ...branches];
  for (const prior of survey.history || []) {
    if (comparesAnswers(start.get(prior.key))) add(prior.key);
  }
  const probe = available.find(group => !['peace', 'disobedience'].includes(group.topic.id)
    && probeFor(survey, group.topic) === start.get(group.topic.id));
  add(start.get('power') === 'mandate' ? 'power' : probe?.topic.id);
  const contested = [...consentTopics].find(id => {
    const group = groups.get(id);
    return ['difference', 'parallel', 'unclear'].includes(start.get(id)) && group.clear.length && group.clear.every(row => row.choice === 'no');
  });
  add(contested);
  if (start.get('peace') === 'defence' && matching({ conscription: 'a' })) add('peace');
  if (start.get('disobedience') === 'resistance' && matching({ assembly: 'a', justice: 'a', punishment: 'a' })
    && !matching({ peace: 'a' })) add('disobedience');
  if (plan.includes('disobedience') && comparesAnswers(start.get('peace'))
    && ['peace.1', 'peace.2'].every(id => survey.answers[id]?.choice === 'yes')) add('peace');
  if (distinctive !== 'climate' || !workplace || (transition && localVote)) add(distinctive);
  if (start.get('housing') === 'conflict') add('housing');
  if (available.some(group => group.status === 'varied') && !plan.some(id => start.get(id) === 'difference')) {
    select('difference', ['assembly', ...branches], group => group.clear.filter(row => row.choice === 'yes').length >= 2);
    if (!plan.some(id => start.get(id) === 'difference')) select('difference', branches);
  }
  if (!plan.some(id => comparesAnswers(start.get(id)))) select('parallel', adaptive ? mix : branches);
  if (!plan.some(id => start.get(id) === 'conflict')) select('conflict', [...focus, 'power']);
  if (!plan.some(id => start.get(id) === 'reason')) {
    if (adaptive) add(priorities.find(id => start.get(id) === 'reason'));
    else select('reason', focus);
  }
  if (!adaptive) select('role', mix);
  if (!plan.some(id => start.get(id) === 'unclear')) select('unclear', [...mix.filter(id => byTopic.get(id).missing), ...mix], group => group.clear.length);
  const decidedBranches = branches.filter(id => groups.get(id).clear.length);
  const single = decidedBranches.length === 1 ? decidedBranches[0] : branches.length === 1 && branches[0];
  if (single && !plan.includes(single)) {
    if (plan.length === limit) plan.pop();
    add(single);
  }
  if (adaptive) return completePlan(survey, groups, start, plan, mix, limit);
  for (const id of focus) add(id);
  for (const id of start.keys()) add(id);
  return plan;
}
