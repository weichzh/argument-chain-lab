import assert from 'node:assert/strict';
import { schedule } from '../../src/lib/adaptive/engine.js';
import { emptySession, submit } from '../../src/lib/adaptive/session.js';

export function replayAdaptive(role) {
  let state = emptySession();
  for (;;) {
    const { batch, done } = schedule(state.answers);
    if (done) break;
    for (const card of batch) {
      const token = role.answers[card.id]?.split(' ')[card.stage];
      assert.ok(token, role.name + ' 缺少 ' + card.id);
      state.drafts[card.id] = { key: token.replace(/\+$/, ''), more: token.endsWith('+'), note: '' };
    }
    state = submit(state, batch);
  }
  const actual = Object.fromEntries(Object.entries(state.answers).map(([id, items]) =>
    [id, items.map(item => item.symbol + (item.more ? '+' : '')).join(' ')]));
  assert.deepEqual(actual, role.answers);
  const { checks, endorsements, special } = role;
  return { ...state, checks, endorsements, special };
}
