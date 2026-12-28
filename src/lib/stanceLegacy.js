import { originalDilemmas as dilemmas, reasonsByPolicy, originalCases as stanceCases } from '../data/stanceCases.js';
import { choice, choicesFor } from './stancePrompts.js';

const decided = answer => ['yes', 'no'].includes(answer?.choice);

export function legacyPlan(openings) {
  const byId = Object.fromEntries(openings.map(entry => [entry.policyIds[0], entry]));
  const available = dilemmas.filter(item => item.policies.every(id => decided(byId[id])));
  const matches = (item, pattern) => item.policies.every((id, index) => byId[id].choice === pattern[index]);
  const tension = available.find(item => matches(item, item.tension));
  const conflict = tension || available.at(-1);
  const singles = openings.filter(entry => decided(entry) && !conflict?.policies.includes(entry.policyIds[0]));
  const paired = available.find(item => item !== conflict && matches(item, item.mirrorWhen));
  const mirror = paired ? byId[paired.mirrorPolicy] : singles[0];
  const cost = singles.find(entry => entry.choice !== mirror.choice) || singles.find(entry => entry !== mirror);
  const unclear = openings.find(entry => entry.choice === 'unsure');
  const expression = openings.find(entry => entry.choice === 'own');
  const single = (type, entry) => entry && { type, policyIds: entry.policyIds, item: stanceCases[entry.policyIds[0]], sources: [entry] };
  const joint = conflict && {
    type: 'conflict', policyIds: conflict.policies, item: conflict, sources: conflict.policies.map(id => byId[id]),
  };
  return [
    single('expression', expression),
    single('unclear', unclear),
    tension && joint,
    single('mirror', mirror),
    single('cost', cost),
    !tension && joint,
  ].filter(Boolean);
}

export const legacyFollowUp = (round, trail) => {
  const { type, item, sources } = round;
  const last = trail.at(-1);
  const first = trail.find(entry => entry.kind === type);
  const prompt = (kind, question, situation, options) => ({ kind, question, situation, options });
  const decide = (kind, situation) => prompt(kind, item.question, situation, choicesFor(item));
  const unclear = () => prompt('unclear', '你现在拿不准的地方，更接近哪一种？', '', [
    choice('facts', '我想先弄清实际后果'),
    choice('explore', '两边都有放不下的理由，我想再想想'),
    choice('plural', '我认为两种选择都正当'),
    choice('incomparable', '我认为两边的价值无法比较，先保留'),
    choice('open', '我还说不清，先保留'),
  ]);
  const shared = () => prompt('shared', '这个想法能解释你为什么两边都在意吗？', item.common, [
    choice('guides', '能，也能帮我作出选择'),
    choice('explains', '能，但我依然无法取舍'),
    choice('distinct', '我在意的是两个独立的理由'),
    choice('decline', '这个解释不符合我的想法'),
    choice('open', '我还不能确定'),
  ]);
  const compare = () => prompt('comparison', '两种选择都正当，你怎么看它们各自的理由？', '', [
    choice('stronger', '一边的理由更强，另一边也站得住'),
    choice('equal', '两边的理由分量相当'),
    choice('incomparable', '我认为这些理由无法比较高下'),
    choice('open', '我还不知道能不能比较'),
  ]);

  if (!last) {
    if (type === 'expression') return prompt(type, '在这个情境里，你刚才写下的话还能表达你的想法吗？', item.mirror, [
      choice('keep', '仍然能表达我的想法'),
      choice('qualify', '我想为刚才的话加上限制'),
      choice('exception', '这两种情况我愿意用不同标准'),
      choice('open', '我暂时说不清楚'),
    ]);
    if (type === 'unclear') return unclear();
    if (type === 'mirror') return decide(type, item.mirror);
    if (type === 'cost') {
      const [outcome, principle] = reasonsByPolicy[round.policyIds[0]][sources[0].choice];
      return prompt('reason', '哪条理由更接近你当时的想法？', '', [
        choice('outcome', outcome),
        choice('principle', principle),
        choice('both', '两条理由我都在意'),
        choice('neither', '都没说中我的想法'),
      ]);
    }
    return decide(type, item.situation);
  }
  if (last.choice === 'skip') return null;
  if (last.kind === 'reason') {
    const direction = sources[0].choice;
    const [, , alteredOutcome] = reasonsByPolicy[round.policyIds[0]][direction];
    return decide(type, last.choice === 'outcome' ? alteredOutcome : item.cost[direction]);
  }
  if (last.choice === 'own') return null;
  if (type === 'expression') return null;
  if (last.choice === 'plural') return compare();
  if (last.choice === 'explore') return shared();
  if (last.choice === 'revise') return decide('revisit', item.situation);
  if (last.choice === 'guides') return decide('reconsider', first.kind === 'unclear' ? item.situation : first.situation);
  if (last.choice === 'facts') {
    const situation = type === 'mirror' ? item.mirror : item.situation;
    return decide('evidence', `${situation}${item.evidence}`);
  }
  if (last.kind !== type || type === 'unclear') return null;
  if (last.choice === 'unsure') return unclear();
  if (type !== 'conflict' && last.choice !== sources[0].choice) {
    return prompt('difference', '你怎样理解这两次不同的选择？', '', [
      choice('relevant', '刚才改变的条件足以让我改选'),
      choice('exception', '我愿意用不同标准，先保留这两次选择'),
      choice('explore', '我想看看两次选择有没有共同的理由'),
      choice('revise', '我想重新判断最初的情况'),
      choice('open', '我还说不清为什么，先停在这里'),
    ]);
  }
  const other = last.choice === 'yes' ? item.no : item.yes;
  return prompt('scope', '在同样的条件下，另一个人可以正当地作出相反的选择吗？', `对方选择了「${other}」。`, [
    choice('plural', '可以，两种选择都正当'),
    choice('required', `我认为有义务选择「${last.label}」`),
    choice('personal', '我只想表达自己的选择'),
    choice('open', '我还无法判断对方的选择是否正当'),
  ]);
};
