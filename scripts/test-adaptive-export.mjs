import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import roles from '../tests/fixtures/adaptive-roles.json' with { type: 'json' };
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import { schedule } from '../src/lib/adaptive/engine.js';
import { change, emptySession, submit } from '../src/lib/adaptive/session.js';
import { topicExport } from '../src/lib/adaptive/topicExport.js';

const home = mkdtempSync(join(tmpdir(), 'adaptive-interview-'));
const program = fileURLToPath(new URL('../public/skills/stance-interview/scripts/interview.py', import.meta.url));
const python = process.platform === 'win32' ? 'python' : 'python3';
const currentNote = '两个条件必须同时满足。\n至于其他行业，我还要看具体情况。';
const otherNote = '只保存在另一个议题里的补充说明';

function cli(args, data, status = 0) {
  const result = spawnSync(python, ['-B', program, ...args], {
    encoding: 'utf8', input: JSON.stringify(data), env: { ...process.env, STANCE_INTERVIEW_HOME: home },
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

function imported(record) {
  const task = cli(['new', '--web'], record);
  assert.equal(task.status, 'active');
  const { topics } = cli(['summary', task.session]);
  assert.equal(topics.length, 1);
  assert.deepEqual(topics[0].initial.web.answers, record.answers);
  assert.equal(topics[0].original_now, record.answers[task.source.web.focus].label);
  assert.equal(task.source.decision, undefined);
  assert.deepEqual(task.source.web.last, record.answers.at(-1));
  return task;
}

try {
  const initial = replayAdaptive(roles[0], { note: otherNote });
  const session = change(initial, 'market/transit/public', 'yes', currentNote);
  const { rows } = schedule(session.answers);
  assert.equal(topicExport(rows, 'absent'), null);
  const market = topicExport(rows, 'market');
  assert.equal(market.version, 4);
  assert.deepEqual(market.answers.map(row => row.kind), ['opening', 'followup', 'followup', 'followup']);
  assert.deepEqual(market.answers.map(row => row.choice), ['no', 'yes', 'yes', 'yes']);
  assert.deepEqual(market.answers.map(row => row.label), ['不支持', '支持', '支持', '支持']);
  assert.deepEqual(market.answers.map(row => row.question), rows.filter(r => r.id === 'market').map(r => r.statement));
  assert.equal(market.answers.at(-1).note, currentNote);
  for (const privateText of [otherNote, rows[0].statement, roles[0].match]) {
    assert.ok(!JSON.stringify(market).includes(privateText));
  }
  const task = imported(market);
  assert.equal(task.move, 'example');
  assert.equal(task.source.quote, currentNote);
  assert.deepEqual(cli(['next', task.session]), task);
  const continued = cli(['reply', task.session], {
    turn: task.turn, answer: { signal: 'decline', quote: '这个问题先谈到这里。' },
  });
  assert.equal(continued.status, 'complete');
  for (const [reply, move] of [['yes', 'reason'], ['no', 'own_reason'], ['unsure', 'uncertainty']]) {
    const { answers } = submit(emptySession(), reply);
    const record = topicExport(schedule(answers).rows, 'power');
    assert.equal(imported(record).move, move);
  }
  for (const role of roles) {
    const record = topicExport(schedule(replayAdaptive(role).answers).rows, 'power');
    assert.ok(record.answers.every(row => row.topic === record.topic));
    imported(record);
  }
  const mixed = structuredClone(market);
  mixed.answers[1] = topicExport(rows, 'power').answers[1];
  assert.ok(cli(['new', '--web'], mixed, 1).error);
  assert.ok(cli(['new', '--web'], { ...market, score: roles[0].match }, 1).error);
  console.log('三选一单题记录与 Python 访谈接续通过。');
} finally {
  rmSync(home, { recursive: true, force: true });
}
