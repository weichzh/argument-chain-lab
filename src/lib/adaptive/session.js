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

export const extensionSize = 8;

function stopHere(session, plan) {
  if (!plan.current) return true;
  if (!session.extended) return plan.firstComplete;
  if (!plan.firstComplete || plan.rows.length - session.roundStart < extensionSize) return false;
  return ['gate', 'detail'].includes(plan.current.kind)
    || (plan.current.kind === 'position' && plan.current.id !== plan.rows.at(-1).id);
}

function applicableAnswers(changed) {
  const { rows } = schedule(changed);
  if (rows.length === Object.keys(changed).length) return changed;
  return Object.fromEntries(rows.map(row => [row.key, changed[row.key]]));
}

export function submit(session, reply) {
  const question = schedule(session.answers).current;
  if (!question || session.report || !validReply(reply) || !validNote(session.draft)) throw Error('答题记录无效。');
  const answers = applicableAnswers({ ...session.answers, [question.key]: { reply, note: session.draft } });
  const active = schedule(answers);
  const next = { ...session, answers, draft: '', roundStart: Math.min(session.roundStart, active.rows.length) };
  return { ...next, report: stopHere(next, active) };
}

function reconcile(session, changed) {
  const { answers, extended, roundStart, draft } = session;
  const before = schedule(answers);
  const retained = applicableAnswers(changed);
  const active = schedule(retained);
  const count = active.rows.length;
  return {
    ...session, answers: retained, report: !active.current || (session.report && active.firstComplete),
    draft: before.current?.key === active.current?.key ? draft : '',
    extended: extended && active.firstComplete, roundStart: Math.min(roundStart, count),
  };
}

export function change(session, key, reply, note) {
  if (!validReply(reply) || !validNote(note)) throw Error('回答格式无效。');
  if (!Object.hasOwn(session.answers, key)) throw Error('找不到原答。');
  if (session.answers[key]?.reply === reply) {
    return { ...session, answers: { ...session.answers, [key]: { reply, note } } };
  }
  return reconcile(session, { ...session.answers, [key]: { reply, note } });
}

export function reviewQuestions(plan) {
  const started = new Set(plan.rows.map(row => row.id));
  return [...plan.rows, ...plan.queue.filter(row => row.kind === 'special' || started.has(row.id))];
}

export function canWithdraw(row) {
  return row.reply && ['check', 'special', 'detail'].includes(row.kind);
}

export function reviewAnswer(session, key, reply) {
  const plan = schedule(session.answers);
  const row = reviewQuestions(plan).find(item => item.key === key);
  if (!row || row.kind === 'gate') throw Error('这道题不适用于当前核对。');
  const changed = { ...session.answers };
  if (reply === null) {
    if (!canWithdraw(row)) throw Error('无法撤销这项核对。');
    delete changed[key];
  } else {
    if (!validReply(reply)) throw Error('回答格式无效。');
    const note = row.note ?? (plan.current?.key === key ? session.draft : '');
    changed[key] = { reply, note };
  }
  const revised = reconcile(session, changed);
  const active = schedule(revised.answers);
  if (reply === null && active.current?.key === key) revised.draft = row.note;
  if (!session.extended && active.firstComplete) revised.report = true;
  return revised;
}

export function undo(session) {
  const last = schedule(session.answers).rows.at(-1);
  if (!last) return session;
  const changed = { ...session.answers };
  delete changed[last.key];
  const revised = reconcile(session, changed);
  if (schedule(revised.answers).current?.key !== last.key) return session;
  return { ...revised, draft: last.note };
}
