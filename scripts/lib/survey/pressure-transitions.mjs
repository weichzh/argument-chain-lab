import assert from 'node:assert/strict';
import { byCase, byTopic, links } from '../../../src/lib/surveyBank.js';
import { probes } from '../../../src/lib/surveyProbes.js';
import { consentTopics } from '../../../src/data/survey/routing.js';

const stops = (...choices) => Object.fromEntries(choices.map(choice => [choice, null]));
const fixed = {
  scope: stops('personal', 'permission', 'required', 'open'),
  remaining: stops('rule', 'other', 'otherRule', 'open'),
  authority: { plural: 'comparison', ...stops('right', 'outcome', 'open') },
  association: { voluntary: 'cooperation', ...stops('limited', 'delegates', 'specific', 'open') },
  production: stops('commons', 'private', 'diverse', 'reject', 'open'),
  motive: stops('nonviolence', 'risk', 'personal', 'neitherMotive', 'open'),
};

function decisionStep(answers, round, kind, choice) {
  if (kind === 'cooperation') return choice === 'yes' ? 'production' : null;
  if (kind === 'resistance' && choice === 'yes') return 'motive';
  if (kind in probes) {
    const probe = probes[kind];
    const origin = answers[round.refs[probe.compare ?? 0]].choice;
    return probe.condition && choice !== origin ? 'difference' : 'scope';
  }
  const source = answers[round.refs[0]].choice;
  if (source === 'unsure') return 'scope';
  if (source !== choice) return 'difference';
  return kind === 'effect' ? 'remaining' : 'scope';
}

function expectedChoices(answers, round, kind) {
  if (fixed[kind]) return fixed[kind];
  if (kind in probes || ['fact', 'cost', 'effect', 'role', 'cooperation'].includes(kind)) {
    const yes = decisionStep(answers, round, kind, 'yes');
    const no = decisionStep(answers, round, kind, 'no');
    return kind === 'fact' ? { yes, no, ...stops('unsure', 'different', 'reject') }
      : { yes, no, unsure: 'unclear', reject: null };
  }
  const { start, trail, refs } = round;
  const topic = byTopic.get(round.topic);
  const item = byCase.get(refs[0]);
  const first = item.index === 0;
  const consent = !trail.length && consentTopics.has(topic.id) ? { consent: 'association' } : {};
  if (kind === 'critique') {
    return { qualify: 'boundary', ...stops('concept', 'inference', 'open'), ...(refs.length > 1 && stops('different')) };
  }
  if (kind === 'unclear') {
    const facts = start !== 'unclear' || !first || trail.length ? 'boundary' : round.legacyFact ? 'fact' : 'missing';
    return { facts, plural: 'comparison', ...consent, ...stops('reject', 'undecided', 'open') };
  }
  if (kind === 'missing') {
    const facts = Object.keys(topic.missing).map(key => [key, 'fact']);
    return { ...Object.fromEntries(facts), ...stops('different', 'open') };
  }
  if (kind === 'parallel' || kind === 'difference') {
    const authority = refs.every(id => answers[id].choice === 'no') ? consent : {};
    const options = trail.length ? stops('condition') : { relevant: 'boundary', incomparable: null, independent: null, ...authority };
    return { ...options, explore: 'shared', ...stops('exception', 'revise', 'reject', 'open') };
  }
  if (kind === 'shared') {
    const guides = first && start === 'difference' && trail.length === 1 ? 'role' : null;
    return { guides, ...stops('explains', 'independent', 'reject', 'open') };
  }
  if (kind === 'comparison') {
    const priorities = trail.at(-1).kind === 'authority' ? stops('decision', 'policy') : stops('stronger');
    return { ...priorities, explore: 'shared', ...stops('equal', 'incomparable', 'open') };
  }
  if (kind === 'reason') {
    const side = (item.side === 'a') === (answers[item.id].choice === 'yes') ? 'a' : 'b';
    const options = { outcome: 'effect', principle: 'cost', both: 'cost', neither: 'boundary', open: null };
    for (const key of ['alternative', 'technical']) if (topic.stress[side][key]) options[key] = 'effect';
    return options;
  }
  const link = start === 'conflict' && links.find(entry => entry.pair.every((id, i) => refs[i] === id));
  if (kind === 'boundary') {
    const count = trail.some(row => row.kind === 'cooperation') ? 2 : (link || probes[start] || topic).criteria.length;
    const extra = trail.at(-1)?.choice === 'relevant' && topic.caseCriteria
      ? topic.caseCriteria.filter(rule => rule.anyOf.some(id => refs.includes(id))).length : 0;
    const criteria = ['first', 'second', 'factor', 'additional'].slice(0, count + extra);
    if (trail.at(-2)?.kind === 'cost') criteria.push('impact', 'avoid');
    return stops(...criteria, 'different', 'keep');
  }
  if (kind === 'conflict' || kind === 'swap') {
    const next = choice => {
      if (kind === 'conflict' && link.swap) return 'swap';
      if (kind === 'swap' && choice !== trail[0].choice) return 'difference';
      return link.authority ? 'authority' : 'comparison';
    };
    return { a: next('a'), b: next('b'), unsure: 'unclear', reject: null, ...(link.authority && { consent: 'association' }) };
  }
  assert.fail('追问类型缺少流程规则 ' + kind);
}

export function verifyChoices(answers, round, prompt) {
  const choices = expectedChoices(answers, round, prompt.kind);
  assert.deepEqual(Object.keys(prompt.options).sort(), Object.keys(choices).sort(), prompt.id);
  return { ...choices, ...stops('own', 'skip') };
}

export function checkEdge(choices, prompt, choice, next) {
  assert.equal(next?.kind ?? null, choices[choice], prompt.id + '/' + choice);
  if (prompt.kind !== 'missing' || choices[choice] !== 'fact') return;
  const topic = byTopic.get(prompt.topic);
  const [label, scene] = topic.missing[choice];
  assert.equal(prompt.options[choice], label);
  assert.equal(next.scene, scene);
  assert(next.question.includes(topic.action));
}
