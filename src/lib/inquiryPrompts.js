import { byCase } from './surveyBank.js';
import { classifyPattern, inquiries, inquiryRoute, isScenario, permitsExplanation } from './surveyInquiries.js';
import { decided } from './surveyRelations.js';

const decisions = { yes: '支持', no: '不支持', unsure: '我拿不准', reject: '我不接受这个前提' };

function situation(kind, { scene, question }) {
  return { kind, scene, question, options: decisions };
}

function compareGrid(grid, rows) {
  const [a, b, c, d] = rows.map(row => row.choice);
  if (!a) return situation('scenario', grid.first);
  if (!b) return situation('contrast', grid.second);
  if (a === b) {
    const test = a === 'yes' ? grid.both : grid.neither;
    if (!c) return situation('cross', test);
    return { candidate: test[c] };
  }
  if (!c) return situation('cross', grid.cross);
  if (!d) return situation('control', grid.control);
  const pattern = classifyPattern(a, b, c, d);
  return { candidate: grid[pattern]?.[a] };
}

function comparePair(entry, route, rows) {
  const [a, b] = rows.map(row => row.choice);
  if (route === 'mixed') {
    if (!a) return situation('scenario', entry.a);
    if (!b) return situation('contrast', entry.b);
    return { candidate: entry.mixed[a][b] };
  }
  const branch = entry[route];
  if (!a) return situation('scenario', branch);
  if (!b) return situation('contrast', branch[a]);
  return { candidate: branch[a][b] };
}

function clarify(round, survey, assumption) {
  if (!assumption || !round.refs.includes(assumption.ref)) return null;
  const { question, assumeA, assumeB } = assumption;
  const scene = byCase.get(assumption.ref).statement;
  const original = survey.answers[assumption.ref].choice;
  const response = round.trail.find(row => row.kind === 'assumption');
  if (!response) return {
    kind: 'assumption', scene, question, original,
    options: { assumeA, assumeB, neutral: '当时没有作这个假设', forgotten: '记不清了', other: '我有其他理解' },
  };
  if (!['assumeA', 'assumeB'].includes(response.choice) || round.trail.at(-1) !== response) return null;
  const alternative = response.choice === 'assumeA' ? assumeB : assumeA;
  return {
    kind: 'given', scene: scene + '这次假定' + alternative + '。', original, alternative,
    question: '在这个条件下，你支持原题中的主张吗？', options: decisions,
  };
}

function interpretation(candidate) {
  const options = {
    separate: '我有不同的理由', exception: '我愿意保留例外',
    incomparable: '这些考虑无法比较', open: '我还说不清',
  };
  if (!candidate) return {
    kind: 'unresolved', scene: '', question: '你怎么看这几次判断的关系？',
    options: { independent: '我会分开判断', ...options },
  };
  return {
    kind: 'interpret', scene: candidate + '。', question: '这能解释你在新情境中的选择吗？',
    options: {
      applies: '能，我也会用它判断类似的事', limited: '只适用于刚才这几件事',
      mismatch: '我的理由和这条解释不同', separate: '每次选择的理由不同',
      independent: '这些情境不适合类比', incomparable: options.incomparable, open: options.open,
    },
  };
}

export function inquiryPrompt(round, survey) {
  const last = round.trail.at(-1);
  const clarifying = ['assumption', 'given'].includes(last?.kind);
  if (last?.choice === 'skip' || (!clarifying && ['own', 'reject'].includes(last?.choice))) return null;
  if (last?.choice === 'unsure' && last.kind !== 'given') return {
    kind: 'hesitation', scene: '', question: '你犹豫的原因是什么？',
    options: { facts: '还缺少关键信息', equal: '两边同样重要', incomparable: '这些考虑无法比较', open: '我还说不清' },
  };
  if (last && ['interpret', 'unresolved', 'hesitation'].includes(last.kind)) return null;
  const route = inquiryRoute(round, survey);
  if (!route) return null;
  const entry = inquiries.get(round.topic);
  const rows = round.trail.filter(row => isScenario(row.kind));
  if (!rows.every(decided)) return null;
  const next = route === 'grid' ? compareGrid(entry.grid, rows) : comparePair(entry, route, rows);
  if (next.kind) return next;
  const permitted = permitsExplanation(rows.map(row => row.choice));
  return clarify(round, survey, entry.assumption) || interpretation(permitted && next.candidate);
}
