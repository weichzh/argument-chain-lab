import assert from 'node:assert/strict';
import { schedule } from '../../src/lib/adaptive/engine.js';
import { emptySession, submit, resume } from '../../src/lib/adaptive/session.js';

function government(role, question) {
  const { authority, recall } = role.institutions || {};
  if (question.group === 'authority') return authority && question.option === authority;
  if (!recall) return;
  if (question.option === 'vote') return ['A', 'D'].includes(recall);
  if (question.option === 'petition') return recall === 'D';
  if (question.option === 'review') return recall === 'C';
}

export function intent(role, question) {
  const { kind, id, option, group, index } = question;
  const position = role.positions[id];
  if (kind === 'institution') return government(role, question);
  if (group === 'transit') return role.transit && role.transit === option;
  if (kind === 'gate') {
    if (group === 'central') return role.positions.power ? ['a', 'b'].includes(role.positions.power) : true;
    if (!role.gates) return true;
    return role.gates[group] === 'yes';
  }
  if (kind === 'position') return position && position === option;
  if (kind === 'check') return !role.exceptions?.includes(id);
  if (kind !== 'special') return;
  const choice = role.special?.[group]?.[index];
  if (!choice || ['unsure', 'open'].includes(choice)) return;
  if (choice === 'both') return ['outcome', 'principle'].includes(option);
  return choice === (option || 'yes');
}

export function replyFor(role, question) {
  const response = intent(role, question);
  return response === undefined ? 'unsure' : response ? 'yes' : 'no';
}

export function replayAdaptive(role, { first = false, note = '', respond = replyFor } = {}) {
  let session = emptySession();
  session.draft = note;
  for (let i = 0; i < 512; i++) {
    const { current } = schedule(session.answers);
    if (!current || (first && session.report)) return session;
    if (session.report) session = resume(session);
    const choice = respond(role, current);
    assert.ok(current.statement && current.key && choice, JSON.stringify(current));
    session = submit(session, choice);
  }
  assert.fail('问题链未结束 ' + role.name);
}
