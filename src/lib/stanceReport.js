import { allocationContrasts, mirrorConditions } from '../data/stanceCases.js';
import { STANCE_VERSION } from './stanceTest.js';

export const stepNames = {
  opening: '最初的选择', expression: '回看自己的话', mirror: '换一方当事人', reason: '当时的理由',
  cost: '改变后果', stake: '需要付出的代价', fact: '补充一个条件', custom: '检验自己的理由',
  conflict: '两件事放在一起', scope: '怎样看待这次选择', comparison: '理由能否比较',
  difference: '如何看待差别', unclear: '拿不准的地方', shared: '可能的共同理由',
  revisit: '重新判断原情境', reconsider: '再作一次选择', evidence: '补充假设后',
  allocation: '两种分配办法', distribution: '只改变一个条件', detail: '补充自己的想法',
  remaining: '仍然在意的理由', alternative: '换一种做法', impartial: '事先不知道立场',
};

export const answerText = entry => entry.choice === 'own' ? entry.note : entry.label;
const quoted = entry => `「${answerText(entry)}」`;
const decisionKinds = new Set(['cost', 'stake', 'conflict', 'mirror', 'distribution', 'fact', 'alternative', 'impartial', 'reconsider', 'revisit', 'evidence']);
const accepted = entry => ['yes', 'no', 'unsure'].includes(entry?.choice);
const strip = text => text.replace(/^假设/, '').replace(/[。？]$/, '');
const brief = text => text.length > 130 ? text.slice(0, 128) + '…' : text;
const result = (heading, summary) => ({ heading, summary });

function initialPosition(sources) {
  return sources.map(entry => {
    const subject = sources.length === 1 ? '起初' : entry.topic + '，';
    const verb = entry.choice === 'own' ? '写道' : '选了';
    return `${subject}你${verb}「${brief(answerText(entry))}」。`;
  }).join('');
}

function lastDecision(source, entry) {
  const outcome = quoted(entry);
  if (entry.choice === 'unsure') return source.choice === 'unsure' ? '你仍然拿不准。' : '你还没决定。';
  if (!accepted(source) || source.choice === 'unsure') return `你的选择是${outcome}。`;
  return entry.choice === source.choice ? `你仍选${outcome}。` : `你从${quoted(source)}改选${outcome}。`;
}

function decisionFinding(source, trail, decision) {
  const first = trail[0];
  const same = decision.choice === source.choice;
  const change = lastDecision(source, decision);
  const heading = decision.choice === 'unsure' ? '还拿不准' : source.choice === 'unsure' ? '有了倾向' : same ? '仍然这样选' : '条件改变后改选';
  const remaining = trail.find(entry => entry.kind === 'remaining' && ['rule', 'other'].includes(entry.choice));
  const extra = remaining ? `你还在意${quoted(remaining)}。` : '';
  const initial = trail.find(entry => ['cost', 'stake', 'conflict', 'mirror', 'distribution'].includes(entry.kind));
  if (decision.kind === 'revisit') {
    const title = decision.choice === 'unsure' ? '重新考虑后还拿不准' : same ? '重新确认' : '修订了原来的判断';
    const shift = initial.kind === 'mirror' ? '换了当事人后' : '换了条件后';
    return result(title, `${shift}，你选了${quoted(initial)}。回到最初的情形，${change}`);
  }
  if (decision.kind === 'evidence') {
    const prior = initial && decision.situation.startsWith(initial.situation) ? initial.situation : '';
    const added = decision.situation.slice((prior || source.situation).length).replace(/^再假设，/, '');
    const answer = first.type === 'conflict' || first.type === 'mirror' ? `你选了${quoted(decision)}。` : change;
    return result('补充假设后', `${prior}假如${strip(added)}，${answer}`);
  }
  if (decision.kind === 'reconsider') {
    const prior = initial?.choice === 'unsure' || source.choice === 'unsure' ? '起初你拿不准。' : '';
    const shared = trail.find(entry => entry.kind === 'shared');
    const frame = initial?.situation || '';
    const answer = decision.choice === 'unsure' ? '你仍然难以取舍。' : `你选了${quoted(decision)}。`;
    return result('重新考虑后', `${frame}${prior}考虑过“${strip(shared.situation)}”后，${answer}`);
  }
  if (decision.kind === 'impartial') {
    return result('事先不知道自己在哪一方', `起初你选${quoted(source)}，换了当事人后选${quoted(initial)}。不预先知道自己的处境时，你选了${quoted(decision)}。`);
  }
  if (decision.kind === 'conflict') {
    const reason = trail.find(entry => ['reasonA', 'reasonB', 'required'].includes(entry.choice));
    const qualifier = trail.at(-1).choice === 'personal' ? '你只想说明自己的选择。' : '';
    return result('两件事放在一起', `${decision.situation}你选了${quoted(decision)}。${reason ? `你说${quoted(reason)}。` : qualifier}`);
  }
  if (decision.kind === 'mirror') {
    const difference = trail.find(entry => entry.kind === 'difference');
    const short = source.version === 1 ? strip(decision.situation) : mirrorConditions[source.policyIds[0]].difference;
    const opening = `最初你选${quoted(source)}。`;
    const next = decision.choice === 'unsure' ? '你开始犹豫。' : `你${same ? '仍' : '改'}选${quoted(decision)}。`;
    return result(difference?.choice === 'exception' ? '保留不同标准' : heading,
      `${opening}当${short}时，${next}${difference?.choice === 'exception' ? '你愿意在两种情形下采用不同标准。' : ''}`);
  }
  if (decision.kind === 'distribution') {
    const contrast = allocationContrasts[source.choice];
    const premise = first.choice === 'practical' ? contrast.condition : strip(decision.situation);
    return result(heading, `最初你选的是${contrast.distinction}。你在意的是${quoted(first)}。当${premise}时，${change}${extra}`);
  }
  if (decision.kind === 'alternative') {
    const probe = trail.find(entry => ['cost', 'distribution'].includes(entry.kind));
    const premise = probe.kind === 'distribution' ? allocationContrasts[source.choice].condition : strip(probe.situation);
    const title = same ? '换一种做法后仍这样选' : decision.choice === 'unsure' ? '换一种做法后犹豫了' : '换一种做法后改选';
    return result(title, `即使${premise}，你仍选${quoted(probe)}。${extra}如果${strip(decision.situation)}，${change}`);
  }
  const reason = first.kind === 'reason' && first.choice === 'both'
    ? `你同时在意「${first.options[0].label}」和「${first.options[1].label}」。`
    : first.kind === 'reason' && ['principle', 'outcome', 'own'].includes(first.choice)
      ? `你当时的理由是「${brief(answerText(first))}」。` : '';
  const lead = decision.choice === 'unsure' && accepted(source) && source.choice !== 'unsure' ? `原先你选${quoted(source)}。` : '';
  return result(heading, `${lead}${reason}假如${strip(decision.situation)}，${change}${extra}`);
}

function summarize({ sources, trail }) {
  const first = trail[0];
  const last = trail.at(-1);
  const decision = trail.findLast(entry => decisionKinds.has(entry.kind) && accepted(entry));
  const target = trail.find(entry => entry.target)?.target;
  const source = sources.find(entry => entry.policyIds[0] === target) || sources[0];
  const base = decision ? decisionFinding(source, trail, decision) : null;
  if (last.choice === 'skip') {
    return result('到这里为止', `${base?.summary || initialPosition(sources)}你选择在这里停下。`);
  }
  if (last.choice === 'own' || last.note && ['neither', 'qualify'].includes(last.choice)) {
    const label = trail.some(entry => entry.choice === 'qualify') ? '你补充的条件' : '你的原话';
    return result(label, `${base?.summary || initialPosition(sources)}你补充道「${brief(last.note)}」。`);
  }
  if (last.kind === 'comparison') {
    const pick = decision && decision.choice !== 'unsure' ? `你选了${quoted(decision)}。` : '';
    const comparison = { incomparable: '两种选择你都能接受，你认为两边的理由无法比较高下。',
      stronger: '两种选择你都能接受，但其中一边的理由更强。', equal: '你认为两种选择都能接受，两边的理由分量相当。',
      open: '两种选择你都能接受，你还没有判断它们能否比较。' };
    return result('怎样看另一种选择', pick + comparison[last.choice]);
  }
  if (last.kind === 'shared' && last.choice === 'explains') {
    return result('仍难取舍', `${base?.summary || ''}你认同“${strip(last.situation)}”，但它还不能帮你取舍。`);
  }
  if (last.choice === 'incomparable') return result('理由无法比较', `${base?.summary || ''}你认为这两边的价值无法比较，选择暂时保留。`);
  if (last.choice === 'exception' && first.kind === 'allocation') {
    return result('分别判断', `${allocationContrasts[source.choice].distinction}。你愿意保留这两种分法。`);
  }
  if (base) {
    if (['open', 'distinct', 'decline'].includes(last.choice)) return result('暂时保留', `${base.summary}你补充说${quoted(last)}。`);
    return base;
  }
  if (last.kind === 'reason' && last.choice !== 'neither') return result('当时的理由', `你为${quoted(source)}选了${quoted(last)}，还没检验改变条件后的选择。`);
  if (last.kind === 'detail' || last.choice === 'neither') {
    const pending = first.choice === 'qualify' ? '你还没有确定要补充什么条件。' : '你还没有确认哪条理由能表达自己的想法。';
    return result('还没说清', initialPosition(sources) + pending);
  }
  if (first.kind === 'expression' && last.kind === 'expression' && last.choice === 'open') return result('你的原话', initialPosition(sources));
  if (last.kind === 'shared') return result('怎样理解这两点', `谈到“${strip(last.situation)}”时，你选了${quoted(last)}。`);
  return result('暂时保留', `你在这里选了${quoted(last)}。`);
}

export function stanceReport(entries) {
  const openings = entries.filter(entry => entry.kind === 'opening');
  const rounds = [];
  for (const entry of entries.slice(openings.length)) {
    if (entry.round !== rounds.at(-1)?.number) {
      rounds.push({
        number: entry.round, topic: entry.topic, type: entry.type,
        sources: openings.filter(source => entry.policyIds.includes(source.policyIds[0])), trail: [],
      });
    }
    rounds.at(-1).trail.push(entry);
  }
  for (const round of rounds) {
    Object.assign(round, summarize(round));
    const note = [...round.sources, ...round.trail].findLast(entry => entry.note)?.note;
    if (note && !round.summary.includes(brief(note))) round.summary += `你写道「${brief(note)}」。`;
  }
  const remaining = openings.filter(entry => !rounds.some(round => round.sources.includes(entry)));
  return { openings, remaining, rounds, highlight: rounds[0]?.summary || null };
}

export function stanceExcerpt(round) {
  const target = round.trail[0].target;
  const focus = round.sources.findIndex(entry => entry.policyIds[0] === target);
  return {
    schema: 'stance-interview-topic', version: 1, topic: round.topic,
    ...(focus >= 0 && { focus }),
    answers: [...round.sources, ...round.trail].map(({ kind, topic, situation, question, choice, label, note }) =>
      ({ kind, topic, situation, question, choice, label, note })),
  };
}

const safeLine = text => text
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/[\\`*_{}[\]()#+.!|~-]/g, '\\$&').replace(/\r\n?|\n/g, '\n> ');

export function stanceMarkdown(entries, finished) {
  const { remaining, rounds } = stanceReport(entries);
  const lines = ['# 我的立场测试记录', '', finished ? '本轮已结束。' : '本轮尚未答完。', '以下情境中的后果都是假设。', ''];
  const addEntry = entry => {
    lines.push(`### ${entry.kind === 'opening' ? entry.topic : stepNames[entry.kind]}`, '');
    if (entry.situation) lines.push(entry.situation, '');
    lines.push(entry.question, '', `> ${safeLine(entry.label)}`);
    if (entry.note) lines.push(`> ${safeLine(entry.note)}`);
    lines.push('');
  };
  for (const round of rounds) {
    lines.push(`## ${round.topic}`, '', safeLine(round.summary), '');
    for (const entry of [...round.sources, ...round.trail]) addEntry(entry);
  }
  if (remaining.length) lines.push('## 其他初答', '');
  for (const entry of remaining) addEntry(entry);
  return lines.join('\n');
}

export function stanceExport(entries, finished) {
  return {
    schema: 'argument-chain-stance-test', version: entries[0]?.version || STANCE_VERSION, finished,
    answers: entries.map(({ key, kind, policyIds, topic, situation, question, choice, label, note, round }) =>
      ({ key, kind, policyIds, topic, situation, question, choice, label, note, round })),
  };
}
