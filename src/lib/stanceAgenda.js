import { allocationContrasts, dilemmas, mirrorConditions, stanceCases } from '../data/stanceCases.js';

const decided = entry => ['yes', 'no'].includes(entry?.choice);

const single = (type, entry) => ({
  type, item: stanceCases[entry.policyIds[0]], policyIds: entry.policyIds, sources: [entry],
});

function jointRound(pair, sources) {
  const distribution = pair.policies[0] === 'education_opportunity_fund';
  if (distribution && sources[0].choice === sources[1].choice) {
    const contrast = allocationContrasts[sources[0].choice];
    return {
      type: 'allocation', item: { ...stanceCases[contrast.testId], topic: '辅导名额与生活补贴' },
      contrast, policyIds: pair.policies, sources,
    };
  }
  if (!distribution && sources.every((entry, i) => entry.choice === pair.tension[i])) {
    return { type: 'conflict', item: pair, policyIds: pair.policies, sources };
  }
  return null;
}

export function planRounds(openings, extra = []) {
  const byId = Object.fromEntries(openings.map(entry => [entry.policyIds[0], entry]));
  const picked = new Set();
  const agenda = [];
  const available = entry => entry && entry.choice !== 'skip' && !picked.has(entry.policyIds[0]);
  const add = round => {
    if (!round || agenda.length >= 3) return;
    agenda.push(round);
    for (const id of round.policyIds) picked.add(id);
  };

  const written = openings.filter(entry => entry.note);
  if (written.length) add(single('expression', written[0]));
  const uncertain = openings.find(entry => available(entry) && entry.choice === 'unsure');
  if (uncertain) add(single('unclear', uncertain));
  const comparisons = dilemmas.flatMap(pair => {
    const sources = pair.policies.map(id => byId[id]);
    if (!sources.every(entry => available(entry) && decided(entry) && !entry.note)) return [];
    const round = jointRound(pair, sources);
    return round ? [round] : [];
  });
  add(comparisons.find(round => round.type === 'allocation') || comparisons[0]);
  const plain = entry => available(entry) && decided(entry) && !entry.note;
  const mirrors = openings.filter(entry => plain(entry) && mirrorConditions[entry.policyIds[0]]?.when === entry.choice);
  const paired = dilemmas.find(pair =>
    mirrors.includes(byId[pair.mirrorPolicy])
    && pair.policies.every((id, index) => plain(byId[id]) && byId[id].choice === pair.mirrorWhen[index])
  );
  const mirror = byId[paired?.mirrorPolicy]
    || mirrors.find(entry => entry.policyIds[0] === 'workplace_cogovernance')
    || mirrors.find(entry => entry.policyIds[0] !== 'speech_restriction')
    || mirrors[0];
  const candidates = openings.filter(entry => plain(entry) && entry !== mirror);
  const reason = candidates.find(entry => entry.choice !== mirror?.choice) || candidates[0];
  if (mirror && agenda.length < 2) add(single('mirror', mirror));
  if (reason) add(single('cost', reason));
  if (mirror && available(mirror)) add(single('mirror', mirror));
  for (const entry of written.filter(available)) add(single('expression', entry));
  const stake = openings.find(plain);
  if (stake) add(single('stake', stake));
  for (const entry of openings) {
    if (available(entry) && entry.choice === 'unsure') add(single('fact', entry));
  }

  for (const id of extra) {
    const entry = byId[id];
    if (!available(entry)) continue;
    const type = entry.note ? 'expression' : entry.choice === 'unsure' ? 'unclear' : 'cost';
    agenda.push({ ...single(type, entry), extra: true });
    picked.add(id);
  }
  return agenda;
}
