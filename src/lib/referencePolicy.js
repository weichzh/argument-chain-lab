export function hasDirection({ endorsements, agreeing, opposing }) {
  return endorsements === 1 && agreeing >= 2 && opposing < 2;
}

export function supportsClaim({ sameDirection, endorsed, corroborated, withdrawn }) {
  return sameDirection && endorsed && corroborated && !withdrawn;
}

export function admitsReference({ supported, distinguished, excluded, rejected }) {
  return supported && distinguished && !excluded && !rejected;
}

export function allowsOverall({ tradition, topics, domains, settled, counterexample, sparse, challenged }) {
  return tradition && topics >= 3 && domains >= 2 && settled && !counterexample && !sparse && !challenged;
}

const includesAll = (topics, other) => other.every(topic => topics.includes(topic));

function coverBy(candidates, evidence) {
  const covering = candidates.filter(candidate => candidates.every(other =>
    includesAll(evidence(candidate), evidence(other))));
  return covering.length === 1 ? covering[0] : null;
}

export function uniqueCover(candidates) {
  return coverBy(candidates, option => option.core);
}

export function maximalCores(candidates) {
  return candidates.filter(({ core }) => !candidates.some(other =>
    includesAll(other.core, core) && !includesAll(core, other.core)));
}

export function prefer(candidates, tests) {
  let remaining = candidates;
  for (const test of tests) {
    const preferred = remaining.filter(test);
    if (preferred.length) remaining = preferred;
  }
  return remaining;
}

export function selectSignal(candidates, supported, priority, confirmed, aligned) {
  return prefer(candidates.filter(supported), [priority, confirmed, aligned])[0] || null;
}

export function selectField(candidates, tests) {
  const finalists = prefer(maximalCores(candidates), tests);
  return uniqueCover(finalists) || coverBy(finalists, option => [...option.core, ...option.supports]);
}

export function retainsOverall({ settled, withheld, limited }) {
  return settled && !withheld && !limited;
}

export function selectOverall(candidates, eligible, retained) {
  const reference = uniqueCover(candidates.filter(eligible));
  return { reference, overall: reference && retained(reference) ? reference : null };
}

export function shareScope({ selected, overall, available }) {
  if (!selected && overall) return 'overall';
  return available ? 'field' : 'none';
}

export function shareSummary({ selected, overall, field }) {
  const scope = shareScope({ selected, overall: Boolean(overall), available: Boolean(field) });
  if (scope === 'overall') return { headline: overall.name, agreement: overall.agreement };
  if (scope === 'field') return { headline: field.title + ' · ' + field.name, agreement: field.agreement };
  return { headline: '还没有明确的流派', agreement: '' };
}
