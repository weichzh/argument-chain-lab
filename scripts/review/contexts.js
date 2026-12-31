import { replies, schedule } from '../../src/lib/adaptive/engine.js';
import { prerequisites } from '../../src/lib/adaptive/prerequisites.js';
import { topics } from '../../src/lib/surveyBank.js';

export function pendingQuestion(plan, id) {
  return plan.queue.find(question => question.id === id && question.kind !== 'special');
}

export function answer(answers, question, reply, note) {
  return { ...answers, [question.key]: { reply, note } };
}

function routesFor(id) {
  const seen = new Set();
  const routes = [];
  function visit(answers) {
    const plan = schedule(answers);
    const question = pendingQuestion(plan, id);
    const why = plan.skipped.find(item => item.id === id)?.why;
    const key = question ? question.key + ':' + plan.gates.central : why;
    if (key && !seen.has(key)) {
      seen.add(key);
      routes.push({ answers, prior: plan.rows });
    }
    if (why || id === 'power') return;
    const needs = prerequisites(id, plan.gates.central);
    const missing = needs?.find(({ group }) => !plan.gates[group]);
    if (!missing) return;
    const gate = plan.queue.find(q => q.kind === 'gate' && q.group === missing.group);
    if (!gate) return;
    for (const reply of Object.keys(replies)) visit(answer(answers, gate, reply, ''));
  }
  const central = schedule({}).current;
  if (id === 'power') visit({});
  else for (const reply of ['yes', 'no']) visit(answer({}, central, reply, ''));
  return routes;
}

export const contexts = new Map(topics.map(({ id }) => [id, routesFor(id)]));

export function describePrior({ statement, reply }) {
  return replies[reply] + ' · ' + statement;
}
