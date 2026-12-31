import assert from 'node:assert/strict';
import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import { allowed, schedule } from '../src/lib/adaptive/engine.js';
import { emptySession, restoreSession, rowsFor, submit } from '../src/lib/adaptive/session.js';

function session(plan) {
  let state = emptySession();
  while (true) {
    const { batch, done } = schedule(state.answers);
    if (done) return state;
    for (const card of batch) {
      const key = plan[card.id]?.[card.stage] || 'A';
      const options = allowed(card);
      state.drafts[card.id] = { key: options.includes(key) ? key : options[0], more: true, note: '' };
    }
    state = submit(state, batch);
  }
}

function run(plan, special, ids) {
  const rows = rowsFor(session(plan)).filter((row) => ids.split(' ').includes(row.card.id));
  const checks = { 'market:policy': 'b' };
  const endorsements = Object.fromEntries(scoreAdaptive(rows, checks).sources.map(s => [s.id, s.side]));
  for (const item of scoreAdaptive(rows, checks, endorsements).sources) {
    if (item.check) checks[item.check.key] = item.side;
  }
  return scoreAdaptive(rows, checks, endorsements, special);
}

assert.equal(
  run({ power: 'C' }, { selfRule: ['consent', 'voluntary', 'yes', 'commons'] }, 'power').match,
  '无政府共产主义',
);
assert.equal(run({ power: 'B' }, { mandate: ['yes', 'no', 'no'] }, 'power').match, '开明专制');
assert.equal(run({ power: 'B', speech: 'BB' }, { mandate: ['yes', 'no', 'yes'] }, 'power speech').match, '威权主义');
assert.equal(
  run({ justice: 'AB', punishment: 'B' }, { justice: ['no', 'principle', 'no'] }, 'justice punishment').match,
  '报应主义',
);
assert.equal(
  run({ climate: 'BB' }, { climate: ['no', 'outcome', 'yes', 'condition'] }, 'climate workplace').match,
  '公正转型',
);
assert.equal(
  run({}, { ownership: ['yes', 'no', 'yes', 'required'] }, 'ownership labour income workplace power').match,
  '民主社会主义',
);
assert.equal(
  run({}, { resistance: ['yes', 'no', 'yes', 'nonviolence'] }, 'assembly justice punishment').match,
  '非暴力主义',
);
assert.equal(run({}, { defence: ['yes', 'no', 'no'] }, 'peace conscription').match, '和平主义');
assert.equal(
  run({ market: 'BB', planning: 'BB', income: 'ABB' }, { minimum: ['no', 'yes', 'no'] }, 'market income privacy speech')
    .match,
  '自由意志主义',
);
assert.equal(
  run(
    { market: 'BB', planning: 'BB' },
    { ownership: ['yes', 'no', 'yes', 'required'] },
    'market planning ownership labour workplace',
  ).match,
  '市场社会主义',
);
assert.equal(
  run(
    { culture: 'BB', religion: 'B', referendum: 'BA', election: 'AA' },
    { referendum: ['no', 'principle', 'no'] },
    'power culture religion referendum election',
  ).match,
  '传统保守主义',
);
assert.equal(
  run({ justice: 'AB', punishment: 'B' }, { justice: ['no', 'outcome', 'yes'] }, 'justice punishment').match,
  '刑罚威慑论',
);
assert.equal(run({ power: 'B' }, { mandate: ['yes', 'no'], 'power.3': ['yes'] }, 'power').match, '技术官僚主义');
assert.equal(run({}, { 'pluralism.2': ['yes'] }, 'pluralism culture migration').match, '多元文化主义');
assert.equal(run({}, { 'trade.1': ['yes'] }, 'trade').match, '自由贸易主义');
assert.ok(
  run({ executive: 'AB', referendum: 'BA' }, { 'executive.3': ['yes'] }, 'executive power referendum election').fields
    .some((field) => field.name === '议会民主制'),
);
assert.ok(run({}, { 'inheritance.1': ['yes'] }, 'tax inheritance').fields.some((field) => field.name === '累进税制'));
assert.equal(
  run({ market: 'BB', income: 'ABB' }, { minimum: ['no', 'yes', 'yes'] }, 'market income speech').match,
  '古典自由主义',
);
assert.equal(
  run({ market: 'BB', planning: 'BB', ownership: 'MB' }, {
    ownership: ['yes', 'no', 'yes', 'required'],
    cooperative: ['no', 'no', 'no'],
  }, 'market planning ownership labour workplace').match,
  '市场社会主义',
);
assert.equal(
  run({ culture: 'BB', market: 'BB' }, { custom: ['no', 'yes', 'yes'] }, 'power culture market').match,
  '自由保守主义',
);
assert.equal(
  run({}, { ownership: ['yes', 'no', 'no'] }, 'power labour income welfare workplace').match,
  '社会民主主义',
);

assert.equal(
  run({ power: 'C' }, { selfRule: ['consent', 'voluntary', 'yes', 'diverse'] }, 'power').match,
  '无政府主义',
);
assert.equal(run({ power: 'C' }, { selfRule: ['consent', 'voluntary', 'no'] }, 'power').match, '自愿结社');
assert.equal(
  run({ culture: 'BB', migration: 'AB', world: 'AB' }, { custom: ['no', 'yes', 'yes'] }, 'culture migration world')
    .match,
  '民族保守主义',
);

const justice = rowsFor(session({ justice: 'AB', punishment: 'B' })).filter((row) =>
  ['justice', 'punishment'].includes(row.card.id)
);
const sides = Object.fromEntries(scoreAdaptive(justice).sources.map((s) => [s.id, s.side]));
const opposed = scoreAdaptive(justice, { ...sides, justice: 'different' }, sides, {
  justice: ['no', 'outcome', 'yes'],
});
assert.notEqual(opposed.match, '刑罚威慑论');

const state = session({ power: 'B' });
state.special = { mandate: ['no', 'no', 'no'], 'power.3': ['yes'], selfRule: ['consent'] };
state.endorsements = { power: 'b' };
assert.deepEqual(restoreSession(state).special, { mandate: ['no'] });
assert.notEqual(run({ power: 'B' }, { mandate: ['yes', 'no'] }, 'power').match, '开明专制');
assert.notEqual(
  run({}, { ownership: ['yes', 'no', 'yes'] }, 'ownership labour income workplace power').match,
  '民主社会主义',
);
console.log('第八稿问卷特殊追问通过');
