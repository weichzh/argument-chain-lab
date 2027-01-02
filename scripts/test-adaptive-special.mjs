import assert from 'node:assert/strict';
import { schedule } from '../src/lib/adaptive/engine.js';
import { evaluateAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, restoreSession, reviewAnswer } from '../src/lib/adaptive/session.js';
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import cases from '../tests/fixtures/adaptive-references.json' with { type: 'json' };

const result = session => evaluateAdaptive(session.answers).score;
const includes = (score, name) => score.match === name || score.overall === name
  || [...score.verified, ...score.fields].some(ref => ref.name === name);
let count = 0;
let steps = 0;
for (const [name, encoded, special] of cases.filter(row => row[2])) {
  const positions = Object.fromEntries(encoded.split(' ').map(pair => pair.split('=')));
  const institutions = { authority: special['power.3'] ? 'C' : 'H' };
  const state = replayAdaptive({ name, positions, special, institutions });
  const plan = schedule(state.answers);
  for (const [group, original] of Object.entries(special)) {
    assert.deepEqual(plan.special[group].slice(0, original.length), original, name);
    const rows = plan.rows.filter(row => row.group === group && row.kind === 'special');
    assert.ok(rows.length, group);
    assert.ok(rows.every(row => row.statement && !row.statement.includes('多选')));
    for (const row of rows) {
      const removed = reviewAnswer(state, row.key, null);
      const pending = schedule(removed.answers);
      assert.ok(pending.queue.some(q => q.key === row.key), row.key);
      assert.deepEqual(restoreSession(removed), removed);
      const restored = reviewAnswer(removed, row.key, row.reply);
      assert.equal(restored.answers[row.key].reply, row.reply);
      assert.deepEqual(restoreSession(restored), restored);
      steps++;
    }
    for (const row of rows.filter(row => row.index === 0)) {
      const edited = change(state, row.key, 'unsure', '');
      const reviewed = reviewAnswer(state, row.key, 'unsure');
      assert.deepEqual(reviewed.answers, edited.answers);
      assert.deepEqual(restoreSession(edited), edited);
      assert.equal(schedule(edited.answers).rows.filter(q => q.group === group).length, 1);
      assert.ok(!includes(result(edited), name), name + ' 缺少 ' + group);
      assert.ok(!result(reviewed).references.some(candidate => candidate.name === name), name);
      count++;
    }
  }
}
const self = (...tail) => result(replayAdaptive({ positions: { power: 'local' },
  special: { selfRule: ['consent', 'voluntary', ...tail] } }, { first: true })).match;
assert.equal(self('yes', 'diverse'), '无政府主义');
assert.equal(self('no'), '自愿结社');
assert.equal(self('yes', 'commons'), '无政府共产主义');
assert.equal(self('no', 'temporary', 'private'), '无政府资本主义');
assert.notEqual(self('no', 'permanent', 'commons'), '无政府共产主义');
for (const labour of ['a', 'floor']) {
  const positions = { market: 'b', planning: 'b', ownership: 'workers', workplace: 'a', labour };
  const special = { ownership: ['yes', 'no', 'yes', 'required'], workerControl: ['yes', 'required'], cooperative: ['no', 'no', 'no'] };
  const state = replayAdaptive({ positions, special });
  assert.equal(result(state).match, '市场社会主义');
  const scope = schedule(state.answers).rows.find(row => row.type === 'scope');
  const edited = change(state, scope.key, 'unsure', '');
  assert.equal(schedule(edited.answers).special.cooperative, undefined);
  assert.notEqual(result(edited).match, '市场社会主义');
}
const dissent = (positions, special) => result(replayAdaptive({ positions, special }));
const climate = { climate: 'b', workplace: 'a' };
assert.notEqual(dissent(climate, { climate: ['no', 'outcome', 'yes', 'exception'] }).match, '公正转型');
assert.notEqual(dissent({ assembly: 'a', justice: 'a', punishment: 'a' },
  { resistance: ['yes', 'no', 'yes', 'risk'] }).match, '非暴力主义');
assert.notEqual(dissent({ power: 'b' }, { mandate: ['yes', 'no'] }).match, '开明专制');
assert.notEqual(dissent({ ownership: 'a', labour: 'a', income: 'a', workplace: 'a', power: 'a' },
  { ownership: ['yes', 'no', 'yes'] }).match, '民主社会主义');
console.log('特殊追问逐项核对通过，验证 ' + count + ' 次前提撤回和结果页内 ' + steps + ' 次撤销与重答。');
