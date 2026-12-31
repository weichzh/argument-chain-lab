const localTopics = new Set([
  'local', 'referendum', 'press', 'information', 'culture', 'ecosystem', 'growth', 'transport', 'platform',
  'affirmative', 'ownership', 'market', 'land', 'labour', 'workplace', 'wage', 'strike', 'automation', 'finance',
  'care', 'housing', 'school', 'future', 'climate', 'carbon', 'energy', 'precaution', 'pluralism', 'education',
  'access', 'parental', 'justice', 'punishment', 'algorithm', 'assembly', 'conscience', 'privacy', 'sortition',
]);

const rules = {
  parliament: ['court federal emergency', '全国性法律由常设议会通过。', '由常设议会制定全国性法律'],
  city: ['election referendum executive lobby participation', '市民选出常设代表机构，由它决定本市公共事务。', '由市民选出常设代表机构'],
  mayor: ['executive term', '城市日常管理由一位市长负责。', '由一位市长管理城市'],
  employment: ['labour wage workplace automation strike', '允许企业雇用职工，按约定支付工资。', '保留雇佣关系'],
  landOwnership: ['land property', '允许个人拥有土地所有权。', '土地可以归私人所有'],
  landSale: ['land', '允许个人出售自己拥有的土地。', '允许土地买卖'],
  communityService: ['conscience', '社区可以要求居民承担指定的公共服务。', '社区可以指定服务任务'],
  inheritance: ['inheritance', '允许个人把大额财产留给后代。', '允许继承大额财产'],
  relief: ['benefits', '有劳动能力但生活困难的人也能申请食品救济。', '向有劳动能力的人提供食品救济'],
  allowance: ['universal', '向有幼儿的家庭发放照护补贴，家长可以直接领取现金。', '发放幼儿照护现金补贴'],
  pension: ['pension', '在职人员应当缴纳养老保险费。', '由在职人员缴费养老'],
  insurance: ['health', '设立公共医疗保险。', '设立公共医疗保险'],
  rent: ['housing', '允许房主把住宅出租给别人居住。', '允许出租住宅'],
  paidLeave: ['parental', '父母照顾新生儿时，可以休带薪育儿假。', '设立带薪育儿假'],
  patent: ['patents', '发明人公开发明后，在一定期限内享有专利权。', '设立专利权'],
  borders: ['borders asylum citizenship migration integration world intervention aid solidarity trade peace alliance conscription',
    '保留国家之间的边界。', '保留国家之间的边界'],
  permit: ['borders', '外国人来本地工作，须先取得工作许可。', '要求外国人取得工作许可'],
  arbitration: ['world', '国家间发生争端时，本国应同意交给国际机构仲裁。', '接受国际仲裁'],
  alliance: ['alliance', '本国与其他国家结成长期军事同盟。', '结成长期军事同盟'],
  peacetime: ['conscription', '允许公民在和平时期服兵役。', '允许和平时期服兵役'],
};

const alternatives = {
  mayor: '市政事务由多人共同管理。',
  employment: '共同经营的人自行分工，分享劳动成果。',
  landOwnership: '土地归公众共有，使用者可以长期保留使用权。',
  allowance: '通过提供免费托育服务帮助家庭，不发现金补贴。',
  insurance: '居民接受基本诊疗的费用直接由公共资金支付。',
  rent: '住房由社区根据居住需要统一分配。',
  patent: '发明一经公开，任何人都可以自由使用。',
  borders: '各地居民可以自由迁徙，在哪里生活和工作由本人决定。',
  alliance: '本国可以与其他国家临时合作，每次单独决定是否提供军事援助。',
  peacetime: '平时只保留民间救援组织，遭到攻击时再组织武装防卫。',
};

const byTopic = new Map();
for (const [group, [topics, statement, label]] of Object.entries(rules)) {
  const list = topics.split(' ');
  for (const topic of list) {
    if (!byTopic.has(topic)) byTopic.set(topic, []);
    byTopic.get(topic).push({ group, id: list[0], statement, label });
  }
}

export function prerequisites(id, central) {
  if (central === 'yes') return byTopic.get(id) || [];
  if (!localTopics.has(id)) return null;
  return (byTopic.get(id) || []).filter(rule => rule.group !== 'city');
}

function condition(ask, state, { group, id, statement }) {
  if (!Object.hasOwn(state.gates, group)) {
    state.gates[group] = ask({ id, kind: 'gate', group, key: id + '/gate/' + group, statement });
  }
  return state.gates[group];
}

function substitute(ask, state, id, group) {
  const statement = alternatives[group];
  const reply = ask({ id, kind: 'alternative', group, key: id + '/without/' + group, statement });
  if (reply) state.positions[id] = { yes: 'alternative', no: 'none', unsure: 'unsure' }[reply];
}

export function applicable(ask, state, id) {
  const needs = prerequisites(id, state.gates.central);
  if (!needs) return '未采用常设全国政府这一前提';
  for (const rule of needs) {
    const answer = condition(ask, state, rule);
    if (!answer) return null;
    if (answer === 'yes') continue;
    const { group, label } = rule;
    if (group === 'city' && ['referendum', 'executive'].includes(id)) continue;
    if (group === 'arbitration' && answer === 'no') continue;
    if (answer === 'no' && alternatives[group] && id === rule.id) {
      substitute(ask, state, id, group);
      return null;
    }
    return answer === 'no' ? '未选择' + label : '尚未确定是否' + label;
  }
  return '';
}
