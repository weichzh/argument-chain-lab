import { byTopic } from '../surveyBank.js';
import { newSurvey } from '../surveyRecords.js';
import { clarificationKey, startClarification } from '../surveyClarification.js';
import { promptAt } from '../surveyPrompts.js';
import { government, localAuthority } from './government.js';
import { direction, questionsFor } from './topics.js';
import { askSpecial } from './special.js';
import { measure } from './positions.js';

export const edition = 9;
export { replies } from './ballot.js';

const agendaCache = new WeakMap();

function focus({ positions, special, gates }) {
  const { power, income, labour } = positions;
  if (!power || ['local', 'none', 'temporary'].includes(power)) return ['power'];
  if (power === 'unsure') return ['power', 'local', 'press', 'information', 'culture'];
  if (power === 'b') return ['power', 'speech'];
  const base = ['power', 'speech', 'income'];
  if (income === 'b') return [...base, 'market', 'privacy'];
  if (income !== 'a') return [...base, 'culture', 'climate'];
  const work = [...base, 'labour'];
  if (!labour && gates.employment !== 'unsure') return work;
  if (!['a', 'floor'].includes(labour)) return [...work, 'market', 'welfare'];
  const benefits = [...work, 'welfare', 'workplace'];
  const ownership = labour === 'a' || special.workerControl?.[0] === 'yes';
  return ownership ? [...benefits, 'ownership'] : benefits;
}

function priority(state, queue) {
  const { positions, special } = state;
  const first = focus(state);
  const voluntary = special.selfRule?.[1] === 'voluntary' && !special.selfRule.includes('permanent');
  const primary = q => {
    if (q.kind === 'special') return true;
    if (q.kind === 'institution') return !voluntary;
    return q.kind !== 'detail' && first.includes(q.id);
  };
  const core = queue.filter(primary);
  const more = positions.power === 'b' ? ['culture', 'migration', 'world', 'trade', 'planning']
    : positions.labour === 'floor' ? ['culture', 'religion', 'universal'] : [];
  const order = [...new Set([...first, 'income', ...more, 'market', 'culture', 'religion', 'universal',
    'court', 'assembly', 'migration', 'world', 'climate', 'ecosystem', ...byTopic.keys()])];
  const rank = q => {
    if (q.kind === 'detail' && q.group !== 'transit' && state.checks[q.id] === 'yes') return order.length + order.indexOf(q.id);
    if (q.kind === 'special') return q.id === 'power' && q.group !== 'selfRule' ? 1 : -1;
    return order.indexOf(q.id);
  };
  const pool = core.length ? core : queue;
  const current = pool.reduce((best, q) => !best || rank(q) < rank(best) ? q : best, null);
  return { current, pendingCore: core.length, firstComplete: !core.length };
}

function scoreInputs(state) {
  const survey = { ...newSurvey(), adaptive: true, adaptiveItems: new Map() };
  for (const [id, choice] of Object.entries(state.positions)) {
    const side = direction(choice);
    const check = state.checks[id];
    if (!side || !check || check === 'unsure') continue;
    const topic = byTopic.get(id);
    const main = measure(id, state);
    if (main !== topic.main) survey.adaptiveItems.set(id, main);
    survey.initialIds.push(main.id);
    survey.answers[main.id] = { choice: side, note: '' };
    const round = startClarification(survey, topic);
    const prompt = promptAt(round, survey);
    round.trail.push({ kind: prompt.kind, promptId: prompt.id, choice: check === 'yes' ? side : 'different', note: '' });
    survey.rounds[clarificationKey(id)] = round;
  }
  return survey;
}

export function schedule(answers) {
  const previous = agendaCache.get(answers);
  if (previous) return previous;
  const active = new Map();
  const queue = [];
  const state = { gates: {}, positions: {}, checks: {}, institutions: {}, special: {}, skipped: [] };
  function ask(question) {
    const { key } = question;
    if (!Object.hasOwn(answers, key)) {
      queue.push(question);
      return null;
    }
    const { reply, note } = answers[key];
    active.set(key, { ...question, reply, note });
    return reply;
  }
  government(ask, state);
  if (state.gates.central) {
    for (const id of byTopic.keys()) {
      if (id !== 'power') questionsFor(ask, state, id);
    }
  }
  const survey = scoreInputs(state);
  askSpecial(survey, state, ask);
  localAuthority(ask, state);
  const rows = Object.keys(answers).map(key => active.get(key)).filter(Boolean);
  const agenda = { ...state, survey, rows, queue, ...priority(state, queue) };
  agendaCache.set(answers, agenda);
  return agenda;
}
