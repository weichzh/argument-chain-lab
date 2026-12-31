import { offer } from './ballot.js';
import { proposals, examples } from './proposals.js';

export const arrangements = {
  a: {
    D: '只要权力受到约束，选民直接投票或由民选代表决定政府去留，两种方式都可以接受。',
    A: '全国政府能否留任，只由选民直接投票决定。',
    B: '全国政府能否留任，只由选民选出的代表表决决定。',
    C: '全国政府要留任，既要经过选民直接投票，也要经过民选代表表决。',
  },
  b: {
    G: '君位世袭，由君主亲自执政。',
    C: '由独立的考核机构决定全国政府能否继续执政。',
    H: '最高领导人的职位不世袭，由领导人自己决定去留。',
    J: '全国政府能否留任，由执政党按党内程序决定。',
    K: '全国政府能否留任，由宗教法学者依照教法裁定。',
    L: '全国政府能否留任，由军方委员会集体决定。',
    D: '各地或各行业派出代表，共同决定全国政府能否留任。',
    A: '任命政府的机构根据履职考核决定政府能否留任。',
    B: '全国政府能否留任，由常设代表机构表决。',
    E: '全国政府只要符合事先规定的条件，就能继续执政。',
    F: '只在有人启动撤换程序时，才审查全国政府能否继续执政。',
  },
  local: {
    A: '每个地方都设立常设地方政府。',
    D: '每个地方自行决定是否设立常设机构。',
    E: '各公社自愿合作，受托人没有强制权，公社可以随时撤换他们。',
    F: '个人和自愿组织通过契约安排公共服务和仲裁。',
    B: '各级都不设常设政府和代表机构，只按具体事项临时委托。',
    C: '各级都不设常设行政机关，但可以设常设代表机构。',
  },
};

export const authorityLabels = {
  a: { A: '选民直接授权', B: '民选代表授权', C: '选民和代表共同授权', D: '授权方式可因制度而异' },
  b: {
    G: '世袭君主亲政', C: '独立考核机构决定留任', H: '个人掌权', J: '执政党决定留任', K: '宗教法学者裁决',
    L: '军方集体执政', D: '地方或行业代表共同决定', A: '按履职考核留任', B: '常设代表机构表决',
    E: '按预定条件留任', F: '只在撤换时审查',
  },
  local: { A: '地方政府自治', D: '地方自定组织形式', E: '公社自治', F: '自愿契约治理', B: '按事项临时委托', C: '代表机构自治' },
};

function recall(ask, authority) {
  const key = 'power/recall/' + authority;
  const prompt = { id: 'power', kind: 'institution', group: 'recall' };
  const vote = ask({ ...prompt, key, option: 'vote', statement: '居民可以发起投票，提前撤换全国政府。' });
  if (!vote || vote === 'unsure') return vote;
  if (vote === 'yes') {
    const petition = ask({ ...prompt, key: key + '/petition', option: 'petition', statement: '只有联署达到规定人数，居民才能发起罢免投票。' });
    if (!petition || petition === 'unsure') return petition;
    return petition === 'yes' ? 'D' : 'A';
  }
  const review = ask({ ...prompt, key: key + '/review', option: 'review', statement: '居民有权要求复核政府的留任决定。是否推翻原决定，由复核机构裁定。' });
  if (!review || review === 'unsure') return review;
  return review === 'yes' ? 'C' : 'B';
}

export function government(ask, state) {
  const central = ask({ id: 'power', kind: 'gate', key: 'power/central', group: 'central', statement: '你支持设立常设的全国政府吗？' });
  state.gates.central = central;
  if (!central) return;
  if (central === 'unsure') {
    state.positions.power = 'unsure';
    return;
  }
  const { a, b, local, temporary } = proposals.power.options;
  const choices = central === 'yes' ? { a, b } : { local, temporary };
  const power = offer(ask, { id: 'power', kind: 'position', key: 'power/position' }, choices);
  if (!power) return;
  state.positions.power = power;
  if (!arrangements[power] || power === 'local') return;
  state.checks.power = ask({ id: 'power', kind: 'check', key: 'power/check/' + power, statement: examples.power[power] });
  if (!state.checks.power) return;
  const authority = chooseAuthority(ask, power, arrangements[power]);
  state.institutions.authority = authority;
  if (power === 'b' && arrangements.b[authority]) state.institutions.recall = recall(ask, authority);
}

function chooseAuthority(ask, power, options) {
  return offer(ask, {
    id: 'power', kind: 'institution', group: 'authority', key: 'power/authority/' + power,
  }, options);
}

export function localAuthority(ask, state) {
  if (state.positions.power !== 'local') return;
  const autonomy = state.special.selfRule;
  const local = arrangements.local;
  const { E, F, B } = local;
  const selected = autonomy?.[1] === 'voluntary' && !autonomy.includes('permanent');
  const voluntary = autonomy?.at(-1) === 'private' ? { F, E, B } : { E, F, B };
  state.institutions.authority = chooseAuthority(ask, 'local', selected ? voluntary : local);
}
