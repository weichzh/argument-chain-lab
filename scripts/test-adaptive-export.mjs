import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import roles from '../tests/fixtures/adaptive-roles.json' with { type: 'json' };
import { replayAdaptive } from '../tests/fixtures/replayAdaptive.js';
import { scoreAdaptive } from '../src/lib/adaptive/scoring.js';
import { change, rowsFor } from '../src/lib/adaptive/session.js';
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

function scored(session) {
  const rows = rowsFor(session);
  return { rows, score: scoreAdaptive(rows, session.checks, session.endorsements, session.special) };
}

function imported(record, status = 'active') {
  const task = cli(['new', '--web'], record);
  assert.equal(task.status, status);
  const { topics } = cli(['summary', task.session]);
  assert.equal(topics.length, 1);
  assert.deepEqual(topics[0].initial.web.answers, record.answers);
  assert.equal(topics[0].original_now, record.answers[0].label);
  return task;
}

try {
  const initial = replayAdaptive(roles[0]);
  const session = { ...initial, notes: { 'competition:1': currentNote, 'power:0': otherNote } };
  const { rows, score } = scored(session);
  const exportTopic = id => topicExport(rows, score, id);
  assert.equal(exportTopic('absent'), null);
  const competition = exportTopic('competition');
  const [opening, followup] = rows.filter(row => row.card.id === 'competition');
  assert.deepEqual(competition.answers.map(row => row.question), [opening.card.q, followup.card.q]);
  assert.equal(competition.answers[1].label, followup.answer.text);
  assert.equal(competition.answers[1].choice, 'ABC');
  assert.equal(competition.answers[1].situation, followup.card.caption);
  assert.equal(competition.answers[1].note, currentNote);
  for (const privateText of [otherNote, rows[0].card.q, rows[0].answer.text, score.match]) {
    assert.ok(!JSON.stringify(competition).includes(privateText));
  }
  const task = imported(competition);
  assert.equal(task.move, 'example');
  assert.equal(task.source.decision, undefined);
  assert.deepEqual(task.source.web.original, competition.answers[0]);
  assert.deepEqual(task.source.web.last, competition.answers[1]);
  assert.deepEqual(cli(['next', task.session]), task);
  const continued = cli(['reply', task.session], {
    turn: task.turn, answer: { signal: 'decline', quote: '这个问题先谈到这里。' },
  });
  assert.equal(continued.status, 'complete');

  const market = exportTopic('market');
  const marketSource = score.sources.find(item => item.id === 'market');
  assert.deepEqual(market.answers.map(row => row.kind), ['opening', 'followup', 'position', 'check']);
  assert.equal(market.answers[2].label, marketSource.position.options[marketSource.position.choice]);
  assert.equal(market.answers[3].label, marketSource.check.options[marketSource.check.choice]);
  const marketTask = imported(market);
  assert.equal(marketTask.source.decision, market.answers[0].label);
  assert.deepEqual(marketTask.source.web.prior, market.answers[2]);
  assert.deepEqual(marketTask.source.web.earlier, [market.answers[1]]);

  const federal = exportTopic('federal');
  const federalSource = score.sources.find(item => item.id === 'federal');
  assert.deepEqual(federal.answers.map(row => row.kind), ['opening', 'followup', 'endorsement', 'check']);
  assert.equal(federal.answers[2].label, federalSource.endorsement.text);
  imported(federal);
  const pending = scored({ ...session, checks: {}, endorsements: {} });
  for (const id of ['power', 'market', 'federal']) {
    const record = topicExport(pending.rows, pending.score, id);
    assert.deepEqual(record.answers.map(row => row.kind), ['opening', 'followup']);
    imported(record);
  }

  const power = rows.find(row => row.card.id === 'power');
  for (const [key, result] of [['S', 'complete'], ['U', 'active']]) {
    const edited = scored(change(session, power, { key, more: false, note: '' }));
    const record = topicExport(edited.rows, edited.score, 'power');
    const next = imported(record, result);
    if (key === 'U') assert.equal(next.move, 'uncertainty');
  }

  const contractRole = roles.find(role => role.name === '自愿契约运输商');
  const contracts = scored(replayAdaptive(contractRole));
  const inheritance = topicExport(contracts.rows, contracts.score, 'inheritance');
  assert.match(inheritance.answers[0].situation, /假设不征收任何强制性税款，只讨论继承范围/);
  assert.doesNotMatch(JSON.stringify(inheritance), /已选择|不接受任何强制征税/);
  assert.match(imported(inheritance).source.scene, /只讨论继承范围/);

  const mixed = structuredClone(competition);
  mixed.answers[1] = market.answers[1];
  assert.ok(cli(['new', '--web'], mixed, 1).error);
  assert.ok(cli(['new', '--web'], { ...competition, score }, 1).error);
  console.log('第八稿单题导出与 Python 访谈接续通过。');
} finally {
  rmSync(home, { recursive: true, force: true });
}
