import { decisionTests, jointReasons, mirrorConditions, reasonsByPolicy } from '../data/stanceCases.js';

export const choice = (id, label) => ({ id, label });
export const choicesFor = item => [
  choice('yes', item.yes),
  choice('no', item.no),
  choice('unsure', '我还拿不准'),
];

const prompt = (kind, question, situation, options) => ({ kind, question, situation, options });
const hold = choice('open', '我还说不清，先保留');
const neither = choice('neither', '都没说中我的想法');
const qualify = choice('qualify', '我想补充一个条件');
const plural = choice('plural', '两种选择我都能接受');
const comparison = () => prompt('comparison', '你能分出哪一边的理由更有分量吗？', '', [
  choice('stronger', '能，但我也认可另一边的理由'),
  choice('equal', '我觉得两边分量相当'),
  choice('incomparable', '这两种理由无法比较'),
  choice('open', '我还不确定能不能比较'),
]);

function firstPrompt(round) {
  const { type, item, sources, policyIds, contrast } = round;
  const [id] = policyIds;
  const source = sources[0];
  const test = decisionTests[id];
  if (type === 'expression') {
    return prompt(type, '接下来，你更想弄清哪一点？', '', [
      choice('facts', test.fact),
      ...(['yes', 'no'].includes(source.choice) ? [choice('test', '我想看看要付出代价时，自己还会不会这样选')] : []),
      qualify,
      choice('explore', '我想看看两边有没有共同的理由'),
      choice('open', '这段话已经说清了，先留在这里'),
    ]);
  }
  if (type === 'allocation') {
    return prompt(type, '两笔钱分法不同。哪句话更接近你的考虑？', '', [
      choice('practical', contrast.practical), choice('principle', contrast.principle),
      choice('exception', '我愿意分别判断，保留这两种分法'), neither,
    ]);
  }
  if (type === 'cost') {
    const [outcome, principle] = reasonsByPolicy[id][source.choice];
    return prompt('reason', '当时你主要考虑的是什么？', test.anchor, [
      choice('outcome', outcome), choice('principle', principle),
      choice('both', '两条理由我都在意'), neither,
    ]);
  }
  if (type === 'fact') return prompt(type, item.question, item.evidence, choicesFor(item));
  if (type === 'stake') return prompt(type, item.question, item.cost[source.choice], choicesFor(item));
  if (type === 'mirror') return prompt(type, item.question, item.mirror, choicesFor(item));
  return prompt(type, item.question, item.situation, choicesFor(item));
}

function addedFact(round, probe) {
  const id = round.contrast?.testId || round.policyIds[0];
  if (round.type === 'conflict') return ['我想再确定一下实际后果', round.item.evidence];
  if (['cost', 'distribution', 'stake'].includes(probe?.kind)) {
    const [question, fact] = decisionTests[id].additional;
    return [question, '再假设，' + fact];
  }
  return [decisionTests[id].fact, round.item.evidence];
}

function uncertainty(round, probe) {
  const [fact] = addedFact(round, probe);
  const question = round.type === 'conflict' ? '这次取舍，什么让你犹豫？' : '你现在最拿不准的是哪一点？';
  return prompt('unclear', question, '', [
    choice('facts', fact),
    choice('explore', '两边都放不下，我想试着找一个共同理由'),
    ...(['unclear', 'conflict'].includes(round.type) ? [plural] : []),
    choice('incomparable', '两边的价值无法比较，先保留'), hold,
  ]);
}

function detail(last) {
  const condition = last.choice === 'qualify';
  return {
    ...prompt('detail', condition ? '需要满足什么条件？' : '你当时在意的是什么？', '', [hold]),
    input: condition ? '写下你的条件' : '写下自己的理由',
  };
}

function compareChoice(round, last) {
  const [id] = round.policyIds;
  const [reason, rule] = jointReasons[id][last.choice];
  return prompt('scope', '你为什么这样选？', '', [
    choice('reasonA', reason), choice('reasonB', rule), plural,
    choice('required', '我认为有义务这样做'),
    choice('personal', '我只想表达自己的选择'),
  ]);
}

function reasonTest(round, last) {
  const [id] = round.policyIds;
  const side = round.sources[0].choice;
  const change = last.choice === 'principle' ? round.item.cost[side] : reasonsByPolicy[id][side][2];
  return prompt('cost', round.item.question, change, choicesFor(round.item));
}

function remaining(id, side) {
  return prompt('remaining', '什么让你仍然这样选？', '', [
    choice('rule', reasonsByPolicy[id][side][1]),
    choice('other', decisionTests[id][side][0]), neither, hold,
  ]);
}

export function followUp(round, trail) {
  const { type, item, sources, policyIds, contrast } = round;
  const last = trail.at(-1);
  const id = contrast?.testId || policyIds[0];
  const source = sources.find(entry => entry.policyIds[0] === id);
  const decision = (kind, situation) => prompt(kind, item.question, situation, choicesFor(item));
  if (!last) return type === 'unclear' ? uncertainty(round, null) : firstPrompt(round);
  if (last.choice === 'skip') return null;
  if (last.choice === 'own') {
    if (last.kind === 'reason') return prompt('custom', '要不要换个条件，看看这个理由还成立吗？', '', [
      choice('outcome', '看看预期的效果变化后会怎样'), choice('principle', '看看需要付出代价时会怎样'),
      choice('open', '先记下这条理由'),
    ]);
    return null;
  }
  if (last.choice === 'qualify' || last.choice === 'neither') return last.note ? null : detail(last);
  if (last.choice === 'test') return decision('stake', item.cost[source.choice]);
  if (last.kind === 'reason' || last.kind === 'custom') {
    return last.choice === 'open' ? null : reasonTest(round, last);
  }
  if (last.kind === 'allocation' && ['practical', 'principle'].includes(last.choice)) {
    const change = last.choice === 'practical' ? contrast.change : item.cost[source.choice];
    return decision('distribution', change);
  }
  if (last.choice === 'other' && last.kind === 'remaining') {
    return decision('alternative', decisionTests[id][source.choice][1]);
  }
  if (last.choice === 'plural') return comparison();
  if (last.choice === 'facts') {
    const probe = trail.at(-2);
    const [, fact] = addedFact(round, probe);
    return decision('evidence', (probe?.situation || item.situation) + fact);
  }
  if (last.choice === 'explore') {
    if (last.kind === 'difference') {
      return prompt('impartial', mirrorConditions[id].common, '', choicesFor(item));
    }
    return prompt('shared', '这能解释两边的顾虑吗？', item.common, [
      choice('guides', '能，也能帮我作出选择'), choice('explains', '能，但我依然无法取舍'),
      choice('distinct', '我在意的是两个独立的理由'), choice('decline', '这个解释不符合我的想法'), hold,
    ]);
  }
  if (last.choice === 'guides') {
    const probe = trail.find(entry => ['cost', 'conflict', 'mirror', 'stake', 'distribution'].includes(entry.kind));
    return decision('reconsider', probe?.situation || item.situation);
  }
  if (last.choice === 'revise') return decision('revisit', item.situation);
  if (last.choice === 'unsure' && ['conflict', 'cost', 'stake', 'mirror', 'distribution'].includes(last.kind)) {
    return uncertainty(round, last);
  }
  if (!['yes', 'no'].includes(last.choice)) return null;
  if (last.kind === 'conflict') return compareChoice(round, last);
  if (source.choice === last.choice && !last.note) {
    if (last.kind === 'cost' && trail[0].choice === 'outcome') return remaining(id, source.choice);
    if (last.kind === 'distribution' && trail[0].choice === 'practical') return remaining(id, source.choice);
  }
  if (last.kind === 'mirror' && last.choice !== source.choice) {
    return prompt('difference', '你怎么看这两次不同的选择？', '', [
      choice('relevant', '这个条件确实会改变我的判断'),
      choice('exception', '我愿意用不同标准，保留这两次选择'),
      choice('explore', '我想试着找一条两边都能用的规则'),
      choice('revise', '我想重新判断原来的情形'), hold,
    ]);
  }
  return null;
}
