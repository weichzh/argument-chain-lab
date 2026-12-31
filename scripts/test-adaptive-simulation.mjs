import assert from 'node:assert/strict';
import { decodeReport, encodeReport, shareChoices } from '../src/lib/reportSnapshot.js';
import { allowed, schedule, topics } from '../src/lib/adaptive/engine.js';
import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, emptySession, restoreSession, rowsFor, submit } from '../src/lib/adaptive/session.js';

const emergencyPath = { power: 'A', court: 'AAA', emergency: 'MDA' };
const sampleSize = 320;
let seed = 293;

function choose(values) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return values[Math.floor(seed / 2 ** 32 * values.length)];
}

function completeSurvey(index) {
  let state = emptySession();
  for (let step = 0; step <= topics.length * 3; step++) {
    const { batch, done } = schedule(state.answers);
    if (done) return state;
    for (const card of batch) {
      const options = allowed(card);
      const preferred = emergencyPath[card.id]?.[card.stage];
      const direct = options.filter(key => /^[AB]/.test(key));
      const key = index === 0 && preferred ? preferred : choose(index % 5 && direct.length ? direct : options);
      state.drafts[card.id] = { key, more: true, note: '' };
    }
    state = submit(state, batch);
  }
  assert.fail('第 ' + (index + 1) + ' 份答卷仍有未完成的议题');
}

function completeChecks(rows) {
  const checks = {};
  const endorsements = {};
  for (const { id, side, endorsement, position } of scoreAdaptive(rows).sources) {
    if (endorsement) endorsements[id] = side;
    if (position) checks[position.key] = choose(Object.keys(position.options));
  }
  for (const { check, side } of scoreAdaptive(rows, checks, endorsements).sources) {
    if (check) checks[check.key] = choose([side, side, side, 'different', 'unsure']);
  }
  const special = {};
  for (let step = 0; step < 8; step++) {
    const result = scoreAdaptive(rows, checks, endorsements, special);
    const pending = result.special.filter(group => !group.items.at(-1).choice);
    if (!pending.length) return { checks, endorsements, special, result };
    for (const { id, items } of pending) {
      const answers = special[id] ??= [];
      answers.push(choose(Object.keys(items.at(-1).options)));
    }
  }
  assert.fail('特殊追问未结束');
}

function verifyReferences(result) {
  const sources = new Map(result.sources.map(item => [item.id, item]));
  assert.equal(sources.size, result.sources.length);
  assert.ok(sources.size <= result.answered);
  for (const ref of result.verified) {
    assert.ok(ref.core.every(id => sources.get(id)?.confirmed), ref.name);
  }
  for (const ref of [...result.verified, ...result.references]) {
    for (const id of [...ref.core, ...ref.supports, ...ref.reservations]) assert.ok(sources.has(id), ref.name + ' ' + id);
  }
}

const observed = new Set();
for (let index = 0; index < sampleSize; index++) {
  const state = completeSurvey(index);
  const rows = rowsFor(state);
  const { result, ...responses } = completeChecks(rows);
  const completed = { ...state, ...responses };
  const restored = restoreSession(completed);
  assert.deepEqual(restored, completed);
  assert.deepEqual(scoreAdaptive(rowsFor(restored), restored.checks, restored.endorsements, restored.special), result);
  verifyReferences(result);
  for (const { card } of shareChoices(completed).options) {
    assert.deepEqual(decodeReport(encodeReport(card)), card);
  }
  for (const item of result.sources) observed.add(item.id);
  const key = state.answers.power[0].symbol === 'C' ? 'A' : 'C';
  const edited = change(completed, rows[0], { key, more: false, note: '' });
  assert.deepEqual(restoreSession(edited), edited);
  const next = scoreAdaptive(rowsFor(edited), edited.checks, edited.endorsements, edited.special);
  verifyReferences(next);
  assert.ok(!next.sources.some(item => item.id === 'power' && item.confirmed));
}
assert.deepEqual(observed, new Set(topics.map(topic => topic.id)));
console.log(sampleSize + ' 份模拟答卷已验证保存、恢复、改答和评分，覆盖 ' + observed.size + ' 个议题');
