import { schools } from '../data/surveySchools.js';
import { surveyAreas } from '../data/surveyAreas.js';
import { consentTopics } from '../data/survey/routing.js';
import { byTopic } from './surveyBank.js';
import { probeFor } from './surveyProbes.js';

const branchTopics = new Set(surveyAreas.flatMap(area => Object.values(area.branches)));
const reasonMatches = schools.filter(school => school.reason);

export function variedOrder(survey, items) {
  let seed = 17;
  const choices = { yes: 1, no: 2, unsure: 3 };
  for (const id of survey.initialIds) seed = (seed * 31 + choices[survey.answers[id].choice]) >>> 0;
  const order = items.slice();
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function selectPressure(survey, groups, start) {
  const available = [...start.keys()].map(id => groups.get(id));
  const matching = core => Object.entries(core).every(([id, side]) => groups.get(id)?.side === side);
  const distinctive = reasonMatches.find(school => matching(school.core) && start.get(school.reason.topic) === 'reason');
  const limit = 4 + Number(available.some(g => g.status === 'varied')) + Number(available.some(g => g.status === 'open'));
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
  const focus = [
    ...matching({ power: 'a', referendum: 'b' }) ? ['referendum'] : [],
    ...ecology ? ['climate', 'ecosystem'] : [],
    ...transition && localVote ? ['climate'] : [],
    ...localVote ? ['court', 'local'] : [],
    ...workplace ? ['workplace', 'welfare'] : [],
    ...branches,
  ];
  for (const prior of survey.history || []) {
    if (start.get(prior.key) === 'difference') add(prior.key);
  }
  const probe = available.find(group => !['peace', 'disobedience'].includes(group.topic.id)
    && probeFor(survey, group.topic) === start.get(group.topic.id));
  add(start.get('power') === 'mandate' ? 'power' : probe?.topic.id);
  const contested = [...consentTopics].find(id => {
    const group = groups.get(id);
    return ['difference', 'unclear'].includes(start.get(id)) && group.clear.length && group.clear.every(row => row.choice === 'no');
  });
  add(contested);
  if (start.get('peace') === 'defence' && matching({ conscription: 'a' })) add('peace');
  if (start.get('disobedience') === 'resistance' && matching({ assembly: 'a', justice: 'a', punishment: 'a' })
    && !matching({ peace: 'a' })) add('disobedience');
  if (plan.includes('disobedience') && start.get('peace') === 'difference'
    && ['peace.1', 'peace.2'].every(id => survey.answers[id]?.choice === 'yes')) add('peace');
  if (distinctive?.reason.topic !== 'climate' || !workplace || (transition && localVote)) add(distinctive?.reason.topic);
  if (start.get('housing') === 'conflict') add('housing');
  if (available.some(group => group.status === 'varied') && !plan.some(id => start.get(id) === 'difference')) {
    select('difference', ['assembly', ...branches], group => group.clear.filter(row => row.choice === 'yes').length >= 2);
    if (!plan.some(id => start.get(id) === 'difference')) select('difference', branches);
  }
  if (!plan.some(id => start.get(id) === 'conflict')) select('conflict', [...focus, 'power']);
  if (!plan.some(id => start.get(id) === 'reason')) select('reason', focus);
  select('role', mix);
  if (!plan.some(id => start.get(id) === 'unclear')) select('unclear', [...mix.filter(id => byTopic.get(id).missing), ...mix], group => group.clear.length);
  if (branches.length === 1 && !plan.includes(branches[0])) {
    if (plan.length === limit) plan.pop();
    add(branches[0]);
  }
  for (const id of focus) add(id);
  for (const id of start.keys()) add(id);
  return plan;
}
