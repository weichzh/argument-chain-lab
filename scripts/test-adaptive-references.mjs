import assert from 'node:assert/strict';
import { schools } from '../src/data/surveySchools.js';
import { fieldReferences } from '../src/data/fieldReferences.js';
import { evaluateAdaptive } from '../src/lib/adaptive/scoring.js';
import { schedule } from '../src/lib/adaptive/engine.js';
import { change, restoreSession } from '../src/lib/adaptive/session.js';
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import cases from '../tests/fixtures/adaptive-references.json' with { type: 'json' };

assert.deepEqual(cases.map(([name]) => name).sort(), [...schools, ...fieldReferences].map(s => s.name).sort());
let withdrawals = 0;
for (const [name, choices, special] of cases) {
  const positions = Object.fromEntries(choices.split(' ').map(item => item.split('=')));
  const institutions = { authority: special?.['power.3'] ? 'C' : 'H' };
  const session = replayAdaptive({ positions, special, institutions });
  const { rows, current } = schedule(session.answers);
  const { score } = evaluateAdaptive(session.answers);
  const includes = result => result.verified.some(r => r.name === name)
    || result.match === name || result.overall === name || result.fields.some(f => f.name === name);
  assert.equal(current, null);
  assert.ok(includes(score), name + ' 未出现');
  for (const [id, side] of Object.entries(positions)) {
    const source = score.sources.find(item => item.id === id);
    assert.equal(source?.side, side, name + ' ' + id);
    assert.ok(source.confirmed);
    const check = rows.find(row => row.kind === 'check' && row.id === id);
    assert.equal(check.reply, 'yes');
    for (const reply of ['unsure', 'no']) {
      const edited = change(session, check.key, reply, '');
      assert.deepEqual(restoreSession(edited), edited);
      const after = evaluateAdaptive(edited.answers).score;
      assert.ok(!includes(after), name + ' 缺少 ' + id + ' ' + reply);
      withdrawals++;
    }
  }
}
console.log('逐题验证 ' + cases.length + ' 项参照，核对 ' + withdrawals + ' 次核心情境撤回。');
