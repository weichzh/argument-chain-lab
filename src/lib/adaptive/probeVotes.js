import { offer } from './ballot.js';

const keysFor = {
  rate: ['lower', 'higher'],
  selfRule: ['consent', 'authority'],
  association: ['voluntary', 'limited', 'delegates', 'specific'],
  production: ['commons', 'private', 'diverse'],
  waterAuthority: ['temporary', 'permanent'],
  scope: ['required', 'permission', 'personal'],
  motive: ['nonviolence', 'risk', 'personal'],
  difference: ['condition', 'exception', 'separate', 'revise'],
  remaining: ['rule', 'other', 'otherRule'],
};

const scenes = {
  rate: '当地对大额遗产按一成征税。',
  selfRule: '两个社区共用一片牧场，放牧时间发生冲突。',
  association: '再考虑其他公共事务。',
  waterAuthority: '饮水危机解决后，各村还要处理日常公共事务。',
  reason: '你认同这个理由吗？',
  motive: '你认同这个理由吗？',
  scope: '再遇到相同的情况时，你认同这种做法吗？',
  difference: '你认同这个解释吗？',
  remaining: '你认同这个理由吗？',
};

const statements = {
  'power.1': '政府一直在改善民生，居民也能公开批评它。这样的政府可以不经定期选举长期执政。',
  'power.2': '即使一座城市的负责人很受欢迎，也应让居民定期投票决定他能否留任。',
  'income.2': '当地对大额遗产征收一成的税。有人继承的财富足够一生花用，对这笔遗产仍按一成征税。',
};

const situations = {
  mandate: '政府改善了民生，但现在禁止居民公开批评政府。这一题只问任期。',
  minimum: '有些家庭的基本生活没有保障。捐款和可以调拨的经费都已用完，仍有缺口。',
  ownership: '一家企业准备出售控股权。私人投资者和职工合作社出价相同，给职工的待遇也相同。合作社需要贷款。',
};

function binary(prompt) {
  if (prompt.kind === 'cooperation') {
    return { scene: prompt.scene, statement: '只能用各村自愿接受的办法解决，例如协商或各方同意的仲裁。' };
  }
  if (prompt.question === '你支持吗？') return { statement: statements[prompt.id] || prompt.scene };
  return { scene: situations[prompt.kind] || prompt.scene, statement: prompt.question };
}

function reasons(ask, base, options) {
  const vote = option => ask({ ...base, option, key: base.key + '/' + option, statement: options[option] });
  const outcome = vote('outcome');
  if (!outcome) return null;
  const principle = vote('principle');
  if (!principle) return null;
  if (outcome === 'yes' && principle === 'yes') return 'both';
  if (outcome === 'unsure' || principle === 'unsure') return 'open';
  if (outcome === 'yes') return 'outcome';
  if (principle === 'yes') return 'principle';
  for (const key of ['alternative', 'technical']) {
    if (!options[key]) continue;
    const reply = vote(key);
    if (!reply) return null;
    if (reply === 'yes') return key;
    if (reply === 'unsure') return 'open';
  }
  return 'neither';
}

export function probeVotes(ask, plan, prompt, prior, state) {
  const { topic: id, id: group } = plan;
  const { kind: type, options } = prompt;
  const scope = id === 'power' && group !== 'selfRule' ? state.institutions.authority : state.positions[id];
  const key = [id, 'special', group, scope, ...prior, type].join('/');
  const base = { key, id, group, type, index: prior.length, kind: 'special' };
  if (options.yes && options.no) return ask({ ...base, ...binary(prompt) });
  const scene = scenes[type] || prompt.scene;
  if (type === 'reason') return reasons(ask, { ...base, scene }, options);
  const choices = Object.fromEntries(keysFor[type].filter(k => options[k]).map(k => [k, options[k]]));
  const selection = offer(ask, { ...base, scene }, choices);
  if (selection === 'unsure') return options.unsure ? 'unsure' : 'open';
  if (selection === 'none') return 'none';
  return selection;
}
