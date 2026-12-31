import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { interviewArchive } from './interview-package.mjs';
import { answerStance, newStanceTest, readStanceTest } from '../src/lib/stanceTest.js';
import { currentPrompt, newSurvey, reduceSurvey } from '../src/lib/surveyState.js';
import { surveyExcerpt } from '../src/lib/surveyReport.js';
import { stanceExcerpt, stanceReport, stanceExport } from '../src/lib/stanceReport.js';

const temp = mkdtempSync(join(tmpdir(), 'stance-interview-test-'));
const installed = join(temp, 'stance-interview');
const home = join(temp, 'private');
const program = join(installed, 'scripts', 'interview.py');
const python = process.platform === 'win32' ? 'python' : 'python3';
const settings = { cwd: temp, env: { ...process.env, STANCE_INTERVIEW_HOME: home }, encoding: 'utf8' };
let calls = 0;

function run(args, input, failed = false) {
  calls++;
  const result = spawnSync(python, [program, ...args], { ...settings, input: JSON.stringify(input) });
  if (result.error) throw result.error;
  assert.equal(result.status, failed ? 1 : 0, result.stderr || result.stdout);
  const data = JSON.parse(result.stdout);
  assert.equal(Boolean(data.error), failed);
  return data;
}

const start = (...items) => run(['new', '--seed'], { items });
const single = item => run(['new', '--seed', '--single'], { items: [item] });
const importTopic = data => run(['new', '--web'], data);
const stored = task => readFileSync(join(home, task.session + '.json'), 'utf-8');
const next = task => run(['next', task.session]);
const report = task => run(['summary', task.session]).topics;
const frame = (task, change) => run(['frame', task.session], { turn: task.turn, change });
const reply = (task, answer) => run(['reply', task.session], { turn: task.turn, answer });
const send = (task, signal, quote) => reply(task, { signal, quote });
const refuse = (task, command, data) => {
  const before = stored(task);
  run([command, task.session], data, true);
  assert.equal(stored(task), before);
};

const fine = {
  topic: '公开侮辱是否罚款', quote: '我赞成罚款，因为这能减少公开侮辱。',
  decision: '赞成罚款', effect: '能减少公开侮辱',
};
const grant = {
  topic: '生活补贴', quote: '我愿意普发，担心资格审查漏掉临时工。',
  decision: '我愿意普发', concern: '资格审查漏掉临时工', role: '临时工',
};
const city = { topic: '封路', quote: '我同意先封路。', decision: '同意先封路' };

function testBasisAndReconsideration() {
  let task = single(fine);
  assert.equal(task.move, 'effect');
  assert.equal(task.action, 'frame');
  refuse(task, 'reply', { turn: 1, answer: { quote: '我还没看到题目' } });
  refuse(task, 'frame', { turn: 1, change: '罚款无效。还会支持吗？' });
  refuse(task, 'frame', { turn: 1, change: '罚款无效', move: 'cost' });
  task = frame(task, '罚款并没有减少公开侮辱');
  assert.deepEqual(next(task), task);
  refuse(task, 'frame', { turn: 1, change: '别的假设' });
  refuse(task, 'reply', { turn: 1, answer: { quote: '我还是支持', rule: '政府有责任管理言论' } });
  task = send(task, 'same', '我仍然支持罚款');
  assert.equal(task.move, 'remaining');
  refuse(task, 'reply', { turn: 1, answer: { quote: '我仍然支持罚款' } });
  task = reply(task, { quote: '还得给受辱的人一个交代。', rule: '给受辱的人一个交代' });
  assert.equal(task.move, 'alternative');
  assert.equal(task.source.previous.quote, '还得给受辱的人一个交代。');
  assert.equal(task.source.quote, fine.quote);
  refuse(task, 'frame', { turn: 3, change: '罚款并没有减少公开侮辱。' });
  task = frame(task, '公开道歉也能给受辱的人一个交代');
  task = send(task, 'changed', '那我不要求罚款了。');
  assert.equal(task.move, 'difference');
  assert.equal(report(task)[0].original_now, fine.quote);
  task = reply(task, { signal: 'revise', quote: '原来的情况我也改成反对罚款。', decision: '改成反对罚款' });
  assert.equal(task.status, 'complete');
  const [finding] = report(task);
  assert.equal(finding.initial.quote, fine.quote);
  assert.equal(finding.original_now, '原来的情况我也改成反对罚款。');
  assert.equal(finding.dialogue.length, 4);
  assert.deepEqual(next(task), task);
}

function testRotation() {
  let task = start(fine, grant, city);
  assert.equal(task.move, 'effect');
  assert(!JSON.stringify(task).includes(grant.topic));
  task = send(frame(task, '未能减少侮辱'), 'same', '我还是支持');
  assert.equal(task.move, 'remaining');
  task = reply(task, { quote: '受辱者需要一个交代', rule: '受辱者需要一个交代' });
  assert.equal(task.id, 2);
  assert.equal(task.move, 'relief');
  assert(!JSON.stringify(task).includes('罚款'));
  task = send(frame(task, '审查能覆盖所有临时工'), 'decline', '这个我不想聊。');
  assert.equal(task.id, 3);
  assert.equal(task.move, 'reason');
  task = send(task, 'exception', '我愿意对这件事用不同标准。');
  assert.equal(task.id, 1);
  assert.equal(task.move, 'alternative');
  assert.equal(task.source.previous.quote, '受辱者需要一个交代');
  task = reply(frame(task, '公开更正也能给受辱者交代'), { signal: 'skip' });
  assert.equal(task.status, 'complete');
  const results = report(task);
  assert.equal(results[1].dialogue.length, 1);
  assert.equal(results[1].dialogue[0].answer.signal, 'decline');
  assert.equal(results[2].dialogue[0].answer.signal, 'exception');
  assert.deepEqual(results[0].dialogue.at(-1).answer, { signal: 'skip' });
}

function testUnpromptedReasons() {
  for (const [item, change] of [[fine, '罚款不能减少公开侮辱'], [grant, '申请不会漏掉任何临时工']]) {
    const changed = send(frame(single(item), change), 'changed', '那我就不坚持原来的做法了。');
    assert.equal(changed.status, 'complete');
    assert.equal(report(changed)[0].original_now, item.quote);
  }
  let task = single(fine);
  task = reply(frame(task, '处罚没有减少侮辱'), {
    signal: 'same', quote: '我仍然支持，因为需要给对方一个交代。', rule: '需要给对方一个交代',
  });
  assert.equal(task.move, 'alternative');
  assert.equal(task.source.previous.quote, '我仍然支持，因为需要给对方一个交代。');
  task = reply(frame(task, '一封公开道歉信也能给对方交代'), {
    signal: 'changed', quote: '不用罚了，我在意的是给对方一个交代。', rule: '我在意的是给对方一个交代',
  });
  assert.equal(task.status, 'complete');
  assert.equal(report(task)[0].original_now, fine.quote);
  task = start(fine, { topic: '公交票价', quote: '支持降价，因为能鼓励大家坐公交。', effect: '鼓励大家坐公交', decision: '支持降价' });
  task = send(frame(task, '处罚没有减少侮辱'), 'unresolved', '我先保留');
  assert.equal(task.id, 2);
  assert.equal(task.move, 'cost');
  refuse(task, 'frame', { turn: task.turn, change: '处罚没有减少侮辱' });
  task = frame(task, '降价会减少公交车的夜间班次');
  assert.equal(run(['pause', task.session]).status, 'paused');
  assert.deepEqual(run(['resume', task.session]), task);
  task = reply(task, { signal: 'skip' });
  assert.equal(task.status, 'complete');
}

function testAmendment() {
  let task = start(fine, grant);
  task = send(frame(task, '公开侮辱并没有减少'), 'exception', '我接受这次区别对待。');
  task = frame(task, '临时工都能自动领到补贴');
  const index = run(['topics', task.session]);
  assert.deepEqual(index.topics, [{ id: 1, topic: fine.topic }, { id: 2, topic: grant.topic }]);
  assert.equal(index.turn, task.turn);
  const request = { turn: task.turn, id: 1, answer: { signal: 'revise', quote: '原来我赞成罚款，现在我反对。', decision: '现在我反对' } };
  refuse(task, 'amend', { ...request, id: 3 });
  const revised = run(['amend', task.session], request);
  assert.deepEqual(revised, { ...task, turn: task.turn + 1 });
  refuse(task, 'amend', request);
  refuse(task, 'reply', { turn: task.turn, answer: { quote: '过期的回复' } });
  assert.equal(report(revised)[0].original_now, request.answer.quote);
  assert.deepEqual(report(revised)[1].dialogue, []);
  task = reply(revised, { signal: 'skip' });
  assert.equal(task.status, 'complete');
  const after = run(['topics', task.session]);
  const amended = run(['amend', task.session], { ...request, turn: after.turn, id: 2,
    answer: { signal: 'revise', quote: '关于补贴，我收回最初的选择。' } });
  assert.equal(amended.status, 'complete');
  assert.equal(report(amended)[1].original_now, '关于补贴，我收回最初的选择。');
}

function testVoluntaryClarification() {
  let task = start(fine, grant);
  task = send(frame(task, '罚款不能减少侮辱'), 'same', '我仍然支持。');
  task = send(task, 'qualify', '我想先补个条件。');
  assert.equal(task.id, 1);
  assert.equal(task.move, 'boundary');
  task = send(task, 'said', '要先给当事人解释的机会。');
  assert.equal(task.id, 2);
  task = reply(frame(task, '临时工不再需要收入证明'), { signal: 'skip' });
  assert.equal(task.id, 1);
  task = send(frame(task, '罚款会让一部分人不敢提出批评'), 'reject', '这个假定有问题。');
  assert.equal(task.move, 'clarify');
  task = send(task, 'unresolved', '批评和侮辱很难划清，我暂且不下结论。');
  assert.equal(task.status, 'complete');
}

function testNaturalReplies() {
  let task = run(['new']);
  assert.equal(task.move, 'open');
  task = run(['reply', task.session], { turn: task.turn, items: [{ topic: '夜间公交', quote: '我想给夜班工人多一点选择。' }] });
  assert.equal(task.move, 'broaden');
  task = reply(task, { signal: 'skip' });
  assert.equal(task.move, 'reason');
  task = send(task, 'qualify', '我还要加个条件。');
  assert.equal(task.move, 'boundary');
  task = send(task, 'unresolved', '我还不确定具体要多晚，先放着。');
  assert.equal(task.status, 'complete');
  assert.equal(report(task)[0].dialogue.at(-1).answer.signal, 'unresolved');
  task = single({
    topic: '公布住址', signal: 'unsure', quote: '我很想让他们付出代价，但我不愿意让家属跟着遭殃。',
    concern: '我不愿意让家属跟着遭殃', pair: ['我很想让他们付出代价', '我不愿意让家属跟着遭殃'],
  });
  assert.equal(task.move, 'relief');
  task = send(frame(task, '家属的生活完全不受影响'), 'reject', '这个条件没法成立。');
  assert.equal(task.move, 'clarify');
  task = send(task, 'decline', '我不愿比较这两件事。');
  assert.equal(task.status, 'complete');
  assert.equal(report(task)[0].dialogue.at(-1).answer.signal, 'decline');
  task = single({ topic: '开闸', quote: '我想知道下游还有没有人。', signal: 'missing' });
  task = send(frame(task, '下游人员已经撤离'), 'said', '那我会开闸。');
  const [evidence] = report(task);
  assert.equal(evidence.original_now, '我想知道下游还有没有人。');
  assert.equal(evidence.dialogue[0].answer.quote, '那我会开闸。');
  assert.equal(task.status, 'complete');
}

function testScopeAndStopping() {
  let task = single({ ...city, signal: 'norm' });
  assert.equal(task.move, 'scope');
  task = send(task, 'plural', '我觉得另一种做法也正当。');
  assert.equal(task.move, 'comparison');
  task = send(task, 'incomparable', '这两个理由无法比较。');
  assert.equal(task.status, 'complete');
  assert.equal(report(task)[0].dialogue.at(-1).answer.signal, 'incomparable');
  task = single({ topic: '安置', quote: '想保住大家的工作，也想改善空气。', pair: ['保住大家的工作', '改善空气'] });
  assert.equal(task.move, 'tradeoff');
  task = send(frame(task, '短期停产是唯一能达标的办法'), 'explore', '有没有两边都在意的原因？');
  assert.equal(task.move, 'common');
  task = send(task, 'independent', '我觉得这是两件事，先这样。');
  assert.equal(task.status, 'complete');
  task = single({ ...city, signal: 'unsure' });
  assert.equal(task.move, 'uncertainty');
  assert.equal(run(['pause', task.session]).status, 'paused');
  refuse(task, 'reply', { turn: task.turn, answer: { quote: '过期的回答' } });
  assert.deepEqual(run(['resume', task.session]), task);
  assert.equal(run(['end', task.session]).status, 'ended');
  assert.equal(next(task).status, 'ended');
  refuse(task, 'resume');
  assert.deepEqual(report(task)[0].dialogue, []);
  task = single(fine);
  task = frame(task, null);
  assert.equal(task.move, 'cost');
  task = frame(task, null);
  assert.equal(task.status, 'complete');
  assert.deepEqual(report(task)[0].dialogue, []);
}

function webEntries(choices) {
  let state = newStanceTest();
  for (const pick of choices) {
    const { current } = readStanceTest(state);
    const answer = typeof pick === 'string' ? { choice: pick, note: '' } : pick;
    const next = answerStance(state, { key: current.key, ...answer });
    assert.notEqual(next, state, `Unexpected ${answer.choice} at ${current.kind}`);
    state = next;
  }
  return readStanceTest(state).entries;
}

function testWebContinuation() {
  const web = choices => stanceExcerpt(stanceReport(webEntries(choices)).rounds.at(-1));
  const yes = Array(8).fill('yes');
  const alternating = Array(4).fill(['yes', 'no']).flat();
  const grantRecord = web([...yes, 'practical', 'no']);
  let task = importTopic(grantRecord);
  assert.equal(task.move, 'difference');
  assert.equal(task.source.decision, '每人领 300 元');
  assert.equal(task.source.web.last.label, '低收入者领 900 元');
  assert.equal(task.source.web.prior.label, '补贴申请容易漏掉需要帮助的人');
  assert(task.source.web.tested.includes('relief'));
  assert(!stored(task).includes('举牌'));
  assert.deepEqual(next(task), task);
  assert.equal(run(['pause', task.session]).status, 'paused');
  assert.deepEqual(run(['resume', task.session]), task);
  task = send(task, 'said', '不用申请就不担心有人漏领。');
  assert.equal(task.status, 'complete');
  assert.equal(report(task)[0].original_now, '每人领 300 元');
  assert.deepEqual(report(task)[0].initial.web.answers, grantRecord.answers);
  task = importTopic(web([...Array(8).fill('no'), 'practical', 'no']));
  assert.equal(task.move, 'remaining');
  assert.match(task.question, /学校能准确识别/);
  assert.equal(task.source.decision, '给所有孩子各上一节');
  task = reply(task, { quote: '我不希望孩子被公开区分家境。', concern: '不希望孩子被公开区分家境' });
  assert.equal(task.move, 'alternative');
  const fineStart = [...yes, 'exception', 'skip', 'outcome', 'yes'];
  task = importTopic(web([...yes, 'exception', 'skip', 'neither']));
  assert.equal(task.move, 'own_reason');
  task = reply(task, { quote: '公开言论要守住一条底线。', rule: '公开言论要守住一条底线' });
  assert.equal(task.move, 'cost');
  task = importTopic(web([...fineStart, 'neither']));
  assert.equal(task.move, 'own_reason');
  task = reply(task, { quote: '我希望有人正式回应受害者。', rule: '正式回应受害者' });
  assert.equal(task.move, 'alternative');
  const unsure = Array(8).fill('unsure');
  assert.equal(importTopic(web([...unsure, 'facts', 'unsure'])).move, 'after_evidence');
  assert.equal(importTopic(web([...unsure, 'explore', 'guides', 'unsure'])).move, 'after_common');
  assert.equal(importTopic(web([...unsure, 'explore', 'decline'])).move, 'clarify');
  task = importTopic(web([...fineStart, 'other']));
  assert.equal(task.move, 'alternative');
  assert.match(task.source.web.last.label, /一个交代/);
  refuse(task, 'frame', { turn: 1, change: '罚款并没有减少这类侮辱' });
  task = frame(task, '公开道歉也能给受辱者一个交代');
  task = send(task, 'unresolved', '我还没想好。');
  assert.equal(task.status, 'complete');
  task = importTopic(web([...fineStart, 'other', 'no']));
  assert.equal(task.move, 'difference');
  assert(task.source.web.tested.includes('alternative'));
  assert.match(task.source.web.last.situation, /公开道歉/);
  assert.equal(report(task)[0].original_now, '支持罚款');
  const mirror = [...alternating, 'skip', 'no'];
  task = importTopic(web([...mirror, 'revise', 'no']));
  assert.equal(task.move, 'conditional');
  assert.equal(task.source.decision, '反对工人否决');
  assert.equal(report(task)[0].initial.quote, '支持工人否决');
  assert.equal(report(task)[0].original_now, '反对工人否决');
  const reserved = [
    [...alternating, 'no', 'plural', 'incomparable'],
    [...mirror, 'exception'],
    [...yes, 'exception'],
    [...yes, 'skip'],
    [...Array(8).fill('unsure'), 'explore', 'explains'],
    [...Array(8).fill('unsure'), 'open'],
  ];
  for (const path of reserved) {
    task = importTopic(web(path));
    assert.equal(task.status, 'complete');
    assert.deepEqual(next(task), task);
    assert.equal(report(task)[0].dialogue.length, 0);
  }
  const custom = '除非已经有具体受害者。';
  const customPath = [{ note: '应该区分公开批评和侮辱。', choice: 'yes' }, ...Array(7).fill('skip'), 'qualify', { note: custom, choice: 'own' }];
  task = importTopic(web(customPath));
  assert.equal(task.move, 'example');
  assert.equal(task.source.web.last.note, custom);
  const number = run(['list']).sessions.length;
  run(['new', '--web'], stanceExport(webEntries(yes), false), true);
  run(['new', '--web'], { ...grantRecord, focus: -1 }, true);
  run(['new', '--web'], { ...grantRecord, move: 'common' }, true);
  run(['new', '--web'], { ...grantRecord, answers: [...grantRecord.answers, ...web(customPath).answers] }, true);
  run(['new', '--web'], { ...grantRecord, answers: grantRecord.answers.slice(0, 2) }, true);
  assert.equal(run(['list']).sessions.length, number);
}

function testSurveyContinuation() {
  function profile(choices) {
    let survey = newSurvey('proposition');
    while (survey.phase === 'opening') {
      const { id } = currentPrompt(survey);
      survey = reduceSurvey(survey, { type: 'submit', id, choice: choices[id] || 'yes', note: '' });
    }
    return survey;
  }
  function topicRecord(start, topic, choices, challenge = false) {
    let survey = reduceSurvey(start, { type: 'pressure', topic, challenge });
    for (const choice of choices) {
      const { id } = currentPrompt(survey);
      survey = reduceSurvey(survey, { type: 'submit', id, choice, note: '' });
    }
    return surveyExcerpt(survey, topic + (challenge ? '/critique' : ''));
  }
  const fromWeb = record => run(['new', '--web'], record);
  const first = choice => reduceSurvey(newSurvey(), { type: 'submit', id: 'power.main', choice, note: '' });
  const initial = choice => reduceSurvey(first(choice), { type: 'report' });
  const qualified = topicRecord(initial('unsure'), 'power', ['depends', 'factor1', 'b']);
  const clarification = fromWeb(qualified);
  assert.equal(clarification.source.quote, '我拿不准');
  assert.deepEqual(clarification.source.web.original, qualified.answers[0]);
  assert.equal(clarification.source.web.last.label, qualified.answers[0].options.b);
  assert.equal(clarification.source.web.prior.kind, 'factor');
  assert.equal(clarification.move, 'conditional');
  for (const choices of [['alternative1'], ['leaning', 'b'], ['missing', 'factor2'], ['neither'], ['indifferent']]) {
    const record = topicRecord(initial('unsure'), 'power', choices);
    assert.equal(fromWeb(record).source.web.last.label, record.answers.at(-1).label);
  }
  const specific = topicRecord(initial('b'), 'power', ['a', 'depends']);
  assert.equal(fromWeb(specific).source.decision, specific.answers[0].options.b);
  const independent = reduceSurvey(initial('a'), { type: 'pressure', topic: 'power', inquiry: true });
  const selected = reduceSurvey(independent, { type: 'submit', id: currentPrompt(independent).id, choice: 'yes', note: '' });
  const scenes = surveyExcerpt(selected, 'power/inquiry');
  assert.equal(fromWeb(scenes).source.web.last.kind, 'scenario');
  const malformed = structuredClone(qualified);
  malformed.answers[0].label = qualified.answers[0].options.a;
  run(['new', '--web'], malformed, true);
  run(['new', '--web'], { ...qualified, answers: qualified.answers.filter(row => row.kind !== 'factor') }, true);
  const freeSpeech = profile({ 'power.1': 'no', 'power.2': 'yes', 'power.3': 'no', 'speech.2': 'no', 'income.2': 'no', 'market.3': 'no' });
  const joint = topicRecord(freeSpeech, 'power', ['a']);
  const task = fromWeb(joint);
  assert.equal(task.move, 'conditional');
  assert.equal(task.source.decision, joint.answers[2].label);
  assert.equal(task.source.topic, '市长的演讲禁令');
  assert.equal(task.source.web.original.label, joint.answers[0].label);
  assert.match(task.source.scene, /高票连任/);
  assert.equal(task.source.web.related[0].label, joint.answers[1].label);
  assert.equal(task.source.web.last.kind, 'conflict');
  assert(!stored(task).includes('地铁站'));
  assert(!stored(task).includes('expected'));
  assert.deepEqual(next(task), task);
  assert.equal(run(['pause', task.session]).status, 'paused');
  assert.deepEqual(run(['resume', task.session]), task);
  const end = send(task, 'decline', '这件事先停一下。');
  assert.equal(end.status, 'complete');
  assert.equal(report(end)[0].original_now, joint.answers[2].label);
  assert.equal(report(end)[0].dialogue[0].answer.quote, '这件事先停一下。');
  const guided = topicRecord(freeSpeech, 'power', ['a', 'plural', 'explore', 'guides']);
  const continuation = fromWeb(guided);
  assert.equal(continuation.move, 'example');
  assert.deepEqual(continuation.source.web.earlier, guided.answers.slice(2, 4));
  assert.equal(continuation.source.web.prior.kind, 'comparison');
  assert.equal(continuation.source.web.last.kind, 'shared');
  const mandate = profile({ 'power.2': 'no', 'power.3': 'yes' });
  assert.equal(fromWeb(topicRecord(mandate, 'power', ['no'])).move, 'difference');
  assert.equal(fromWeb(topicRecord(mandate, 'power', ['no', 'condition'])).move, 'scope');
  const changedRecord = topicRecord(mandate, 'power', ['no', 'revise']);
  const changedTask = fromWeb(changedRecord);
  assert.equal(changedTask.move, 'interpretation');
  assert.deepEqual(changedTask.source.web.original, changedRecord.answers[0]);
  assert.equal(changedTask.source.decision, undefined);
  assert.equal(report(changedTask)[0].original_now, changedRecord.answers.at(-1).label);
  const both = fromWeb(topicRecord(freeSpeech, 'power', ['b', 'plural']));
  assert.equal(both.move, 'comparison');
  assert.doesNotMatch(both.question, /两种做法都说得通/);
  assert.equal(fromWeb(topicRecord(freeSpeech, 'income', ['outcome', 'yes', 'otherRule'])).move, 'own_reason');
  const disagreement = topicRecord(freeSpeech, 'power', ['concept'], true);
  assert.equal(fromWeb(disagreement).move, 'interpretation');
  const effect = topicRecord(freeSpeech, 'income', ['outcome', 'no']);
  const different = fromWeb(effect);
  assert.equal(different.move, 'difference');
  assert.equal(report(different)[0].original_now, effect.answers[0].label);
  assert.equal(different.source.web.last.label, effect.answers.at(-1).label);
  const split = profile({});
  const record = surveyExcerpt(split, 'power');
  assert.equal(fromWeb(record).move, 'contrast');
  for (const choice of ['exception', 'incomparable', 'skip', 'open']) {
    const stopped = fromWeb(topicRecord(split, 'power', [choice]));
    assert.equal(stopped.status, 'complete');
    assert.deepEqual(report(stopped)[0].dialogue, []);
  }
  const trial = profile({ 'trial.1': 'unsure', 'trial.2': 'yes', 'trial.5': 'no' });
  const missing = fromWeb(topicRecord(trial, 'trial', ['facts', 'delay']));
  assert.equal(missing.move, 'evidence');
  assert.match(missing.source.web.last.label, /逾期/);
  const otherFact = fromWeb(topicRecord(trial, 'trial', ['facts', 'different']));
  assert.equal(otherFact.move, 'missing_fact');
  const additional = topicRecord(trial, 'trial', ['facts', 'delay']);
  additional.answers.at(-1).choice = 'fact12';
  assert.equal(fromWeb(additional).move, 'evidence');
  for (const key of ['fact', 'fact0', 'fact01', 'fact1a', 'wrong']) {
    additional.answers.at(-1).choice = key;
    run(['new', '--web'], additional, true);
  }
  const oldJoint = structuredClone(joint);
  delete oldJoint.subject;
  assert.equal(fromWeb(oldJoint).move, 'conditional');
  run(['new', '--web'], { ...record, subject: '不属于这次回答的情境' }, true);
  const bad = structuredClone(record);
  bad.answers[1].topic = '另一主题';
  run(['new', '--web'], bad, true);
  run(['new', '--web'], { ...joint, predicted: 'b' }, true);
  run(['new', '--web'], freeSpeech, true);
}

function testAdaptiveVersionThreeImport() {
  const topic = '大型企业所有权';
  const answers = [
    {
      kind: 'opening', topic, situation: '', question: '大型企业应由谁所有？',
      choice: 'A', label: '由私人所有', note: '',
    },
    {
      kind: 'followup', topic, situation: '某地只有一家供水企业。', question: '谁应当持有这家企业？',
      choice: 'B', label: '由社会共同所有', note: '供水要单独考虑。',
    },
  ];
  const task = importTopic({ schema: 'stance-interview-topic', version: 3, topic, answers });
  assert.equal(task.move, 'example');
  assert.equal(task.source.decision, answers[0].label);
  assert.deepEqual(task.source.web.original, answers[0]);
  assert.deepEqual(task.source.web.last, answers[1]);
  assert.deepEqual(report(task)[0].initial.web.answers, answers);
}

function testThreeChoiceContinuation() {
  const topic = '大型企业所有权';
  const opening = {
    kind: 'opening', topic, situation: '', question: '大型企业都应由私人所有。',
    choice: 'no', label: '不支持', note: '关键行业要另外考虑。',
  };
  const endorsed = {
    kind: 'followup', topic, situation: '某地只有一家供水企业。',
    question: '这家供水企业应由社会共同所有吗？',
    choice: 'yes', label: '支持', note: ' 供水的替代选择太少。\n民生影响也大。 ',
  };
  const unsure = {
    kind: 'followup', topic, situation: '', question: '供水企业应交给职工共同所有吗？',
    choice: 'unsure', label: '不确定', note: '',
  };
  const record = { schema: 'stance-interview-topic', version: 4, topic, answers: [opening, endorsed, unsure] };
  const task = importTopic(record);
  assert.equal(task.move, 'example');
  assert.equal(task.source.quote, endorsed.note);
  assert.equal(task.source.scene, [endorsed.situation, endorsed.question].join('\n'));
  assert.equal(task.source.web.focus, 1);
  assert.deepEqual(task.source.web.last, unsure);
  assert.deepEqual(task.source.web.answers, record.answers);
  assert.deepEqual(next(task), task);
  run(['pause', task.session]);
  assert.deepEqual(run(['resume', task.session]), task);
  const end = send(task, 'decline', '这次先谈到这里。');
  assert.equal(end.status, 'complete');
  const [result] = report(end);
  assert.deepEqual(result.initial.web.answers, record.answers);
  assert.equal(result.initial.web.focus, 1);
  assert.equal(result.original_now, endorsed.label);
  assert.equal(result.dialogue[0].answer.quote, '这次先谈到这里。');

  const accepted = importTopic({ ...record, answers: [opening, { ...endorsed, note: '' }] });
  assert.equal(accepted.move, 'reason');
  assert.equal(accepted.source.scene, task.source.scene);
  const rejected = importTopic({
    ...record, answers: [opening, { ...endorsed, choice: 'no', label: '不支持', note: '' }],
  });
  assert.equal(rejected.move, 'own_reason');
  assert.equal(rejected.source.decision, undefined);
  const undecided = importTopic({
    ...record, answers: [{ ...unsure, kind: 'opening' }],
  });
  assert.equal(undecided.move, 'uncertainty');
  assert.equal(undecided.source.decision, undefined);
  const answers = [
    opening,
    ...Array.from({ length: 63 }, (_, index) => ({ ...unsure, question: `第 ${index + 1} 项具体问题？` })),
  ];
  const longest = importTopic({ ...record, answers });
  assert.deepEqual(longest.source.web.answers, answers);
  assert.deepEqual(report(longest)[0].initial.web.answers, answers);

  const count = run(['list']).sessions.length;
  for (const bad of [
    { ...record, version: '4' },
    { ...record, schema: 'full-survey' },
    { ...record, focus: 1 },
    { ...record, subject: topic },
    { ...record, answers: [] },
    { ...record, answers: [...answers, unsure] },
    { ...record, answers: [endorsed] },
    { ...record, answers: [opening, opening] },
    { ...record, answers: [opening, { ...endorsed, topic: '其他议题' }] },
    { ...record, answers: [opening, { ...endorsed, label: '不支持' }] },
    { ...record, answers: [opening, { ...endorsed, choice: 'a' }] },
    { ...record, answers: [opening, { ...endorsed, question: ' ' }] },
    { ...record, answers: [opening, { ...endorsed, situation: null }] },
    { ...record, answers: [opening, { ...endorsed, note: null }] },
    { ...record, answers: [opening, { ...endorsed, note: undefined }] },
    { ...record, answers: [opening, { ...endorsed, options: {} }] },
  ]) {
    run(['new', '--web'], bad, true);
  }
  assert.equal(run(['list']).sessions.length, count);
}

function testBlindCheck() {
  const item = { topic: '封路', quote: '我是行人，我同意先封路。', decision: '同意先封路', role: '行人' };
  let task = single(item);
  assert.equal(task.move, 'reason');
  task = send(task, 'said', '我更在意通行安全。');
  assert.equal(task.move, 'role');
  task = frame(task, '行人换成在沿街开店的商户');
  task = send(task, 'same', '即便这样我也赞成先封路。');
  assert.equal(task.move, 'cost');
  task = frame(task, '行人要多绕行两公里');
  assert.equal(JSON.parse(stored(task)).pending.prediction.expected, 'same');
  assert.deepEqual(JSON.parse(stored(task)).pending.prediction.prior_turns, [2]);
  assert(!JSON.stringify(task).includes('prediction'));
  assert(!JSON.stringify(next(task)).includes('expected'));
  assert.deepEqual(report(task)[0].checks, []);
  run(['pause', task.session]);
  assert.deepEqual(run(['resume', task.session]), task);
  task = send(task, 'changed', '那就只封半幅道路。');
  const result = run(['summary', task.session]);
  assert.equal(result.topics[0].checks[0].matched, false);
  assert.equal(result.topics[0].original_now, item.quote);
  assert.deepEqual(result.progress, { topics: 1, examined: 1, compared: 1 });
}

async function testConcurrentSubmissions() {
  const task = single(city);
  const compete = quote => new Promise((resolve, reject) => {
    const child = spawn(python, [program, 'reply', task.session], settings);
    child.on('error', reject);
    child.on('close', resolve);
    child.stdin.end(JSON.stringify({ turn: task.turn, answer: { quote, signal: 'unresolved' } }));
  });
  const statuses = await Promise.all([compete('还不清楚'), compete('下次再说')]);
  assert.deepEqual(statuses.sort(), [0, 1]);
  assert.equal(report(task)[0].dialogue.length, 1);
  assert(['还不清楚', '下次再说'].includes(report(task)[0].dialogue[0].answer.quote));
}

try {
  const zip = await interviewArchive();
  assert.deepEqual(zip, await interviewArchive());
  for (const [name, bytes] of Object.entries(unzipSync(zip))) {
    const path = join(temp, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  assert.deepEqual(run(['list']), { sessions: [] });
  testBasisAndReconsideration();
  testRotation();
  testUnpromptedReasons();
  testAmendment();
  testVoluntaryClarification();
  testNaturalReplies();
  testScopeAndStopping();
  testWebContinuation();
  testSurveyContinuation();
  testAdaptiveVersionThreeImport();
  testThreeChoiceContinuation();
  testBlindCheck();
  await testConcurrentSubmissions();
  assert.deepEqual(readdirSync(installed, { recursive: true }).filter(path => path.endsWith('.json')), [join('assets', 'protocol.json')]);
  const sessions = run(['list']).sessions;
  for (const { session } of sessions) {
    const path = join(home, session + '.json');
    if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o077, 0);
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).session, session);
  }
  assert(!JSON.stringify(sessions).includes('罚款'));
  console.log(`Stance interview: ${sessions.length} isolated sessions, ${calls + 2} CLI calls, concurrent writes and ZIP verified.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
