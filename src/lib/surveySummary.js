import { answerLabel, byCase, currentSubjectRows, decided } from './surveyEvidence.js';
import { concreteCondition, conditionFinding, consentFinding, jointChoice, quote, recordedChoice, sharedFinding, testedChoice } from './surveyFindings.js';
import { probes } from './surveyProbes.js';
import { comparesAnswers } from './surveyRelations.js';

const comparisonSubject = round => round.refs.map(id => '「' + byCase.get(id).short + '」').join('和');

function scenarioDecision(group) {
  const { topic, round, trail } = group;
  const fact = trail.find(row => row.kind === 'fact');
  if (fact && decided(fact)) return fact.scene + '在这种情况下，' + answerLabel(fact) + '「' + topic.action + '」';
  if (fact) {
    const reply = fact.choice === 'own' ? '我的看法是' : fact.options[fact.choice];
    return fact.scene + '对于「' + topic.action + '」，' + reply;
  }
  if (probes[round.start] && decided(trail[0])) return probes[round.start][trail[0].choice];
  return testedChoice(group, true) || testedChoice(group, false);
}

function undecidedCase({ topic, round, trail }) {
  const last = trail.at(-1);
  const unsure = trail.findLast(row => row.choice === 'unsure');
  if (unsure) {
    if (['cost', 'effect', 'role'].includes(unsure.kind)) return unsure.scene + '我还拿不准是否支持「' + topic.action + '」。';
    if (['conflict', 'swap'].includes(unsure.kind)) return '在「' + unsure.options.a + '」和「' + unsure.options.b + '」之间，我还拿不准。';
    if (unsure.kind === 'cooperation') return '下游可能缺水时，我还拿不准是否只靠自愿协商。';
    if (probes[unsure.kind]) return probes[unsure.kind].subject + '，我还拿不准。';
  }
  if (round.start !== 'unclear' || trail[0].choice === 'consent' || trail.some(row => row.kind === 'fact')) return null;
  if (last.kind === 'missing' && !['open', 'different', 'own'].includes(last.choice)) return null;
  return '对于「' + byCase.get(round.refs[0]).short + '」，我还拿不准。';
}

function conditionSummary(group, pending) {
  const { round, trail } = group;
  const last = trail.at(-1);
  const previous = trail.at(-2);
  const condition = concreteCondition(last) ? '考虑的条件 · ' + last.options[last.choice]
    : ['keep', 'own'].includes(last.choice) ? null : last.options[last.choice];
  const focus = pending || (comparesAnswers(round.start)
    ? comparisonSubject(round)
    : '对于「' + byCase.get(round.refs[0]).short + '」');
  const reason = previous.choice === 'facts' ? '还缺少会影响判断的事实'
    : previous.choice === 'neither' ? null : previous.options[previous.choice];
  const subject = reason ? focus + (pending ? '' : '，') + reason : focus;
  return [subject, condition];
}

function conclusion(group, pending, source) {
  const { round, trail } = group;
  const last = trail.at(-1);
  if (last.kind === 'reason') {
    const original = group.rows.find(row => row.item.id === round.refs[0]);
    return ['初答' + answerLabel(original) + '「' + original.item.short + '」', last.choice === 'own' ? null : recordedChoice(last)];
  }
  if (last.kind === 'missing' && Object.hasOwn(group.topic.missing, last.choice)) {
    return ['对于「' + byCase.get(round.refs[0]).short + '」，我想先弄清' + last.options[last.choice]];
  }
  if (last.kind === 'boundary') return conditionSummary(group, pending);
  if (last.choice === 'reject' && (probes[last.kind] || ['cost', 'effect', 'role'].includes(last.kind))) {
    return [last.scene + last.options.reject];
  }
  if (pending) {
    const reason = last.kind === 'shared' ? sharedFinding(last) : last.options[last.choice];
    return [pending, last.choice === 'unsure' ? null : reason];
  }
  if (last.kind === 'production') return [last.options[last.choice]];
  const joint = consentFinding(group) || jointChoice(round, trail);
  if (joint) return [joint];
  if (comparesAnswers(round.start) && trail.every(row => [round.start, 'shared'].includes(row.kind))) {
    const response = last.kind === 'shared' ? sharedFinding(last) : last.options[last.choice];
    const pair = comparisonSubject(round);
    return [response ? pair + '，' + response : pair];
  }
  const decision = scenarioDecision(group);
  if (last.kind === 'shared') return [decision, sharedFinding(last)];
  if (last.kind === 'fact') return [decision];
  if (last.kind === 'motive' && last.choice === 'nonviolence') return [last.options[last.choice]];
  if (last.kind === 'scope' && decision && ['permission', 'personal', 'open'].includes(last.choice)) {
    const scope = last.choice === 'open' ? '至于其他情形，我还说不清' : last.options[last.choice];
    return source && source !== last ? [decision, scope] : [decision + '。' + scope];
  }
  if (decision && ['required', 'condition', 'yes', 'no'].includes(last.choice)) return [decision];
  return [decision, last.options[last.choice]];
}

export function selectedNote(trail) {
  const current = currentSubjectRows(trail);
  const last = current.at(-1);
  const own = current.find(row => row.choice === 'own');
  if (own) return own;
  if (last?.kind === 'boundary') return current.at(-2)?.note ? current.at(-2) : current.findLast(row => row.note);
  if (last?.kind === 'shared' && ['reject', 'open'].includes(last.choice) && current.at(-2)?.note) return current.at(-2);
  if (last?.note && ['authority', 'comparison'].includes(last.kind)) return last;
  const specific = current.find(row => row.note && (decided(row) || ['a', 'b'].includes(row.choice)));
  return specific || current.findLast(row => row.note);
}

function originalSummary(group) {
  const { trail, status } = group;
  if (!trail.length) return null;
  if (status === 'revised') return '重新考虑后，改变了原来的看法';
  if (status === 'disputed' && !trail.some(row => comparesAnswers(row.kind) && row.choice === 'reject')) return '对这项概括有异议';
  const source = selectedNote(trail);
  const parts = conclusion(group, undecidedCase(group), source);
  if (source && !parts.includes(quote(source.note))) {
    const last = trail.at(-1);
    const index = last.kind === 'boundary' || (source !== last && parts.length > 1) ? 1 : parts.length;
    parts.splice(index, 0, quote(source.note));
  }
  const stopped = group.round.trail.at(-1)?.choice === 'skip';
  return parts.filter(Boolean).join('\n') + (stopped ? '（已停止追问）' : '');
}

function inquirySummary({ checks, principle }) {
  const last = checks?.at(-1);
  if (!last || last.choice === 'skip') return null;
  if (last.choice === 'own') return ['assumption', 'given'].includes(last.kind) ? null : quote(last.note);
  const note = last.note ? '\n' + quote(last.note) : '';
  if (principle) return '新情境中确认的依据 · ' + principle + note;
  if (last.choice === 'limited') return '仅适用于这几件事 · ' + last.scene + note;
  if (last.choice === 'reject' && last.kind !== 'given') return '对新情境的前提有异议' + note;
  if (['hesitation', 'unresolved', 'interpret'].includes(last.kind)) return last.options[last.choice] + note;
  return null;
}

function clarificationSummary({ details }) {
  if (!details?.length) return null;
  const parts = [];
  for (const [index, row] of details.entries()) {
    const text = row.choice === 'own' ? quote(row.note) : row.options[row.choice];
    if (row.kind === 'specific') parts.push(row.question + (details[index + 1]?.kind === 'specificView' ? '' : ' ' + text));
    else if (row.choice === 'own') parts.push(text);
    else if (row.kind === 'factor') parts.push('考虑的条件 · ' + text);
    else if (row.kind === 'leaning' && row.choice !== 'unsure') parts.push('较倾向「' + text + '」，但有保留');
    else if (row.choice !== 'leaning' || !['a', 'b'].includes(details.at(-1).choice)) parts.push(text);
    if (row.note && row.choice !== 'own') parts.push(quote(row.note));
  }
  return parts.join('\n');
}

function summaryLines(group) {
  return [clarificationSummary(group), conditionFinding(group), inquirySummary(group), originalSummary(group)].filter(Boolean);
}

export function pressureSummary(group) {
  return summaryLines(group).join('\n') || null;
}

export function additionalSummary(group, displayed) {
  const lines = summaryLines(group).filter(line => !displayed.has(line));
  if (!group.principle || !displayed.has(group.principle)) return lines.join('\n');
  const confirmed = inquirySummary(group);
  const note = group.checks.at(-1).note;
  return lines.map(line => line === confirmed ? note && quote(note) : line).filter(Boolean).join('\n');
}
