import { byCase, byTopic } from '../surveyBank.js';
import { probes } from '../surveyProbes.js';
import { casePrompt, promptAt } from '../surveyPrompts.js';
import { reportGroups } from '../surveyReport.js';
import { schools } from '../../data/surveySchools.js';
import { fieldReferences } from '../../data/fieldReferences.js';

const templates = [...schools, ...fieldReferences];

function plans(survey, rows) {
  const directions = new Map(reportGroups(survey, false).map(group => [group.topic.id, group.side]));
  const agrees = core => Object.entries(core).every(([id, side]) => directions.get(id) === side);
  const active = new Map();
  const add = (id, plan) => active.set(id, { id, ...plan });
  const probe = name => {
    const { topic } = probes[name];
    if (name === 'ownership' && survey.adaptiveItems.has('labour')) {
      add('workerControl', { topic, start: name, refs: [] });
      return;
    }
    add(name, { topic, start: name, refs: byTopic.get(topic).cases.slice(0, 2).map(c => c.id) });
  };
  for (const school of templates) {
    if (school.alternative && agrees(school.alternative.core) && survey.workerOwnership) {
      probe(school.probe[0]);
      add('cooperative', { topic: 'ownership', refs: school.alternative.declined });
    }
    if (!agrees(school.core)) continue;
    if (school.probe) probe(school.probe[0]);
    if (school.distinction) probe(school.distinction[0]);
    if (school.reason) {
      const { topic } = school.reason;
      add(topic, { topic, start: 'reason', refs: [topic + '.1'] });
    }
    if (school.requires) {
      const topic = byCase.get(school.requires).topic;
      add(school.requires, { topic, refs: [school.requires] });
    }
  }
  const power = rows.filter(r => r.card.id === 'power');
  if (!directions.get('power') && power.some(r => ['noCentral', 'communes', 'contracts'].includes(r.answer.value))) {
    add('selfRule', { topic: 'power', start: 'selfRule', refs: [] });
  }
  return [...active.values()];
}

function questions(plan, survey, stored) {
  const { id, topic, refs, start } = plan;
  const items = [];
  function ask(prompt) {
    const choice = stored?.[items.length];
    const selected = typeof choice === 'string' && Object.hasOwn(prompt.options, choice) ? choice : null;
    items.push({ ...prompt, choice: selected });
    return selected;
  }
  for (const [index, ref] of refs.entries()) {
    const choice = ask(casePrompt(byCase.get(ref)));
    if (!choice) return items;
    survey.answers[ref] = { choice, note: '' };
    if (start === 'minimum' && index === 1 && choice === 'no') {
      const rate = ask({
        kind: 'rate', question: '你希望怎样调整这项遗产税？',
        options: { lower: '降低税率或取消遗产税', higher: '提高税率', different: '另有主张', unsure: '我拿不准' },
      });
      if (rate !== 'lower') return items;
      continue;
    }
    const rule = probes[start];
    if (rule && choice !== rule.choices[index] && !(index === 1 && rule.allowUncertain && choice === 'unsure')) return items;
    if ((start === 'reason' || id === 'cooperative') && choice !== 'no') return items;
  }
  if (!start) return items;
  const round = { topic, start, refs, trail: [] };
  const limit = start === 'selfRule' ? 5 : start === 'reason' ? (topic === 'climate' ? 3 : 2)
    : ['ownership', 'resistance'].includes(start) ? 2 : 1;
  while (round.trail.length < limit) {
    const prompt = promptAt(round, survey);
    if (!prompt) break;
    const choice = ask(prompt);
    if (!choice) break;
    round.trail.push({ kind: prompt.kind, choice, note: '' });
    survey.rounds[topic] = round;
    if (start === 'selfRule' && !['consent', 'voluntary', 'yes', 'temporary'].includes(choice)
      && !(prompt.kind === 'cooperation' && choice === 'no')) break;
    if (start === 'resistance' && choice !== 'yes') break;
    if (start === 'ownership' && choice !== 'yes') break;
    if (start === 'reason' && prompt.kind === 'reason' && !['principle', 'outcome', 'both'].includes(choice)) break;
    if (start === 'reason' && topic === 'climate' && prompt.kind !== 'reason' && choice !== 'yes') break;
  }
  return items;
}

export function specialQuestions(survey, rows, stored) {
  survey.expertPanel = rows.some(({ card, answer }) => card.id === 'power' && answer.value === 'panel');
  survey.workerOwnership = rows.some(({ card, answer }) =>
    card.id === 'ownership' && answer.text === '归本企业职工共同所有');
  const groups = [];
  for (const plan of plans(survey, rows)) {
    if (plan.id === 'cooperative' && survey.rounds.labour?.trail.at(-1)?.choice !== 'required') continue;
    if (plan.id === 'power.3' && (survey.answers['power.1']?.choice !== 'yes' || survey.answers['power.2']?.choice !== 'no')) continue;
    const items = questions(plan, survey, stored[plan.id]);
    const title = plan.id === 'selfRule' ? '自愿结社与共同决策' : probes[plan.start]?.subject ||
      (plan.id === 'power.3' ? '专家委员会与市长留任' : byTopic.get(plan.topic).title);
    groups.push({ id: plan.id, title, items });
  }
  return groups;
}

export function specialAnswers(groups) {
  return Object.fromEntries(groups.map(({ id, items }) => [id, items.map(item => item.choice).filter(Boolean)])
    .filter(([, choices]) => choices.length));
}
