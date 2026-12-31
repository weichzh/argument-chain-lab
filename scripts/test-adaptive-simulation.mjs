import assert from 'node:assert/strict';
import { decodeReport, encodeReport, shareChoices } from '../src/lib/reportSnapshot.js';
import { byTopic } from '../src/lib/surveyBank.js';
import { schedule, replies } from '../src/lib/adaptive/engine.js';
import { evaluateAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, emptySession, restoreSession, resume, submit } from '../src/lib/adaptive/session.js';

const sampleSize = 320;
const choices = Object.keys(replies);
const observed = new Set();
const privateNote = '回放时只保存在本机的私人说明';
let seed = 293;
let actions = 0;
function choose(values) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return values[Math.floor(seed / 2 ** 32 * values.length)];
}

function completeSurvey(index) {
  let session = { ...emptySession(), draft: privateNote };
  for (let step = 0; step < 512; step++) {
    const { current, rows } = schedule(session.answers);
    assert.equal(rows.length, step);
    if (!current) return session;
    if (session.report) session = resume(session);
    const random = current.kind === 'check' && index % 3 ? ['yes', 'yes', 'yes', 'no', 'unsure'] : choices;
    const reply = index < 3 ? choices[index] : choose(random);
    assert.ok(current.statement.trim());
    assert.ok(!Object.hasOwn(session.answers, current.key), current.key);
    observed.add(current.id);
    session = submit(session, reply);
    actions++;
  }
  assert.fail('第 ' + (index + 1) + ' 份答卷仍有未完成的议题');
}

function verify(session) {
  const restored = restoreSession(JSON.parse(JSON.stringify(session)));
  assert.deepEqual(restored, session);
  const { score } = evaluateAdaptive(session.answers);
  assert.deepEqual(evaluateAdaptive(restored.answers).score, score);
  const sources = new Map(score.sources.map(item => [item.id, item]));
  assert.equal(sources.size, score.answered);
  for (const ref of score.verified) {
    assert.ok(ref.core.every(id => sources.get(id)?.confirmed), ref.name);
    for (const id of [...ref.core, ...ref.supports, ...ref.reservations]) assert.ok(sources.has(id), ref.name + ' ' + id);
  }
  const { main, options, defaultId } = shareChoices(session);
  assert.deepEqual(options.find(option => option.id === defaultId).card, main);
  for (const { card } of options) {
    assert.ok(!JSON.stringify(card).includes(privateNote));
    assert.deepEqual(decodeReport(encodeReport(card)), card);
  }
  return score;
}

for (let index = 0; index < sampleSize; index++) {
  const state = completeSurvey(index);
  assert.ok(state.report);
  verify(state);
  const rows = schedule(state.answers).rows;
  const edit = row => change(state, row.key, choose(choices.filter(reply => reply !== row.reply)), '');
  const revised = edit(rows[0]);
  const next = verify(revised);
  assert.ok(!next.sources.some(item => item.id === 'power' && item.confirmed));
  assert.equal(schedule(revised.answers).rows.filter(row => row.id === 'power').length, 1);
  verify(edit(choose(rows)));
}
assert.deepEqual(observed, new Set(byTopic.keys()));
console.log(sampleSize + ' 份模拟答卷共 ' + actions + ' 次选择，验证保存、恢复、改答、评分与分享，覆盖 ' + observed.size + ' 个议题。');
