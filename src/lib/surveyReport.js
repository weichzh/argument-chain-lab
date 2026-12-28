import { concreteCondition, jointFinding, recordedChoice, roundProof, quote } from './surveyFindings.js';
import { matchSchools } from './surveyMatch.js';
import {
  answered, answerLabel, attemptCurrent, byCase, byTopic, decided, discrepancy, evidence, otherLabels, responses, roundSubject, sideIndex, topics,
} from './surveyEvidence.js';
import { corrections, roundRows } from './surveyState.js';
import { selectedNote } from './surveySummary.js';

export const kindNames = {
  defence: '武力防卫的条件',
  resistance: '抵抗的手段', motive: '抵抗的理由',
  association: '公共事务由谁决定', cooperation: '自愿协商的限度', production: '生产与分配',
  opening: '初答', reason: '当时的理由', role: '换个角度', cost: '新的代价', effect: '没有预期的好处',
  conflict: '共同情境', swap: '互换身份', authority: '决定权与结果', fact: '补充事实', missing: '需要了解的情况', mandate: '执政的条件', minimum: '基本生活保障', ownership: '企业的所有权', custom: '家庭与权利',
  difference: '两次判断的依据', boundary: '适用条件', unclear: '犹豫的原因', shared: '可能的共同准则',
  comparison: '能否比较', scope: '适用范围', remaining: '仍然在意的理由', critique: '对概括的意见',
};
export const choiceText = row => row.options?.[row.choice] || otherLabels[row.choice];
export const spoken = row => row.choice === 'own' ? row.note : choiceText(row);
export const responseText = (item, row) => `${answerLabel(row)} · ${item.short}`;

export function reportGroups(survey, initial) {
  return topics.map(topic => reportGroup(survey, topic, initial));
}

export function reportGroup(survey, topic, initial) {
  const base = evidence(survey, topic, initial);
  const round = survey.rounds[topic.id];
  const trail = !initial && round ? roundRows(survey, round).filter(answered) : [];
  const critique = survey.rounds[topic.id + '/critique'];
  const revised = trail.some(row => row.choice === 'revise');
  const disputed = critique?.trail.some(answered) || trail.some(row => row.kind === 'difference' && row.choice === 'reject');
  const conditional = trail.some(row => ['role', 'cost', 'effect', 'minimum', 'mandate', 'defence'].includes(row.kind)
    && decided(row) && row.choice !== survey.answers[round.refs[row.kind === 'defence' ? 1 : 0]].choice);
  const qualified = trail.some(row => ['personal', 'exception', 'incomparable', 'equal', 'open', 'reject', 'consent', 'own', 'unsure', 'independent', 'different'].includes(row.choice));
  const status = revised ? 'revised' : disputed ? 'disputed' : conditional ? 'conditional' : qualified ? 'open' : base.status;
  const side = disputed || revised ? null : base.side;
  return { ...base, side, status, responseStatus: base.status, direction: side && base.direction, trail, round };
}

export const resolutions = {
  incomparable: '无法比较', equal: '同等重要', independent: '各自成立', exception: '保留例外', personal: '仅此一例',
  different: '条件未明', guides: '共同准则', explains: '仅此一例',
};

export function tendency(group) {
  if (group.status === 'revised') return '看法已变';
  if (group.status === 'disputed') return '有异议';
  if (group.direction) return group.direction;
  const resolution = resolutions[group.trail.at(-1)?.choice];
  if (resolution) return resolution;
  if (group.status === 'varied' || group.status === 'conditional') return '分情形';
  if (group.status === 'open') return '未定';
  return group.rows.length ? '待核对' : '未答';
}

function headline(groups) {
  const current = groups.filter(g => !['disputed', 'revised'].includes(g.status));
  const eligible = current.filter(group => group.side);
  const settled = eligible.filter(group => group.status === 'aligned');
  const selected = [...settled, ...eligible.filter(g => !settled.includes(g))].slice(0, 2);
  const views = selected.map(g => g.topic.positions[sideIndex(g.side)]);
  if (views.length > 1) return `你倾向${views[0]}，也赞成${views[1]}。`;
  if (views.length) return `你倾向${views[0]}。`;
  const clear = current.flatMap(g => g.clear);
  const splitGroups = current.filter(group => ['yes', 'no'].some(choice =>
    new Set(group.clear.filter(row => row.choice === choice).map(row => row.side)).size === 2));
  const split = splitGroups.find(group => group.trail.length) || splitGroups[0];
  if (split) {
    const first = split.clear.find(row => split.clear.some(other => other.choice === row.choice && row.side !== other.side));
    const other = split.clear.find(row => row.choice === first.choice && row.side !== first.side);
    const verb = first.choice === 'yes' ? '都支持' : '都不支持';
    return '“' + first.item.short + '”和“' + other.item.short + '”，你' + verb + '。';
  }
  const yes = clear.find(row => row.choice === 'yes');
  if (yes) return `你支持「${yes.item.short}」。`;
  if (clear.length) return `你不支持「${clear[0].item.short}」。`;
  if (current.length < groups.length) return '这次保留你的原答，暂不概括。';
  return groups.some(g => g.rows.length) ? '你还在考虑这些主张。' : '还没有可概括的回答。';
}

function reflections(survey, groups, match) {
  const quotes = [];
  const choices = [];
  const relevant = new Set(match?.agreement.flatMap(entry => entry.evidence.map(row => byCase.get(row.id)?.topic)));
  for (const [key, round] of Object.entries(survey.rounds)) {
    if (match && !round.refs.some(id => relevant.has(byCase.get(id).topic))) continue;
    const topic = byTopic.get(round.topic);
    const group = groups.find(group => group.topic === topic);
    const trail = key === round.topic ? group.trail : roundRows(survey, round).filter(answered);
    if (!trail.length) continue;
    const evidence = roundProof(survey, round, trail);
    const quoted = selectedNote(trail);
    if (quoted) quotes.push({ text: quote(quoted.note), evidence });
    if (match) continue;
    const fact = trail.find(row => row.kind === 'fact' && decided(row));
    const boundary = trail.find(concreteCondition);
    const stop = trail.find(row => ['exception', 'incomparable', 'equal', 'independent', 'personal', 'condition', 'revise'].includes(row.choice));
    const conflict = jointFinding(survey, group);
    if (conflict) {
      choices.push(conflict);
      continue;
    }
    const common = trail.find(row => row.kind === 'shared' && ['guides', 'explains'].includes(row.choice));
    const text = stop ? spoken(stop) : boundary ? '取决于' + spoken(boundary) : common ? common.scene
      : fact ? `补充事实后，${answerLabel(fact)}「${topic.action}」` : null;
    if (text) choices.push({ text: topic.title + ' · ' + text, evidence });
  }
  if (quotes.length) return { label: '原话', entries: quotes };
  return choices.length ? { label: '取舍', entries: choices } : null;
}

export function profile(survey) {
  const groups = reportGroups(survey, false);
  const { match, fields, coverage, overall } = matchSchools(survey, groups);
  const reflection = match?.limits.length ? null : reflections(survey, groups, match);
  return {
    headline: match?.name || '还没有明确的流派', idea: match ? match.idea : headline(groups),
    match, groups, reflection, fields, coverage, overall,
  };
}

export function surveyExcerpt(survey, key) {
  const round = survey.rounds[key];
  const topic = byTopic.get(key.split('/')[0]);
  const refs = round?.trail.length || round?.start === 'critique' ? round.refs : evidence(survey, topic, false).rows.map(row => row.item.id);
  const rows = refs.map(id => {
    const item = byCase.get(id);
    const answer = survey.answers[id];
    return {
      kind: 'opening', topic: byTopic.get(item.topic).title, situation: item.statement, question: '你支持吗？',
      ...answer, label: answerLabel(answer),
    };
  });
  for (const row of round ? roundRows(survey, round) : []) {
    rows.push({
      kind: row.kind, topic: topic.title, situation: row.scene, question: row.question,
      choice: row.choice, label: recordedChoice(row), note: row.note,
    });
  }
  const subject = round?.trail.length && roundSubject(round);
  return { schema: 'stance-interview-topic', version: 2, topic: topic.title, ...(subject && { subject }), answers: rows };
}

export function pastExcerpt({ key, round, answers }) {
  return surveyExcerpt({ answers, rounds: { [key]: round } }, key);
}

export const attemptTitle = attempt => !decided(attempt.answer) ? '这次还不能判断'
  : discrepancy(attempt) ? '这次猜错了' : '这次猜对了';

export function surveyText(survey) {
  const initial = survey.phase === 'initial';
  const { headline, idea, match, reflection, fields, coverage, overall } = profile(survey);
  const lines = [initial ? '初步倾向' : '立场', ''];
  if (!initial) {
    if (overall) lines.push('跨领域参照 · ' + overall.name, '依据来自' + coverage.join('、'), '');
    else lines.push('暂未找到跨领域参照', '');
    lines.push('各领域倾向', ...fields.map(field => field.title + ' · ' + field.summary), '');
    const label = match?.scope || coverage.join('、');
    if (!overall) lines.push((match ? label + '参照 · ' : '') + headline);
    if (idea) lines.push(idea);
    lines.push('');
    if (match) lines.push('认同', ...match.agreement.map(entry => entry.text), '');
    const entries = reflection?.label === '原话' ? null : reflection?.entries || match?.limits;
    if (entries?.length) {
      let label;
      for (const entry of entries) {
        const next = entry.label || reflection?.label || '保留';
        if (label !== next) lines.push(next);
        lines.push(entry.text);
        label = next;
      }
      lines.push('');
    }
  }
  for (const group of reportGroups(survey, initial)) {
    const { topic, rows } = group;
    if (rows.length) lines.push(`${topic.title} · ${tendency(group)}`);
  }
  if (!initial) {
    for (const [key, round] of Object.entries(survey.rounds)) {
      if (!round.trail.some(answered)) continue;
      const excerpt = surveyExcerpt(survey, key);
      lines.push('', (excerpt.subject || excerpt.topic) + (key.endsWith('/critique') ? ' · 对概括的意见' : ' · 压力测试'));
      for (const row of excerpt.answers) {
        lines.push(row.situation + row.question, row.choice === 'own' ? row.note : row.label);
        if (row.note && row.choice !== 'own') lines.push(row.note);
      }
    }
  }
  if (!initial && survey.history?.length) {
    lines.push('', '修改前的追问（不计入当前结果）');
    for (const entry of survey.history) {
      const excerpt = pastExcerpt(entry);
      lines.push('', excerpt.subject || excerpt.topic);
      for (const row of excerpt.answers) {
        lines.push(row.situation + row.question, row.choice === 'own' ? row.note : row.label);
        if (row.note && row.choice !== 'own') lines.push(row.note);
      }
    }
  }
  if (!initial && survey.attempts.length) lines.push('', '推测核对记录');
  for (const attempt of initial ? [] : survey.attempts) {
    const item = byCase.get(attempt.id);
    lines.push('', `${attemptTitle(attempt)}${attemptCurrent(survey, attempt) ? '' : '（后来修改过回答）'}`, item.statement);
    lines.push(`测试推测为「${responses[attempt.expected]}」，实际回答为「${answerLabel(attempt.answer)}」。`);
    if (attempt.correction) lines.push(corrections[attempt.correction]);
    if (attempt.note) lines.push(attempt.note);
  }
  return lines.join('\n') + '\n';
}
