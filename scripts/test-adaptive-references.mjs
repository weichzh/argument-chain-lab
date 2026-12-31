import assert from 'node:assert/strict';
import { schools } from '../src/data/surveySchools.js';
import { fieldReferences } from '../src/data/fieldReferences.js';
import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import { allowed, schedule } from '../src/lib/adaptive/engine.js';
import { emptySession, rowsFor, submit } from '../src/lib/adaptive/session.js';
import cases from '../tests/fixtures/adaptive-references.json' with { type: 'json' };

const alternative = {
  income: 'ABB', referendum: 'BA', world: 'ABA', migration: 'ABA', labour: 'ABA',
  justice: 'ABB', borders: 'AB', universal: 'AAB',
};

function answersFor(directions) {
  const plan = {};
  for (const [id, side] of Object.entries(directions)) {
    if (side === 'b') plan[id] = alternative[id] || 'BBB';
    if (id === 'executive') plan[id] = 'AB';
  }
  let state = emptySession();
  for (;;) {
    const { done, batch } = schedule(state.answers);
    if (done) return rowsFor(state);
    for (const card of batch) {
      const key = plan[card.id]?.[card.stage] || 'A';
      const keys = allowed(card);
      state.drafts[card.id] = { key: keys.includes(key) ? key : keys[0], more: true, note: '' };
    }
    state = submit(state, batch);
  }
}

assert.deepEqual(cases.map(([name]) => name).sort(), [...schools, ...fieldReferences].map(s => s.name).sort());
for (const [name, choices, special] of cases) {
  const directions = Object.fromEntries(choices.split(' ').map(item => item.split('=')));
  const rows = answersFor(directions);
  const checks = {};
  const endorsements = {};
  if (directions.market) checks['market:policy'] = directions.market;
  const base = scoreAdaptive(rows, checks);
  for (const [id, side] of Object.entries(directions)) {
    const source = base.sources.find(item => item.id === id);
    assert.equal(source?.side, side, name + ' ' + id);
    if (source.endorsement) endorsements[id] = side;
  }
  const prompts = scoreAdaptive(rows, checks, endorsements).sources;
  for (const item of prompts) {
    if (directions[item.id] && item.check) checks[item.check.key] = directions[item.id];
  }
  const result = scoreAdaptive(rows, checks, endorsements, special);
  const includes = score => score.verified.some(r => r.name === name)
    || score.match === name || score.overall === name || score.fields.some(f => f.name === name);
  assert.ok(includes(result), name + ' 未出现');
  for (const item of prompts) {
    if (!directions[item.id] || !item.check) continue;
    const uncertain = { ...checks, [item.check.key]: 'unsure' };
    assert.ok(!includes(scoreAdaptive(rows, uncertain, endorsements, special)), name + ' 缺少 ' + item.id);
  }
}
console.log('已验证 ' + cases.length + ' 项第八稿问卷参照及核心情境核对');
