import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import assert from 'node:assert/strict';
import rules from '../src/data/adaptiveScoring.json' with { type: 'json' };
import contexts from '../tests/fixtures/adaptive-contexts.json' with { type: 'json' };
import { addChoice, allowed, preview, questionAt, schedule, selection, topics } from '../src/lib/adaptive/engine.js';
import { change, emptySession, pick, restoreSession, rowsFor, submit } from '../src/lib/adaptive/session.js';

const wording = new Set();
const counts = [0, 0, 0];
let actions = 0;
function walk(history, id, stage) {
  const { card } = questionAt(history, id, stage);
  assert.ok(card.q && card.title && card.stage === stage && stage <= 2, id);
  counts[stage]++;
  for (const option of Object.values(card.choices)) wording.add(JSON.stringify([id, card.q, option.text]));
  for (const key of allowed(card)) {
    const follow = preview(history, card, key);
    const draft = [...key].reduce((prev, symbol) => pick(card, prev, symbol), { key: '' });
    assert.equal(draft.key, key);
    for (const more of follow?.type === 'optional' ? [false, true] : [false]) {
      const pair = selection(history, card, key, more);
      assert.deepEqual(pair, [key, more]);
      const next = addChoice(history, card, ...pair);
      assert.ok(next[id][stage].text);
      actions++;
      const expected = more || follow?.type === 'required' ? follow.q : follow?.plainQuestion;
      assert.equal(questionAt(next, id, stage + 1).card?.q, expected, [id, stage, key].join('/'));
      if (expected) walk(next, id, stage + 1);
    }
  }
}

for (const [prior, ids] of contexts) {
  let history = {};
  for (const [id, answers] of Object.entries(prior)) {
    for (const [stage, token] of answers.entries()) {
      const { card } = questionAt(history, id, stage);
      const key = token.replace('+', '');
      assert.ok(allowed(card).includes(key));
      history = addChoice(history, card, key, token.endsWith('+'));
    }
  }
  for (const id of ids) walk(history, id, 0);
}
assert.deepEqual(counts, [253, 615, 957]);
assert.equal(actions, 23877);
assert.equal(topics.length, 84);
for (const [id, list] of Object.entries(rules)) {
  for (const { question, choices, kind } of list) {
    assert.ok(['direction', 'specific', 'position', 'approval'].includes(kind));
    for (const [answer, side] of Object.entries(choices)) {
      assert.ok(wording.has(JSON.stringify([id, question, answer])), id + ' ' + answer);
      assert.ok(['a', 'b'].includes(side));
    }
  }
}

for (const first of ['A', 'B', 'C', 'M', 'U', 'X', 'S']) {
  let session = emptySession();
  for (let i = 0; i < 252; i++) {
    const { batch, done } = schedule(session.answers);
    if (done) break;
    for (const c of batch) {
      const key = i === 0 ? first : c.combo?.keys || allowed(c)[0];
      session.drafts[c.id] = { key, more: true, note: c.title };
    }
    session = submit(session, batch);
    if (i < 3) assert.deepEqual(restoreSession(session), session);
  }
  assert.ok(schedule(session.answers).done);
  assert.deepEqual(restoreSession(session), session);
  const row = rowsFor(session)[0];
  const changed = change(session, row, { key: first === 'C' ? 'A' : 'C', more: false, note: '改答' });
  assert.deepEqual(restoreSession(changed), changed);
  assert.equal(changed.answers.power.length, 1);
}
console.log('分支问卷通过', counts, actions);

function fullSession(first) {
  let session = emptySession();
  for (;;) {
    const { batch, done } = schedule(session.answers);
    if (done) return session;
    for (const card of batch) {
      session.drafts[card.id] = { key: allowed(card).includes(first) ? first : allowed(card)[0], more: true, note: '' };
    }
    session = submit(session, batch);
  }
}

const submitted = fullSession('A');
const records = rowsFor(submitted);
const subset = (...ids) => records.filter(row => ids.includes(row.card.id));
const core = subset('power', 'labour', 'income', 'welfare');
const preliminary = scoreAdaptive(core);
assert.equal(preliminary.overall, null);
assert.deepEqual(preliminary.references.map(item => item.name), ['社会民主主义']);
assert.equal(preliminary.sources.find(item => item.id === 'welfare').confirmed, true);
const checks = { power: 'a', labour: 'a', income: 'a' };
assert.equal(scoreAdaptive(core, checks).overall, '社会民主主义');
assert.equal(scoreAdaptive(core, { ...checks, income: 'b' }).overall, null);
assert.equal(scoreAdaptive(core, { ...checks, power: 'unsure' }).overall, null);
assert.equal(scoreAdaptive(core.filter(row => row.card.stage === 0)).sources.some(item => item.id === 'labour'), false);
assert.equal(scoreAdaptive(subset('executive')).sources[0].side, 'b');
assert.equal(scoreAdaptive(subset('property')).sources[0].side, 'b');
assert.equal(scoreAdaptive(subset('market'), { market: 'a' }).sources[0].confirmed, false);
assert.equal(scoreAdaptive(subset('market'), { market: 'a' }, { market: 'a' }).sources[0].confirmed, false);
const market = scoreAdaptive(subset('market'), { 'market:policy': 'b', 'market:context': 'b' }).sources[0];
assert.equal(market.side, 'b');
assert.equal(market.confirmed, true);
for (const key of ['U', 'S', 'X']) {
  const result = scoreAdaptive(rowsFor(fullSession(key)));
  assert.equal(result.sources.length, 0);
  assert.equal(result.references.length, 0);
  assert.equal(result.overall, null);
}
const checkedSession = { ...submitted, checks, endorsements: {} };
assert.deepEqual(restoreSession({ ...checkedSession, endorsements: { market: 'a' } }), checkedSession);
const amended = change(checkedSession, records[0], { key: 'C', more: false, note: '' });
assert.equal(amended.checks.power, undefined);
assert.ok(!scoreAdaptive(rowsFor(amended), amended.checks).sources.some(item => item.id === 'power'));

function scorePath(path) {
  let answers = {};
  for (const [id, tokens] of Object.entries(path)) {
    for (const [stage, key] of [...tokens].entries()) {
      const { card } = questionAt(answers, id, stage);
      assert.ok(allowed(card).includes(key), id + ' ' + key);
      answers = addChoice(answers, card, key, false);
    }
  }
  return scoreAdaptive(rowsFor({ answers, notes: {} }));
}

const legislature = scorePath({ power: 'A', court: 'AAA', emergency: 'MDA' });
const emergency = legislature.sources.find(item => item.id === 'emergency');
assert.equal(emergency.side, 'a');
assert.equal(emergency.answer, '先经议会批准');
assert.match(emergency.check.question, /议会/);
const decentralized = scorePath({ power: 'CB', court: 'AA', emergency: 'MDA' });
assert.ok(!decentralized.sources.some(item => ['emergency', 'court', 'power'].includes(item.id)));
assert.doesNotMatch(JSON.stringify(decentralized), /议会/);
console.log('分支问卷流派匹配与核对通过');
