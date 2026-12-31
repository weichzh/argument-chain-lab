import { byCase, byTopic } from '../surveyBank.js';
import { probes } from '../surveyProbes.js';
import { casePrompt, promptAt } from '../surveyPrompts.js';
import { probeVotes } from './probeVotes.js';
import { direction } from './topics.js';
import { schools } from '../../data/surveySchools.js';
import { fieldReferences } from '../../data/fieldReferences.js';

const templates = [...schools, ...fieldReferences];

function plans(survey, state) {
  const agrees = core => Object.entries(core).every(([id, side]) =>
    state.checks[id] === 'yes' && direction(state.positions[id]) === side);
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
  if (state.positions.power === 'local') {
    add('selfRule', { topic: 'power', start: 'selfRule', refs: [] });
  }
  return [...active.values()];
}

function questions(plan, survey, state, vote) {
  const { id, topic, refs, start } = plan;
  const items = [];
  function ask(prompt) {
    const choice = probeVotes(vote, plan, prompt, items.map(item => item.choice), state);
    if (choice) (state.special[id] ??= []).push(choice);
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

export function askSpecial(survey, state, vote) {
  survey.expertPanel = state.positions.power === 'b' && state.institutions.authority === 'C';
  survey.workerOwnership = state.positions.ownership === 'workers';
  for (const plan of plans(survey, state)) {
    if (plan.id === 'cooperative' && survey.rounds.labour?.trail.at(-1)?.choice !== 'required') continue;
    if (plan.id === 'power.3' && (survey.answers['power.1']?.choice !== 'yes' || survey.answers['power.2']?.choice !== 'no')) continue;
    if (plan.topic === 'power' && state.positions.power === 'b' && !state.institutions.authority) continue;
    questions(plan, survey, state, vote);
  }
}
