import { checkTopic } from './positions.js';
import { scoreAdaptive } from './scoring.js';
import { specialAnswers } from './special.js';
import { addChoice, allowed, edition, questionAt, revise, schedule, selection, signature, submitBatch, topics } from './engine.js';

export const emptySession = () => ({ edition, answers: {}, drafts: {}, notes: {} });
export const keyFor = card => card.id + ':' + card.stage;
export const draftFor = (session, card) => session.drafts[card.id] || { key: '', more: false, note: '' };

export function pick(card, draft, key) {
  if (!card.combo?.keys.includes(key)) return { ...draft, key, more: false };
  const selected = [...draft.key].filter(k => card.combo.keys.includes(k));
  const keys = selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key];
  return { ...draft, key: keys.sort().join(''), more: false };
}

export function rowsFor(session) {
  return topics.flatMap(({ id }) => (session.answers[id] || []).map((answer, stage) => {
    const { card, prev } = questionAt(session.answers, id, stage);
    return { card, prev, answer, note: session.notes[keyFor(card)] || '' };
  }));
}

function choice(history, card, draft) {
  if (!allowed(card).includes(draft.key)) throw Error('请选择有效的回答');
  return selection(history, card, draft.key, draft.more);
}

export function retainApplicable(session) {
  if (!session.special && !session.checks && !session.endorsements) return session;
  const score = scoreAdaptive(rowsFor(session), session.checks, session.endorsements, session.special);
  const retained = { ...session };
  if (session.checks) {
    const prompts = score.sources.flatMap(item => [item.position, item.check]);
    retained.checks = Object.fromEntries(prompts
      .filter(prompt => prompt?.choice && Object.hasOwn(prompt.options, prompt.choice))
      .map(prompt => [prompt.key, prompt.choice]));
  }
  if (session.endorsements) {
    retained.endorsements = Object.fromEntries(score.sources
      .filter(item => item.endorsement?.accepted).map(item => [item.id, item.side]));
  }
  if (session.special) retained.special = specialAnswers(score.special);
  return retained;
}

export function submit(session, batch) {
  const notes = { ...session.notes };
  const picks = batch.map(card => {
    const draft = draftFor(session, card);
    notes[keyFor(card)] = draft.note.trim();
    return choice(session.answers, card, draft);
  });
  return retainApplicable({ ...session, answers: submitBatch(session.answers, batch, picks), drafts: {}, notes });
}

export function change(session, row, draft) {
  const { card, prev, answer } = row;
  const [key, more] = choice(prev, card, draft);
  const notes = { ...session.notes, [keyFor(card)]: draft.note.trim() };
  if (key === answer.symbol && more === answer.more) return { ...session, notes };
  const answers = revise(session.answers, card.id, card.stage, key, more);
  for (const name of Object.keys(notes)) {
    const [id, index] = name.split(':');
    if (!answers[id]?.[index]) delete notes[name];
  }
  const drafts = {};
  const before = schedule(session.answers).batch;
  for (const next of schedule(answers).batch) {
    const old = before.find(c => c.id === next.id);
    if (old && session.drafts[next.id] && signature([old]) === signature([next])) {
      drafts[next.id] = session.drafts[next.id];
    }
  }
  const retained = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => {
    const id = checkTopic(key);
    return id !== card.id && answers[id] && JSON.stringify(session.answers[id]) === JSON.stringify(answers[id]);
  }));
  return retainApplicable({ ...session, answers, notes, drafts, checks: retained(session.checks), endorsements: retained(session.endorsements) });
}

export function restoreSession(saved) {
  if (saved?.edition !== edition) return null;
  try {
    if (Object.keys(saved.answers).some(id => !topics.some(topic => topic.id === id))) return null;
    const session = emptySession();
    if (saved.endorsements) session.endorsements = Object.fromEntries(Object.entries(saved.endorsements).filter(([id, key]) =>
      Object.hasOwn(saved.answers, id) && ['a', 'b'].includes(key)));
    if (saved.checks) session.checks = Object.fromEntries(Object.entries(saved.checks).filter(([id, key]) =>
      Object.hasOwn(saved.answers, checkTopic(id)) && ['a', 'b', 'different', 'unsure'].includes(key)));
    for (const { card, answer, note } of rowsFor(saved)) {
      const draft = { key: answer.symbol, more: answer.more };
      const pair = choice(session.answers, card, draft);
      session.answers = addChoice(session.answers, card, ...pair);
      if (JSON.stringify(session.answers[card.id].at(-1)) !== JSON.stringify(answer)) return null;
      if (typeof note !== 'string') return null;
      session.notes[keyFor(card)] = note;
    }
    const { rows, batch } = schedule(session.answers);
    if (rows.some(r => session.answers[r.id] && ['wait', 'skip'].includes(r.state))) return null;
    for (const card of batch) {
      const draft = saved.drafts[card.id];
      if (!draft || typeof draft.note !== 'string' || typeof draft.key !== 'string') continue;
      if (typeof draft.more !== 'boolean') continue;
      const partial = card.combo && [...draft.key].every(k => card.combo.keys.includes(k));
      if (!draft.key || partial || allowed(card).includes(draft.key)) session.drafts[card.id] = draft;
    }
    if (saved.special && typeof saved.special === 'object') {
      session.special = Object.fromEntries(Object.entries(saved.special).filter(([, choices]) =>
        Array.isArray(choices) && choices.every(choice => typeof choice === 'string')));
    }
    return retainApplicable(session);
  } catch {
    return null;
  }
}
