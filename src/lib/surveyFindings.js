import { answerLabel, byCase, decided, sideFor, linkedCase, linkOutcome, otherLabels } from './surveyEvidence.js';
import { probes } from './surveyProbes.js';
import { comparesAnswers } from './surveyRelations.js';
import { personalCondition } from './surveyInquiries.js';
import { caseForVersion } from './surveyBank.js';

export function recordedChoice(row) {
  const { kind, choice, options } = row;
  if (kind === 'reason' && choice === 'both') return '「' + options.outcome + '」和「' + options.principle + '」都重要';
  if (choice === 'reject' && ['conflict', 'swap'].includes(kind)) {
    return '我不接受只能在「' + options.a + '」和「' + options.b + '」之间选择';
  }
  return options?.[choice] || otherLabels[choice];
}

export const recordedAnswer = row => row.choice === 'own' ? row.note : recordedChoice(row);
export const directProof = row => ({ id: row.item.id, statement: row.item.statement, answer: answerLabel(row) });
export const followUpProof = row => ({
  id: row.id,
  kind: row.kind,
  statement: row.scene + row.question,
  answer: recordedAnswer(row),
  note: row.choice === 'own' ? '' : row.note,
});
export const endorsement = group => group.main?.side && group.main.side === group.side ? group.main
  : group.rows.find(row => row.choice === 'yes' && row.side === group.side);
export const concreteCondition = row => row?.kind === 'boundary'
  && ['first', 'second', 'factor', 'additional', 'impact', 'avoid'].includes(row.choice);
export const quote = value => '“' + value + '”';

export function conditionFinding(group) {
  const { condition, effect, inquiry } = group;
  const own = group.checks?.find(personalCondition);
  if (own?.kind === 'assumption') {
    const subject = '当时对「' + byCase.get(inquiry.refs[0]).short + '」';
    return own.note ? subject + '的理解 · ' + quote(own.note) : subject + '有其他理解';
  }
  if (own?.kind === 'given') return '假定' + own.alternative + '，我的看法是' + quote(own.note);
  if (!condition || effect === 'none') return null;
  const { alternative } = condition;
  if (effect === 'rejected') return '我不接受这个补充假设 · ' + alternative;
  const action = byCase.get(inquiry.refs[0]).short;
  const answer = answerLabel(condition);
  if (effect === 'uncertain') return '如果' + alternative + '，我拿不准是否支持「' + action + '」';
  return '如果' + alternative + '，我' + (effect === 'same' ? '仍' : '') + answer + '「' + action + '」';
}

export function roundProof(survey, round, trail) {
  return [
    ...round.refs.map(id => directProof({ item: caseForVersion(id, survey.version), ...survey.answers[id] })),
    ...trail.map(followUpProof),
  ];
}

export function consentFinding(group) {
  const [first, scope, water] = group.trail;
  if (first?.choice !== 'consent') return null;
  if (water?.kind === 'cooperation' && decided(water)) {
    return water.choice === 'yes' ? '即使下游可能缺水，仍主张各村自愿协商' : '下游可能缺水时，不赞成只靠自愿协商';
  }
  if (water?.choice === 'unsure') return '下游可能缺水时，我还拿不准是否只靠自愿协商';
  if (water?.choice === 'reject') return '我不接受村庄用水这道题的前提';
  if (water?.choice === 'own') return quote(water.note);
  if (scope && !['open', 'own'].includes(scope.choice)) return scope.options[scope.choice];
  return (linkedCase(group.round)?.title || group.topic.title) + '，' + first.options.consent;
}

export function sharedFinding(row) {
  const principle = '「' + row.scene.replace(/。$/, '') + '」';
  if (row.choice === 'guides') return '我也愿意用' + principle + '判断其他情形';
  if (row.choice === 'explains') return principle + '只能解释这次选择';
  if (row.choice === 'reject') return '仅凭' + principle + '解释不了我的取舍';
  if (row.choice === 'open') return '我还说不清' + principle + '能否解释我的取舍';
  return row.options[row.choice];
}

export function jointChoice(round, trail) {
  const link = linkedCase(round);
  const outcome = linkOutcome(round);
  if (!link || !trail.length) return null;
  const last = trail.at(-1);
  const { title } = link;
  const choice = last.choice;
  const authority = link.authority && outcome;
  if (trail[0].choice === 'consent') return null;
  const selected = outcome && (link.swap ? outcome.text : link[trail[0].choice]);
  const pending = trail.find(row => ['conflict', 'swap'].includes(row.kind) && row.choice === 'unsure');
  const unsettled = pending ? '在「' + pending.options.a + '」和「' + pending.options.b + '」之间还拿不准。' : '';
  const explain = reason => title + '，' + (selected ? selected + '。' : unsettled) + reason;
  if (choice === 'own') return selected || null;
  if (last.kind === 'difference' && choice === 'reject') return explain(last.options.reject);
  if (last.kind === 'shared') return explain(sharedFinding(last));
  if (choice === 'incomparable') return explain(authority ? '无法比较决定权和结果的重要性' : '两种考虑无法比较');
  if (choice === 'equal') return explain(authority ? '决定权与结果同样重要' : '两种考虑同样重要');
  if (choice === 'independent') return explain('两个理由各自成立');
  if (choice === 'exception') return explain('愿意分别判断');
  if (choice === 'reject' && ['conflict', 'swap'].includes(last.kind)) {
    const context = last.kind === 'swap' ? '身份对调后，' : '';
    return title + '，' + context + recordedChoice(last);
  }
  if (choice === 'plural' && authority) return explain('决定权和具体做法都影响了我的选择');
  if (choice === 'open' && authority) return explain('还说不清更看重决定权还是结果');
  if (choice === 'open' && selected) return explain('还说不清怎样权衡两种考虑');
  if (choice === 'open' || choice === 'unsure') return title + '，还拿不准';
  if (concreteCondition(last)) return explain('取决于' + last.options[choice]);
  if (!outcome) return null;
  if (link.authority) {
    const { actor, policy } = link.decisions[trail[0].choice];
    if (choice === 'right') return explain('即使不满意结果也认可' + actor + '的决定权');
    if (choice === 'outcome') return title + '，只赞成这次的做法（' + policy + '）';
    if (choice === 'decision') return explain('更看重' + actor + '的决定权');
    if (choice === 'policy') return title + '，更看重' + policy + '这一结果';
    return selected;
  }
  return outcome.text;
}

export function jointFinding(survey, group) {
  const { round, trail } = group;
  const qualification = trail.find(row => row.kind === 'association' && row.note && row.choice !== 'voluntary');
  if (qualification) return { text: quote(qualification.note), label: '原话', evidence: roundProof(survey, round, trail) };
  const text = consentFinding(group) || jointChoice(round, trail);
  if (!text) return null;
  const personal = trail.some(row => row.kind === 'cooperation' && row.choice === 'own');
  return { text, label: personal ? '原话' : '取舍', evidence: roundProof(survey, round, trail) };
}

export function testedChoice(group, changed) {
  const { topic, trail, round, rows } = group;
  if (!round) return null;
  const original = rows.find(row => row.item.id === round.refs[0]);
  if (!decided(original)) return null;
  const test = trail.find(row => ['role', 'cost', 'effect', 'minimum', 'mandate'].includes(row.kind) && decided(row));
  if (!test || (test.choice !== original.choice) !== changed) return null;
  if (probes[test.kind]) return changed ? probes[test.kind][test.choice] : null;
  if (topic.id === 'justice' && test.kind === 'effect' && test.choice === 'yes' && changed) {
    return '威慑效果相同时，可以提前假释';
  }
  const stress = topic.stress[original.side || sideFor(original.item, original)];
  const condition = test.condition || (test.kind === 'role' ? topic.roleCondition
    : ['alternative', 'technical'].includes(trail[0].choice) ? stress[trail[0].choice].condition : stress[test.kind + 'Condition']);
  const prefix = test.kind === 'role' ? condition + '，' : condition + (changed ? '时，' : '，仍');
  return prefix + answerLabel(test) + '「' + topic.action + '」';
}

function boundary(group) {
  const { trail, topic, round } = group;
  if (!trail.length || round.start === 'conflict') return null;
  const stop = trail.find(row => ['personal', 'exception', 'incomparable', 'independent', 'equal'].includes(row.choice));
  if (stop) {
    const probe = probes[round.start];
    if (probe && stop.choice === 'personal' && decided(trail[0])) return probe[trail[0].choice] + '，仅限这次判断';
    return topic.title + ' · ' + stop.options[stop.choice];
  }
  if (round.start === 'ownership' && decided(trail[0]) && trail.at(-1).choice === 'permission') {
    return probes.ownership[trail[0].choice] + '，也能接受其他安排';
  }
  const condition = trail.find(concreteCondition);
  if (condition) return topic.title + '，取决于' + condition.options[condition.choice];
  const probe = trail.find(row => (row.kind === 'ownership' && row.choice === 'no')
    || (row.kind === 'custom' && row.choice === 'yes'));
  if (probe) return probes[probe.kind][probe.choice];
  return null;
}

export function reservations(survey, { core, supports, reservations, school }, groups) {
  const relevant = [...core, ...supports];
  const findings = [];
  for (const group of relevant) {
    if (!group.inquiry) continue;
    const last = group.checks.at(-1);
    const evidence = roundProof(survey, group.inquiry, group.checks);
    const condition = conditionFinding(group);
    if (condition && group.effect !== 'same') findings.push({ text: condition, label: '条件', evidence });
    if (group.principle) findings.push({ text: group.principle, label: '判断依据', evidence });
    if (last?.choice === 'limited') findings.push({ text: '仅适用于这几件事 · ' + last.scene, label: '适用范围', evidence });
  }
  const add = (group, text, label) => {
    if (!text || findings.some(finding => finding.text === text)) return;
    findings.push({ text, label, evidence: roundProof(survey, group.round, group.trail) });
  };
  for (const group of core) {
    add(group, testedChoice(group, true), '条件');
    if (group.round?.start === 'defence' && decided(group.trail[0])) {
      add(group, probes.defence[group.trail[0].choice], '取舍');
    }
    if (group.round?.start === 'mandate' && group.trail[0]?.choice === 'yes' && !school?.probe) {
      add(group, probes.mandate.yes, '取舍');
    }
  }
  if (school?.probe) {
    const [kind, value] = school.probe;
    const coreGroup = groups.find(group => group.round?.start === kind);
    if (coreGroup && kind === 'minimum') add(coreGroup, probes[kind][value], '取舍');
    if (coreGroup && kind === 'resistance') add(coreGroup, probes[kind][value], '坚持');
  }
  for (const group of core) {
    if (['custom', 'ownership'].includes(group.round?.start)) add(group, boundary(group));
    const last = group.trail.at(-1);
    if (last?.kind !== 'boundary') continue;
    if (concreteCondition(last)) add(group, boundary(group), '条件');
    const note = last.choice === 'own' ? last.note : last.choice === 'keep' && group.trail.at(-2)?.note;
    if (note) add(group, quote(note), '原话');
  }
  const loan = groups.find(group => group.round?.start === 'ownership' && decided(group.trail[0]));
  if (loan && core.some(group => group.topic.id === 'workplace') && !core.includes(loan)
    && !['disputed', 'revised'].includes(loan.status)) add(loan, boundary(loan), '取舍');
  const context = groups.filter(group => school?.related?.[group.topic.id] && !['disputed', 'revised'].includes(group.status));
  for (const group of context) {
    if (['alternative', 'technical'].includes(group.trail[0]?.choice) && group.status === 'conditional') {
      add(group, testedChoice(group, true), '取舍');
    }
    if (comparesAnswers(group.round?.start) && group.trail[0]?.choice === 'relevant' && concreteCondition(group.trail[1])) {
      add(group, boundary(group), '条件');
    }
  }
  for (const group of supports) add(group, testedChoice(group, true), '条件');
  const related = new Set(relevant.map(group => group.topic.id));
  const joint = groups.filter(g => !['disputed', 'revised'].includes(g.status)
    && (g.round?.start === 'conflict' || g.trail[0]?.choice === 'consent'));
  const touches = g => g.round.refs.some(id => related.has(byCase.get(id).topic));
  for (const group of joint.filter(touches)) {
    const entry = jointFinding(survey, group);
    if (entry) findings.push(entry);
  }
  for (const group of relevant) add(group, boundary(group));
  for (const group of relevant) add(group, testedChoice(group, false), '取舍');
  if (school?.tradeoff) {
    const { answer, text } = school.tradeoff;
    const row = core.flatMap(group => group.rows).find(row => row.item.id === answer && row.choice === 'yes');
    if (row) findings.push({ text, label: '取舍', evidence: [directProof(row)] });
  }
  for (const group of reservations) {
    const row = endorsement(group);
    findings.push({ label: '取舍', text: row.item.main ? row.item.short + ' · ' + answerLabel(row) : '也支持「' + row.item.short + '」', evidence: [directProof(row)] });
  }
  for (const group of relevant) {
    const exception = group.rows.find(row => row.side && row.side !== group.side);
    if (exception) {
      const prefix = exception.choice === 'no' ? '不支持' : '也支持';
      findings.push({ text: prefix + '「' + exception.item.short + '」', evidence: [directProof(exception)] });
    }
  }
  return findings;
}
