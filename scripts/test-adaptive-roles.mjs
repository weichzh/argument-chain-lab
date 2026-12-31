import assert from 'node:assert/strict';
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import roles from '../tests/fixtures/adaptive-roles.json' with { type: 'json' };
import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, restoreSession, rowsFor } from '../src/lib/adaptive/session.js';

const scored = s => scoreAdaptive(rowsFor(s), s.checks, s.endorsements, s.special);

function verifyRetained(state, result) {
  const active = result.sources.flatMap(item => [item.check?.key, item.position?.key]);
  for (const key of Object.keys(state.checks)) assert.ok(active.includes(key), key);
  for (const key of Object.keys(state.endorsements)) {
    assert.ok(result.sources.some(item => item.id === key && item.endorsement?.accepted), key);
  }
}

for (const role of roles) {
  const state = replayAdaptive(role);
  assert.deepEqual(restoreSession(state), state, role.name);
  const result = scored(state);
  assert.equal(result.match, role.match, role.name);
  assert.equal(result.overall, role.overall, role.name);
  const verified = result.verified.map(r => r.name);
  for (const expected of role.include) assert.ok(verified.includes(expected), role.name + ' 缺少 ' + expected);
  for (const other of role.exclude) assert.ok(![result.match, result.overall, ...verified, ...result.fields.map(f => f.name)].includes(other), other);
  for (const ref of result.verified) {
    assert.ok(ref.core.every(id => result.sources.some(item => item.id === id && item.confirmed)));
    assert.ok(!result.references.some(item => item.name === ref.name));
  }
  verifyRetained(state, result);
  const power = rowsFor(state).find(row => row.card.id === 'power');
  for (const key of ['A', 'B', 'C', 'M']) {
    if (key === power.answer.symbol) continue;
    const edited = change(state, power, { key, more: false, note: '' });
    verifyRetained(edited, scored(edited));
    assert.deepEqual(restoreSession(edited), edited);
  }
  if (role.match === '民主社会主义') {
    const pending = scored({ ...state, special: {} });
    assert.ok(!pending.verified.some(r => ['民主社会主义', '社会民主主义'].includes(r.name)));
  }
  if (state.special.minimum) {
    const choices = state.special.minimum;
    const pending = scored({ ...state, special: { ...state.special, minimum: choices.slice(0, -1) } });
    assert.equal(pending.overall, null);
    assert.ok(!pending.verified.some(r => ['古典自由主义', '自由意志主义'].includes(r.name)));
    const switched = [...choices.slice(0, -1), choices.at(-1) === 'yes' ? 'no' : 'yes'];
    const other = scored({ ...state, special: { ...state.special, minimum: switched } });
    assert.notEqual(other.match, role.match);
    assert.ok(!other.verified.some(r => r.name === role.match));
    const market = rowsFor(state).find(row => row.card.id === 'market');
    const edited = change(state, market, { key: 'S', more: false, note: '' });
    assert.equal(edited.checks['market:context'], undefined);
    assert.equal(edited.checks['market:policy'], undefined);
    assert.equal(edited.special.minimum, undefined);
    assert.notEqual(scored(edited).overall, role.match);
  }
  if (state.special.selfRule) {
    for (const item of result.sources) {
      assert.doesNotMatch(JSON.stringify([item.check, item.endorsement, item.position]), /政府|议会|议员|法院/);
    }
    const cleared = restoreSession({ ...state, special: { selfRule: ['authority', ...state.special.selfRule.slice(1)] } });
    assert.deepEqual(cleared.special.selfRule, ['authority']);
    assert.notEqual(scored(cleared).match, role.match);
  }
  if (state.special['power.3']) {
    assert.doesNotMatch(JSON.stringify(result), /议会/);
    const removed = scored({ ...state, special: { mandate: state.special.mandate } });
    assert.ok(!removed.verified.some(r => r.name === '技术官僚主义'));
  }
}
console.log('完整角色答卷回放通过，共 ' + roles.length + ' 份');
