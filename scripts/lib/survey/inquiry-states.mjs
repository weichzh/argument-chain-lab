import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { byCase, byTopic, topics } from '../../../src/lib/surveyBank.js';
import { inferenceBlocked } from '../../../src/lib/surveyEvidence.js';
import { inquiries, inquiryKey, inquiryKinds, inquiryRoute, isScenario } from '../../../src/lib/surveyInquiries.js';
import { currentPrompt, reduceSurvey, restoreSurvey, roundRows } from '../../../src/lib/surveyState.js';
import { inquiryExample } from './inquiry-example.mjs';
import { profile, reportGroup, surveyExcerpt } from '../../../src/lib/surveyReport.js';
import { pressureSummary } from '../../../src/lib/surveySummary.js';
import { publicReport } from '../../../src/lib/reportSnapshot.js';
import { verifyInquiryCatalog } from './inquiry-catalog.mjs';

const privateNote = '我的私人条件是当事人可以退出。';
const outcomes = new Set(['interpret', 'unresolved', 'hesitation']);
const codes = ['yes', 'no'];

export function inquiryState(id, side) {
  const next = inquiryExample(id, side);
  const round = next.rounds[inquiryKey(id)];
  assert.equal(inquiryRoute(round, next), side);
  assert.deepEqual(restoreSurvey(next), next);
  return next;
}

export function submitInquiry(survey, choice, note) {
  const prompt = currentPrompt(survey);
  const next = reduceSurvey(survey, { type: 'submit', id: prompt.id, choice, note });
  assert.notEqual(next, survey, prompt.id + ' ' + choice);
  return next;
}

function expectedExplanation(branch, choices) {
  const [a, b, c, d] = choices;
  if (!branch.first) return branch[a][b];
  if (a === b) return (a === 'yes' ? branch.both : branch.neither)[c];
  if (c === d) return null;
  return (a === c ? branch.context : branch.condition)[a];
}

function expectedNext(entry, branch, trail) {
  const last = trail.at(-1);
  if (!last) return 'scenario';
  if (last.choice === 'skip' || outcomes.has(last.kind)) return null;
  if (last.choice === 'own' && !['assumption', 'given'].includes(last.kind)) return null;
  if (last.kind !== 'given' && last.choice === 'reject') return null;
  if (last.kind !== 'given' && last.choice === 'unsure') return 'hesitation';
  const choices = trail.filter(row => isScenario(row.kind)).map(row => row.choice);
  if (last.kind === 'scenario') return 'contrast';
  if (branch.first && last.kind === 'contrast') return 'cross';
  if (last.kind === 'cross' && choices[0] !== choices[1]) return 'control';
  if (entry.assumption && isScenario(last.kind)) return 'assumption';
  if (last.kind === 'assumption' && ['assumeA', 'assumeB'].includes(last.choice)) return 'given';
  return expectedExplanation(branch, choices) ? 'interpret' : 'unresolved';
}

function verifyPrompt(prompt, entry, branch, trail) {
  const [a, b] = trail.map(row => row.choice);
  if (isScenario(prompt.kind)) {
    const expected = {
      scenario: branch === entry.mixed ? entry.a : branch.first || branch,
      contrast: branch === entry.mixed ? entry.b : branch.second || branch[a],
      cross: a === b ? a === 'yes' ? branch.both : branch.neither : branch.cross,
      control: branch.control,
    }[prompt.kind];
    assert.equal(prompt.scene, expected.scene);
    assert.equal(prompt.question, expected.question);
    assert.deepEqual(Object.keys(prompt.options), ['yes', 'no', 'unsure', 'reject']);
    return;
  }
  if (prompt.kind === 'assumption') {
    assert.equal(prompt.scene, byCase.get(entry.assumption.ref).statement);
    assert.equal(prompt.question, entry.assumption.question);
    return;
  }
  if (prompt.kind === 'given') {
    const opposite = trail.at(-1).choice === 'assumeA' ? 'assumeB' : 'assumeA';
    assert(prompt.scene.includes(entry.assumption[opposite]));
    assert(!prompt.scene.includes(entry.assumption[trail.at(-1).choice]));
    return;
  }
  if (prompt.kind === 'interpret') {
    const choices = trail.filter(row => isScenario(row.kind)).map(row => row.choice);
    assert.equal(prompt.scene, expectedExplanation(branch, choices) + '。');
    for (const choice of ['applies', 'limited', 'separate', 'mismatch', 'independent', 'incomparable', 'open']) {
      assert(prompt.options[choice]);
    }
    return;
  }
  assert.equal(prompt.scene, '');
  assert(!prompt.options.applies && !prompt.options.limited);
}

function verifyImports(excerpts) {
  const input = [...excerpts.values()].map(row => JSON.stringify(row)).join('\n');
  const tested = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `
import sys, json
sys.path.insert(0, 'public/skills/stance-interview/scripts')
from web_record import from_web
from routing import current, track

def reject(data, name, **changes):
    row = data['answers'][-1]
    altered = {**data, 'answers': [*data['answers'][:-1], {**row, **changes}]}
    try:
        from_web("invalid", altered)
    except ValueError:
        rejected.add(name)
        return
    raise AssertionError(name)

rejected = set()
for line in sys.stdin.buffer:
    data = json.loads(line)
    last = data['answers'][-1]
    try:
        state = from_web("trial", data)
        topic = state['topics'][0]
        step = current(state)
        facts = track(state, topic)['facts']
        assert 'rule' not in facts
        if last['choice'] == 'applies':
            assert topic['web']['confirmed'] == last['situation']
            assert step['source']['web']['confirmed'] == last['situation']
            assert step['move'] == 'limit'
        else:
            assert 'confirmed' not in topic['web']
        if last['choice'] in {'skip', 'limited', 'equal', 'independent', 'exception', 'incomparable', 'separate', 'open'}:
            assert step['status'] == 'complete'
        if last['choice'] == 'mismatch':
            assert step['move'] == 'own_reason'
    except Exception:
        print([(r['kind'], r['choice']) for r in data['answers']])
        raise
    first = data['answers'][0]['situation']
    if last['kind'] == 'contrast' and last['choice'] == 'yes':
        reject(data, '重复初答', situation=first)
        reject(data, '情境重复', situation=data['answers'][-2]['situation'])
        reject(data, '选项文字对调', label='不支持')
    if last['kind'] == 'assumption':
        reject(data, '原题错配', situation=data['answers'][1]['situation'])
    if last['kind'] == 'given':
        reject(data, '遗漏原题', situation=last['situation'][len(first):])
        reject(data, '假设未变', situation=first + '这次假定' + data['answers'][-2]['label'] + '。')
    if last['kind'] == 'interpret' and last['choice'] == 'applies':
        reject(data, '误认本人确认', label='我的理由和这条解释不同')
    if last['kind'] in {'interpret', 'unresolved', 'hesitation'}:
        data['answers'].append(last)
        reject(data, '已结束的讨论被接受')
assert len(rejected) == 8, rejected
`], { input, encoding: 'utf8' });
  assert.equal(tested.status, 0, (tested.stdout || '') + (tested.stderr || '') + (tested.error || ''));
}

export function verifyInquiries() {
  const counts = { starts: 0, paths: 0, scenes: 0, reasons: 0, imports: 0, steps: 0 };
  const excerpts = new Map();
  const kinds = new Set();
  const seen = new Set();
  const candidates = new Set();
  for (const topic of topics) {
    const id = topic.id;
    const entry = inquiries.get(id);
    const key = inquiryKey(id);
    for (const side of ['a', 'b', entry.grid ? 'grid' : 'mixed']) {
      counts.starts++;
      const initial = inquiryState(id, side);
      const branch = entry[side];
      const base = reportGroup(initial, topic, false);
      const card = publicReport(initial);
      const headline = profile(initial).headline;
      function visit(state) {
        const round = state.rounds[key];
        const { trail } = round;
        const last = trail.at(-1);
        const expected = expectedNext(entry, branch, trail);
        const prompt = currentPrompt(state);
        assert.equal(prompt?.kind || null, expected, id + ' ' + JSON.stringify(trail));
        assert(trail.length <= 7, id);
        assert.deepEqual(restoreSurvey(state), state);
        assert.deepEqual(state.answers, initial.answers);
        const group = reportGroup(state, topic, false);
        const given = trail.find(row => row.kind === 'given');
        const changed = codes.includes(given?.choice) && given.choice !== initial.answers[entry.assumption.ref].choice;
        assert.equal(group.effect === 'changed', changed);
        assert.equal(group.direction, changed ? null : base.direction);
        assert.equal(group.side, changed ? null : base.side);
        if (base.comparison && !changed && !group.side) assert(['varied', 'conditional'].includes(group.status));
        const personal = group.checks.find(row => ['assumption', 'given'].includes(row.kind) && ['own', 'other'].includes(row.choice));
        if (personal) {
          assert(pressureSummary(group).includes(personal.note || '有其他理解'));
          if (!base.comparison) assert(['open', 'conditional'].includes(group.status));
          const context = personal.kind === 'given' ? personal.alternative : byCase.get(entry.assumption.ref).short;
          assert(pressureSummary(group).includes(context));
        }
        if (changed) assert.equal(group.status, 'conditional');
        if (given?.choice === 'reject') assert(pressureSummary(group).includes('不接受这个补充假设'));
        if (given?.choice === 'unsure') assert(pressureSummary(group).includes('拿不准是否支持'));
        assert.equal(group.principle, last?.choice === 'applies' ? group.checks.at(-1).scene : null);
        assert.equal(reportGroup(state, topic, true).principle, null);
        if (trail.length) {
          const code = trail.map(row => row.kind + '.' + row.choice + (row.choice === 'other' && !row.note ? '.blank' : '')).join('/');
          if (!excerpts.has(code)) excerpts.set(code, surveyExcerpt(state, key));
          const row = group.checks.at(-1);
          assert.equal(row.choice, last.choice);
          if (last.choice === 'applies') {
            assert(pressureSummary(group).includes(row.scene));
            const shared = publicReport(state);
            if (!changed) {
              assert.deepEqual(shared, card);
              assert.equal(profile(state).headline, headline);
            }
            assert(!JSON.stringify(shared).includes(privateNote));
            assert(!JSON.stringify(shared).includes(row.scene));
          } else if (last.choice === 'limited') {
            assert(pressureSummary(group).includes('仅适用于'));
          } else if (last.kind === 'interpret') {
            assert(!pressureSummary(group)?.includes(row.scene));
          }
          if (trail.some(row => row.choice !== 'skip')) assert(inferenceBlocked(state, topic));
        }
        if (!prompt) {
          assert.equal(state.phase, 'result');
          assert(!state.run);
          counts.paths++;
          return;
        }
        counts.steps++;
        kinds.add(prompt.kind);
        assert.equal(state.phase, 'pressure');
        assert.equal(prompt.topic, id);
        assert(!group.principle);
        verifyPrompt(prompt, entry, branch, trail);
        if (['given', 'assumption'].includes(prompt.kind)) assert.equal(prompt.original, initial.answers[entry.assumption.ref].choice);
        if (isScenario(prompt.kind)) seen.add(prompt.scene);
        if (prompt.kind === 'interpret') candidates.add(prompt.scene);
        if (prompt.kind !== 'interpret') {
          assert.equal(reduceSurvey(state, { type: 'submit', id: prompt.id, choice: 'applies', note: '' }), state);
        }
        assert.equal(reduceSurvey(state, { type: 'submit', id: prompt.id, choice: 'own', note: '' }), state);
        for (const choice of [...Object.keys(prompt.options), 'skip', 'own']) {
          if (choice === 'other') visit(submitInquiry(state, choice, ''));
          const note = ['own', 'applies', 'other'].includes(choice) ? privateNote : '';
          const next = submitInquiry(state, choice, note);
          assert.equal(next.rounds[key].trail.length, trail.length + 1);
          if (codes.includes(choice)) {
            const decided = roundRows(next, next.rounds[key]).at(-1);
            assert.equal(decided.scene, prompt.scene);
          }
          visit(next);
        }
      }
      visit(initial);
    }
  }
  assert.deepEqual([...kinds].sort(), Object.keys(inquiryKinds).sort());
  const catalog = verifyInquiryCatalog(inquiries);
  assert.equal(seen.size, catalog.scenes);
  assert.equal(candidates.size, catalog.reasons);
  verifyImports(excerpts);
  return { ...counts, scenes: seen.size, reasons: candidates.size, imports: excerpts.size };
}
