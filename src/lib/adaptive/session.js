import { edition, replies, schedule } from './engine.js';

export function emptySession() {
  return { edition, answers: {}, draft: '', report: false, extended: false, roundStart: 0 };
}

const validNote = note => typeof note === 'string' && note.length <= 360;
const validReply = reply => typeof reply === 'string' && Object.hasOwn(replies, reply);

export function hasReport(session) {
  return session?.edition === edition && session.report === true && Object.keys(session.answers).length > 0;
}

export function restoreSession(saved) {
  if (saved?.edition !== edition) return null;
  const { answers, draft, report, extended, roundStart } = saved;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers) || !validNote(draft)) return null;
  if (typeof report !== 'boolean' || typeof extended !== 'boolean' || !Number.isInteger(roundStart)) return null;
  const entries = Object.entries(answers);
  if (entries.length > 512 || roundStart < 0 || roundStart > entries.length || (report && !entries.length)) return null;
  const clean = emptySession();
  for (const [key, value] of entries) {
    if (!validReply(value?.reply) || !validNote(value.note) || !key.includes('/')) return null;
    clean.answers[key] = { reply: value.reply, note: value.note };
  }
  const plan = schedule(clean.answers);
  if (plan.rows.length !== entries.length || (report && !extended && !plan.firstComplete)) return null;
  return { ...clean, draft, report: report || !plan.current, extended, roundStart };
}

export function resume(session) {
  const { current, firstComplete, rows } = schedule(session.answers);
  if (!current) return session;
  return { ...session, report: false, extended: firstComplete || session.extended, roundStart: rows.length };
}

function stopHere(session, plan) {
  if (!plan.current) return true;
  if (!session.extended) return plan.firstComplete;
  if (!plan.firstComplete || plan.rows.length - session.roundStart < 8) return false;
  return ['gate', 'detail'].includes(plan.current.kind)
    || (plan.current.kind === 'position' && plan.current.id !== plan.rows.at(-1).id);
}

export function submit(session, reply) {
  const question = schedule(session.answers).current;
  if (!question || session.report || !validReply(reply) || !validNote(session.draft)) throw Error('答题记录无效。');
  const answers = { ...session.answers, [question.key]: { reply, note: session.draft } };
  return { ...session, answers, draft: '', report: stopHere(session, schedule(answers)) };
}

function revise(session, key, entry) {
  const { answers, extended, roundStart, draft } = session;
  if (!Object.hasOwn(answers, key)) throw Error('找不到原答。');
  const changed = { ...answers };
  if (entry) changed[key] = entry;
  else delete changed[key];
  const before = schedule(answers);
  const after = schedule(changed);
  const retained = Object.fromEntries(after.rows.map(row => [row.key, changed[row.key]]));
  const active = schedule(retained);
  const count = active.rows.length;
  return {
    ...session, answers: retained, report: !active.current || Boolean(entry && session.report && active.firstComplete),
    draft: before.current?.key === active.current?.key ? draft : '',
    extended: extended && active.firstComplete, roundStart: Math.min(roundStart, count),
  };
}

export function change(session, key, reply, note) {
  if (!validReply(reply) || !validNote(note)) throw Error('回答格式无效。');
  if (session.answers[key]?.reply === reply) {
    return { ...session, answers: { ...session.answers, [key]: { reply, note } } };
  }
  return revise(session, key, { reply, note });
}

export function undo(session) {
  const last = schedule(session.answers).rows.at(-1);
  if (!last) return session;
  const revised = revise(session, last.key, null);
  if (schedule(revised.answers).current?.key !== last.key) return session;
  return { ...revised, draft: last.note };
}
