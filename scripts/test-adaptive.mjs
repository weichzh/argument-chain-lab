import assert from 'node:assert/strict';
import { byTopic } from '../src/lib/surveyBank.js';
import { details } from '../src/lib/adaptive/details.js';
import { edition, replies, schedule } from '../src/lib/adaptive/engine.js';
import { evaluateAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, emptySession, restoreSession, resume, reviewAnswer, submit, undo } from '../src/lib/adaptive/session.js';
import { shareChoices } from '../src/lib/reportSnapshot.js';
import { answer, contexts, pendingQuestion } from './review/contexts.js';

assert.deepEqual(replies, { yes: '支持', no: '不支持', unsure: '不确定' });
assert.equal(byTopic.size, 84);
assert.equal(Object.keys(details).length, 33);
const reached = new Set();
const variations = new Set();
const prompts = new Map();
let transitions = 0;
let reviewed = 0;

function walk(answers, id) {
  const plan = schedule(answers);
  const prompt = pendingQuestion(plan, id);
  if (!prompt) return;
  const { key, statement, scene, kind } = prompt;
  assert.ok(statement && key && !Object.hasOwn(answers, key), key);
  assert.ok(!/请选择|多选|同时勾选|上述选项|其他主张/.test(statement), key);
  const text = [statement, scene];
  if (prompts.has(key)) assert.deepEqual(prompts.get(key), text, key);
  prompts.set(key, text);
  reached.add(id);
  if (['detail', 'alternative'].includes(kind) && !prompt.group) variations.add(statement);
  for (const reply of Object.keys(replies)) {
    const next = answer(answers, prompt, reply, '给自己看的原话');
    const updated = schedule(next);
    transitions++;
    assert.equal(updated.rows.length, Object.keys(next).length);
    assert.equal(updated.rows.at(-1).key, key);
    assert.equal(updated.rows.at(-1).reply, reply);
    assert.ok(!updated.queue.some(q => q.key === key));
    if (kind === 'position' && reply === 'unsure') {
      assert.equal(updated.positions[id], 'unsure');
      assert.equal(updated.checks[id], undefined);
    }
    if (kind === 'check') {
      assert.equal(updated.checks[id], reply);
      const evidence = evaluateAdaptive(next).score.sources.find(row => row.id === id);
      assert.equal(evidence.confirmed, reply === 'yes', key);
    }
    if (kind === 'check' || kind === 'detail' && plan.rows.some(row => row.id === id)) {
      const prior = { ...emptySession(), answers };
      const checked = reviewAnswer(prior, key, reply);
      assert.deepEqual(checked.answers, answer(answers, prompt, reply, ''), key);
      assert.deepEqual(restoreSession(checked), checked, key);
      assert.deepEqual(reviewAnswer(checked, key, null).answers, answers, key);
      reviewed++;
    }
    walk(next, id);
  }
}
for (const [id, routes] of contexts) {
  for (const context of routes) walk(context.answers, id);
}
assert.deepEqual(reached, new Set(byTopic.keys()));
assert.deepEqual(variations, new Set(Object.values(details).flatMap(Object.values)));

const vote = (...choices) => choices.reduce((s, reply) => submit(s, reply), emptySession());
assert.equal(schedule(vote('yes').answers).current.key, 'power/position/a');
assert.equal(schedule(vote('yes', 'no').answers).current.key, 'power/position/b');
assert.equal(schedule(vote('no').answers).current.key, 'power/position/local');
const none = vote('no', 'no', 'no');
const unsure = vote('unsure', 'unsure', 'unsure', 'unsure', 'unsure');
for (const session of [none, unsure]) {
  assert.ok(session.report);
  assert.equal(evaluateAdaptive(session.answers).score.match, null);
  assert.deepEqual(evaluateAdaptive(session.answers).score.verified, []);
  assert.equal(resume(session).report, false);
  assert.deepEqual(restoreSession(session), session);
}
assert.equal(schedule(none.answers).positions.power, 'none');
assert.equal(schedule(unsure.answers).positions.power, 'unsure');
assert.match(shareChoices(none).main.headline, /都不支持/);
assert.doesNotMatch(shareChoices(unsure).main.headline, /都不支持/);
const amended = change(none, 'power/central', 'yes', '改答');
assert.equal(amended.report, false);
assert.equal(schedule(amended.answers).current.key, 'power/position/a');
assert.deepEqual(undo(amended), { ...emptySession(), draft: '改答' });
assert.equal(change(none, 'power/central', 'no', '补充理由').report, true);
assert.throws(() => submit(none, 'no'));
assert.throws(() => submit(emptySession(), 'A'));
assert.throws(() => submit({ ...emptySession(), draft: '字'.repeat(361) }, 'yes'));
for (const invalid of [
  { edition: edition - 1 }, { answers: [] }, { answers: { 'power/position/a': { reply: 'yes', note: '' } } },
  { answers: { 'power/central': { reply: 'constructor', note: '' } } }, { draft: null }, { roundStart: -1 },
  { answers: { ...none.answers, 'power/check/b': { reply: 'yes', note: '' } } }, { report: 'yes' },
]) assert.equal(restoreSession({ ...none, ...invalid }), null);
console.log(reached.size + ' 个议题，共 ' + prompts.size + ' 道问题和 ' + transitions + ' 次选择，含 ' + variations.size + ' 个补充问题。');
console.log('答题卡验证 ' + reviewed + ' 次情境核对与补充回答。');

const tape = digits => vote(...[...digits].map(digit => ['', 'yes', 'no', 'unsure'][digit]));
assert.throws(() => reviewAnswer(tape('1'), 'power/central', 'no'));
assert.throws(() => reviewAnswer(tape('1'), 'power/check/a', 'yes'));
assert.throws(() => reviewAnswer(tape('11'), 'power/check/a', null));
assert.throws(() => reviewAnswer(tape('11'), 'power/check/a', 'unknown'));
assert.throws(() => reviewAnswer(tape('11'), 'power/position/a', null));
const early = tape('11111');
const initial = evaluateAdaptive(early.answers).score;
assert.ok(initial.references.some(row => row.name === '自由主义'));
assert.equal(initial.match, null);
assert.deepEqual(initial.verified, []);
const confirmed = reviewAnswer(early, 'speech/check/a', 'yes');
assert.deepEqual(confirmed, tape('111111'));
assert.equal(evaluateAdaptive(confirmed.answers).score.match, '自由主义');
assert.deepEqual(reviewAnswer(confirmed, 'speech/check/a', null), early);
const at = digits => shareChoices(tape(digits));
const representative = at('1112213333');
assert.match(representative.main.headline, /民选代表授权/);
assert.match(representative.fields.get('government').agreement, /由选民选出的代表表决/);
assert.doesNotMatch(representative.fields.get('government').agreement, /由选民投票决定/);
const permanent = at('21112211');
assert.match(permanent.main.headline, /地方政府自治/);
assert.doesNotMatch(JSON.stringify(permanent.options), /取代政府|自愿结社/);
assert.match(at('1211123111212').main.headline, /世袭君主亲政/);
assert.match(at('2111121').main.headline, /无政府资本主义/);
assert.doesNotMatch(schedule(tape('2111121').answers).current.statement, /常设地方政府/);
const reordered = vote('yes', 'yes', 'yes', 'yes');
const withNote = submit({ ...reordered, draft: '言论题原话' }, 'yes');
const revised = change(withNote, 'power/position/a', 'no', '');
assert.equal(undo(revised), revised);
assert.equal(revised.draft, '');
assert.equal(revised.answers['speech/position/a'].note, '言论题原话');
