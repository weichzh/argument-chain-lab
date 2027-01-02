import assert from 'node:assert/strict';
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import roles from '../tests/fixtures/adaptive-roles.json' with { type: 'json' };
import governments from '../tests/fixtures/government.json' with { type: 'json' };
import { evaluateAdaptive } from '../src/lib/adaptive/scoring.js';
import { schedule } from '../src/lib/adaptive/engine.js';
import { change, restoreSession } from '../src/lib/adaptive/session.js';
import { decodeReport, encodeReport, headlineParts, publicReport } from '../src/lib/reportSnapshot.js';

const scored = session => evaluateAdaptive(session.answers).score;
const early = [];
for (const role of roles) {
  const first = replayAdaptive(role, { first: true });
  const total = Object.keys(first.answers).length;
  early.push(total);
  assert.ok(first.report && total <= 24, role.name);
  assert.equal(scored(first).match, role.match, role.name);
  const state = replayAdaptive(role);
  const { rows, current, gates, institutions } = schedule(state.answers);
  const result = scored(state);
  assert.equal(current, null);
  assert.equal(institutions.transit, role.transit, role.name);
  const bus = rows.find(row => row.group === 'transit');
  const changedMarket = change(state, 'market/position/a', 'unsure', '');
  assert.equal(schedule(changedMarket.answers).institutions.transit, role.transit);
  const changedBus = change(state, bus.key, 'unsure', '');
  assert.deepEqual(scored(changedBus), result, role.name + ' 公交选择不改变一般市场评分');
  assert.deepEqual(restoreSession(state), state, role.name);
  assert.equal(result.match, role.match, role.name);
  assert.equal(result.overall, role.overall, role.name);
  assert.deepEqual(result.fields.map(field => field.name || null), role.fields, role.name);
  assert.deepEqual(result.verified.map(r => [r.name, r.core.join(' '), r.supports.join(' '), r.reservations.join(' ')]),
    role.references, role.name);
  for (const survey of [state, first]) {
    const main = publicReport(survey);
    assert.deepEqual(decodeReport(encodeReport(main)), main);
    assert.ok(main.idea && main.fields.length === 6 && main.chart.length === 12);
    assert.equal(headlineParts(main.headline).name, scored(survey).overall || role.match, role.name);
  }
  const verified = result.verified.map(r => r.name);
  for (const expected of role.include) assert.ok(verified.includes(expected), role.name + ' 缺少 ' + expected);
  for (const other of role.exclude) assert.ok(![result.match, result.overall, ...verified, ...result.fields.map(f => f.name)].includes(other), other);
  for (const ref of result.verified) {
    assert.ok(ref.core.every(id => result.sources.some(item => item.id === id && item.confirmed)));
  }
  if (gates.central === 'no' || (gates.parliament === 'no' && gates.city === 'no')) {
    const texts = rows.filter(r => r.kind !== 'gate').map(r => [r.statement, r.scene].join(' '));
    assert.doesNotMatch(texts.join(' '), /议会|议员/);
  }
  if (role.special.minimum) {
    const follow = rows.find(row => row.type === 'minimum');
    const opposite = change(state, follow.key, follow.reply === 'yes' ? 'no' : 'yes', '');
    assert.notEqual(scored(opposite).match, role.match);
    const edited = change(state, 'market/position/b', 'unsure', '');
    assert.equal(schedule(edited.answers).special.minimum, undefined);
    assert.notEqual(scored(edited).overall, role.match);
  }
  if (role.special.selfRule) {
    const association = rows.find(r => r.type === 'association');
    const edited = change(state, association.key, 'unsure', '');
    assert.equal(schedule(edited.answers).rows.some(r => r.type === 'production'), false);
    assert.notEqual(scored(edited).match, role.match);
  }
  for (const reply of ['yes', 'no', 'unsure']) {
    const edited = change(state, 'power/central', reply, '');
    assert.deepEqual(restoreSession(edited), edited);
    const plan = schedule(edited.answers);
    assert.equal(Object.keys(edited.answers).length, plan.rows.length);
    if (reply === gates.central) continue;
    assert.ok(!plan.rows.some(row => row.id === 'power' && row.key !== 'power/central'));
  }
}
for (const [name, branch, authority, recall] of governments) {
  const positions = { power: { A: 'a', B: 'b', C: 'local' }[branch] };
  const session = replayAdaptive({ name, positions, institutions: { authority, recall } });
  const plan = schedule(session.answers);
  assert.equal(plan.positions.power, positions.power, name);
  assert.equal(plan.institutions.authority, authority, name);
  if (recall) assert.equal(plan.institutions.recall, recall, name);
  assert.ok(scored(session).arrangement, name);
}
console.log(roles.length + ' 份历史答卷逐题回放相符，首次报告 ' + Math.min(...early) + ' 至 ' + Math.max(...early)
  + ' 题，另核对 ' + governments.length + ' 份制度选择。');

const direct = replayAdaptive({ positions: { power: 'a', referendum: 'a' }, gates: { city: 'no' } });
const directScore = evaluateAdaptive(direct.answers);
assert.equal(directScore.score.match, '直接民主');
assert.doesNotMatch(directScore.position.match.idea, /代表/);
assert.doesNotMatch(directScore.score.verified.find(row => row.name === '直接民主').idea, /代表/);
const without = replayAdaptive({ positions: { power: 'b' }, gates: {} });
const rejected = schedule(without.answers);
for (const id of ['court', 'emergency', 'federal', 'wage', 'automation', 'workplace', 'land', 'world', 'health', 'term', 'conscription']) {
  assert.ok(!rejected.rows.some(row => row.id === id && ['position', 'check', 'detail'].includes(row.kind)), id);
}
const voter = replayAdaptive(roles.find(role => role.name === '工会会计'));
for (const [key, removed] of [
  ['labour/gate/employment', ['labour', 'workplace', 'strike', 'wage', 'automation']],
  ['election/gate/city', ['election', 'participation', 'lobby']],
  ['borders/gate/borders', ['trade', 'aid', 'world', 'migration', 'alliance', 'conscription']],
  ['court/gate/parliament', ['court', 'federal', 'emergency']],
  ['land/gate/landOwnership', ['property', 'land']],
  ['health/gate/insurance', ['health']],
]) {
  const transitioned = change(voter, key, 'no', '');
  const plan = schedule(transitioned.answers);
  assert.ok(!plan.rows.some(row => removed.includes(row.id) && row.key !== key), key);
  assert.deepEqual(transitioned.answers['culture/position/a'], voter.answers['culture/position/a']);
  assert.deepEqual(restoreSession(transitioned), transitioned);
}
