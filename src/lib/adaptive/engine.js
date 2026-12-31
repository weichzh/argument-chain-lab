import bank from '../../data/adaptive.json' with { type: 'json' };
const { D, Qplan, twins, pairs } = bank;
export const edition = bank.edition;

const find = (n) => D[n - 1];
const conflict = {
  1: ['b'],
  2: ['b'],
  5: ['b'],
  8: ['b'],
  9: ['a', 'e0'],
  11: ['b', 'e0'],
  16: ['a'],
  26: ['e0', 'e1'],
  29: ['a'],
  30: ['a', 'e0'],
};
const codes = {
  1: '只谈可以由中央收回的那部分权力',
  2: '限于不交居民表决的项目',
  3: '只问只有建议权的常设代表如何产生',
  4: '只谈代表席位，保留居民直接参加的权利',
  5: '只讨论没有正当豁免理由的选民',
  6: '仅限允许竞选的时间段',
  7: '限于会限制人身自由的措施',
  8: '只讨论需要事先许可的报道',
  9: '只讨论无须批准的小型集会',
  10: '限于紧急情况下指定的服务',
  11: '已经取得独立批准',
  12: '只讨论本人认可的特殊情况',
  13: '只讨论确实可以出售的土地',
  14: '只讨论保留雇佣关系的行业',
  15: '限于没有被排除的岗位',
  16: '收入差距已达到本人所说的程度',
  17: '只讨论高收入者需要缴税的那部分收入',
  18: '只讨论上限之内仍允许继承的大额财产',
  19: '借款不涉及储户的资金',
  20: '仅限紧急食品救济',
  21: '仅比较需要额外照护的幼儿',
  22: '只问在职人员缴纳的这部分钱',
  23: '只讨论公共医保覆盖的成年人',
  24: '只讨论可以出租的闲置住宅',
  25: '休假期间只保留部分收入',
  26: '只讨论因材料不齐被系统拒绝的申请',
  27: '只讨论仍然有独占权的发明',
  28: '限于要求许可的行业',
  29: '只讨论已经属于优先接收范围的人',
  30: '只讨论对永久居民开放的福利',
  31: '只讨论已经逐案同意仲裁的争端',
  32: '只讨论已同意结盟的国家',
  33: '只讨论训练，不涉及服兵役',
};
const clarifyGuide = {
  condition: '保留本人指出的条件。条件尚未说明时，先不替本人作决定。',
  uncertain: '保留未定，愿意再谈时由本人选题。',
  unsuitable: '这个前提不适用，停止依赖它的后续题。',
  missing: '记下尚缺的信息，未补足前暂停。',
  either: '已记录对列出的做法没有偏好。',
  neither: '已记录对列出的做法都不赞成。',
  other: '只保留本人的说明，不代选任何一项。',
  skip: '本题略过，已经给出的回答仍保留。',
  finish: '停止这条追问，已经给出的回答仍保留。',
};
const general = {
  condition: '还要看具体条件',
  uncertain: '暂时没想好',
  missing: '还缺判断所需的信息',
  either: '对列出的做法没有偏好',
  neither: '列出的做法都不赞成',
  unsuitable: '题目的前提不适用',
  other: '另有主张',
  skip: '略过这道题',
};
const relation = {
  q: '这次的选择和原来的回答是什么关系？',
  a: '这是一个例外，通常仍按原答',
  b: '我原来的回答只适用于一部分情况',
  extra: ['两件事要分开判断', '我想回到原题重新考虑'],
};
const address = (k) =>
  ({
    base: '选市级代表',
    community: '选社区代表',
    mayor: '直选市长',
    national: '举行全国选举',
    issue: '表决本地项目',
    list: '选市级代表',
  })[k];
function region(t, k) {
  const n = t.num;
  if (n === 5) {
    const label = address(k);
    t.initial.q = label + '时，即使可以投空白票，也应要求选民参加投票吗？';
    if (k === 'issue') t.note = '参与项目表决、亲自到场和必须表明赞成或反对是三项不同的要求。';
    t.side.q = '上次只有三成选民参加。下次' + label + '时，还应让选民自行决定是否参加吗？';
  }
  if (n === 6) {
    const z = k === 'list' ? '参选团体' : '候选人';
    t.initial.q = address(k) + '时，应当允许' + z + '公开竞选吗？';
    if (k === 'list') {
      t.main.q = '参选团体开展基本竞选活动的费用应由谁承担？';
      t.main.b = '全部由参选团体自行筹集';
      t.main.extra = ['公共资金和参选团体共同承担'];
      t.a.q = '公共资金有限，每个参选团体应分得同样多的基本经费吗？';
      t.a.a = '每个团体相同';
      t.a.extra = ['每个团体先有相同的基本额度，再按支持人数追加'];
      t.b.q = '参选团体如果不能接受捐款，基本竞选费用还应全部自行筹集吗？';
      t.clar.known = '只允许统一发布各团体的资料';
      t.clar.what = '统一介绍团体资料的费用另议，不带入团体公开竞选的筹资问题。';
      t.stop = '不允许参选团体公开竞选，就不再问公开竞选的费用。统一发布参选团体资料的开支另议。';
      t.note = '只记录团体竞选的筹资办法，不把答案用于个人参选。';
    }
  }
}
function prepare(n, k = 'base') {
  const t = JSON.parse(JSON.stringify(find(n)));
  const c = t.env.find((e) => e.k === k);
  if (!c) throw Error(n + '/' + k);
  t.ctx = c;
  if (c.why) {
    t.block = c.why;
    return t;
  }
  if (n === 5 || n === 6) region(t, k);
  if (k === 'base') return t;
  if (n === 1 && k === 'parl') Object.assign(t.a, t.edits[0]);
  if (n === 2) {
    if (k === 'unknown') t.pause = '尚不清楚市级代表是否有权决定。先确认代表的权限，暂不指定某个机构。';
    else {
      t.main = t.edits[0];
      t.a = t.b = null;
      t.nonrep = true;
      t.mainSignal = '本人想讨论居民投票以外的决定办法';
      t.main.q = '不由居民直接投票，也没有能作决定的常设代表机构。项目最后应当交给谁决定？';
      t.note = '这里没有能定案的常设代表机构。只记录谁能定案，不据此推出选举制度。';
    }
    t.side = null;
    t.stop = '居民投票定案的主张已经明确，不再假设代表可以代替居民表决。';
  }
  if (n === 3) {
    t.ready = t.edits[k === 'party' ? 2 : k === 'list' ? 0 : 1];
    t.readyNote = k === 'party'
      ? '已确认投票选举，且两种选举办法都适用。直接比较席位分配。'
      : '代表产生办法已经确定，直接问席位如何分配。';
  }
  if (n === 7 && k === 'parl') {
    t.main = t.edits[0];
    t.a.q = '等议会批准会让救援晚一天开始，仍须先获议会批准吗？';
    t.b.q = '临时措施会限制居民外出，也可以先执行再交议会审查吗？';
  }
  if (n === 7 && k === 'rules') {
    t.ready = t.edits[1];
    t.readyNote = '本人只接受执行预定规则。仅在本人关心规则未覆盖的情形时追问。';
    t.askOnly = true;
  }
  if (n === 8) {
    t.main = t.edits[0];
    t.b = null;
    t.note = '没有行政审批部门时，仍可区分编辑部、当事人和独立评议机构的决定权。';
  }
  if (n === 13) {
    t.initial = t.edits[0];
    t.main = t.edits[1];
    for (const i of ['a', 'b']) {
      for (const f of ['q', 'a', 'b', 'cue']) t[i][f] = t[i][f].replaceAll('业主', '使用者');
    }
    t.a.extra = ['改由使用者和公众分享增值收益'];
    t.clar.excluded = '不承认专属使用权';
    t.clar.what = '只有无偿转让，没有可分配的转让收益。';
    t.clar.limited = '满足特定条件才可有偿转让使用权';
    t.clar.known = '只允许无偿转让使用权';
    t.stop = '使用权不能有偿转让，就没有转让增值收益可分配。';
    t.note = '使用权收益只记在使用权名下，不能推断承认私人土地所有权。';
    t.limit = '只讨论允许有偿转让的使用权';
  }
  if (n === 16) {
    t.pause = k === 'wait'
      ? '还不知道本人是否接受个人所得税。保留缩小差距的主张，暂缓加税题。'
      : '个人所得税已被排除。保留缩小差距的目标，不再问能否为此加征个税。';
  }
  if (n === 18 && k !== 'reject') {
    t.pause = k === 'wait'
      ? '税制还没有讨论。保留继承权回答，暂不自动转入遗产税。'
      : '本人已排除所有强制征税。保留继承权回答，不再问遗产税。';
  }
  if (n === 20) {
    t.initial.q = '自愿互助组织应向有劳动能力的困难居民提供食品救济吗？';
    t.main.q = '在这个互助组织领取食品救济，有劳动能力的人必须参加社区服务吗？';
    t.note = '仅记录自愿互助组织的规则，不能推及政府救济。';
  }
  if (n === 24) {
    t.ready = t.edits[k === 'public' ? 0 : 1];
    t.readyNote = '这一安排已经明确。只有本人关心继续居住的次序时才问，不能记作私人租约的续租权。';
    t.askOnly = true;
  }
  if (n === 25) {
    t.initial.q = '新生儿只有一名照护者。这名照护者应享有带薪育儿假吗？';
    t.pause = '只有一名照护者。保留对带薪假的回答，不问两人如何分配假期。';
    t.clar.known = '照护者休假期间保留全部收入';
    t.clar.what = '已明确保留全部收入，无须讨论两人如何分配。';
    t.note = '这项判断只涉及一名照护者是否享有带薪假。';
  }
  if (n === 27) {
    t.main = t.edits[0];
    t.note = '只问权利人是否必须接受有偿授权，不假设政府存在。';
  }
  if (n === 28 && k === 'visa') {
    for (const i of ['initial', 'main', 'a', 'b']) {
      for (const f of ['q', 'a', 'b']) {
        t[i][f] = t[i][f].replaceAll('工作许可', '工作签证').replaceAll('发放的许可', '发放的工作签证');
      }
    }
    t.initial.q = '到另一个国家工作，事先要取得目的国的工作签证吗？';
    t.main.q = '对需要工作签证的人，应限制每年发放的工作签证总数吗？';
    t.clar.limited = '只对部分行业要求工作签证';
    t.stop = '免办工作签证时，不再问签证数量。禁止来工作和不设国家及国界也各自结束，分开记录。';
    t.limit = '只讨论必须先取得工作签证的行业';
    t.note = '这里已明确工作许可采用工作签证的形式。只记录这类签证，不推断其他入境或居住安排。';
  }
  if (n === 33) {
    t.ready = t.edits[0];
    t.readyNote = '服役前提已被排除。只用训练版本，答案不用于兵役。';
    t.askOnly = true;
  }
  return t;
}

const opts = (q) => ({ a: q.a, b: q.b, ...Object.fromEntries((q.extra || []).map((line, i) => ['e' + i, line])) });
const ended = (why, kind = 'end') => ({ end: true, why, kind });
const request = (id, item, tag, cost, signal = '', scope = '') => ({ id, item, tag, cost, signal, scope });
const msgStop = (t, reply) => {
  if (t.num === 24 && reply === 'excluded') return '只考虑公租房，不把私人续租权的题目带到这里。';
  return '保留这项说明，结束依赖已排除前提的题目。';
};
function next(t, path = []) {
  if (t.block) return ended(t.block, 'blocked');
  if (t.ready) {
    if (!path.length) {
      return request(
        'direct',
        t.ready,
        '换用适用题目',
        1,
        t.askOnly ? t.readyNote : '',
        t.askOnly ? '' : t.readyNote,
      );
    }
    return ended(clarifyGuide[path[0]] || '只记录在当前前提下的回答。' + t.readyNote);
  }
  if (!path.length) return request('start', t.initial, '初答', 0);
  const [x, y, z] = path;
  if (x === 'u') {
    if (!y) return request('u', { q: '哪种说法更接近你的意思？' }, '说明原意', 1, '只在本人愿意补充时提问。');
    if (clarifyGuide[y]) return ended(clarifyGuide[y]);
    if (y === 'known') return ended(t.clar.what);
    if (y === 'excluded') {
      if (t.num !== 24) return ended(msgStop(t, y));
      if (!z) return request('public', t.edits[0], '只问公租房', 2, '本人想谈公租房分配时。');
      return ended(clarifyGuide[z] || '只记录公租房的顺序，不能写成支持私人租约续租。');
    }
    if (t.pause) return ended(t.pause);
    if (t.num === 9) return ended('已说明小型集会无须办理手续，不再重复询问小型集会的审批和通知要求。');
    if (!z) {
      if (t.scoped) return request('scoped', t.scoped, '按本人限定的范围补问', 2);
      if (t.num === 33) {
        return request('training', t.edits[0], '只问训练义务', 2, '本人想谈训练的强制性时。', codes[33]);
      }
      return request('scoped', t.main, '按本人限定的范围补问', 2, t.mainSignal || '', t.limit || codes[t.num]);
    }
    return ended(clarifyGuide[z] || '保留补充的条件。最后一答只适用于这个范围。');
  }
  if (x !== t.primary) {
    if (!t.side) return ended(t.stop);
    if (!y) return request('side', t.side, '本人提到条件时再问', 1, t.side.cue);
    if (clarifyGuide[y]) return ended(clarifyGuide[y]);
    if (!conflict[t.num]?.includes(y)) return ended('保留初答，补充这一次的判断。' + t.note);
    if (!z) return request('meaning', relation, '核对两次回答', 2, '只有本人想说明两次回答的关系时才问。');
    return ended(
      clarifyGuide[z] ||
        (z === 'e1'
          ? '标为希望重新考虑。在本人回到原题更正之前，初答仍保留。'
          : '按本人说法分开保存两次选择，初答保持不变。'),
    );
  }
  if (t.pause) return ended(t.pause);
  if (!y) return request('main', t.main, '继续了解这项主张', 1, t.mainSignal || '');
  if (clarifyGuide[y]) return ended(clarifyGuide[y]);
  if (t.mixed && y === 'e0') {
    return z
      ? ended(clarifyGuide[z] || '保留本次对两种产生方式的比例选择。')
      : request('mixed', t.mixed, '说明席位比例', 2, t.mixed.cue);
  }
  let branch = y, scope = '';
  if (y === 'e0' && t.num === 1) {
    branch = 'a';
    scope = '只问有地方立法权的那些事务。';
  }
  if (y === 'e0' && t.num === 3) {
    branch = 'a';
    scope = '只谈由居民投票产生的那部分席位。';
  }
  const q = memberAB(branch) ? t[branch] : null;
  if (!q) return ended('保留本人选定的办法，不再从另一种主张继续发问。');
  if (!z) {
    return request('next' + branch, q, q.req ? '补齐这一项决定' : '只追问一个条件', 2, q.req ? '' : q.cue, scope);
  }
  if (clarifyGuide[z]) return ended(clarifyGuide[z]);
  return ended((q.req ? '这项决定已经说明。' : '仅记录本条件下的选择，不修改初答。') + t.note);
}
const memberAB = (x) => x === 'a' || x === 'b';

const up = Qplan;
const ranks = Object.fromEntries(up.map((v, i) => [v.id, i]));
const byID = Object.fromEntries(up.map((v) => [v.id, v]));
const inList = (v, ...z) => z.includes(v);
const ask84 = (q, a, b, ...extra) => ({ q, a, b, extra });
const groupQ = (cue, ...line) => ({ ...ask84(...line), cue });
const clone = (v) => JSON.parse(JSON.stringify(v));
const cut = (id, why) => ({ id, irrelevant: why });
const answer = (h, t, i = 0) => h[t]?.[i]?.value || '';
function short(h, t) {
  const a = answer(h, t);
  if (t === 'power' && inList(a, 'noCentral', 'unsuitable')) {
    const y = answer(h, t, 1);
    if (y === 'unspecifiedMandate') return y;
    if (inList(y, 'communes', 'contracts')) return 'e2';
    if (inList(y, 'e1', 'e2', 'e3')) return y;
    if (a === 'noCentral' || y === 'noCentral') return 'noCentral';
  }
  return a === 'u' ? answer(h, t, 1) || 'u' : a;
}
function system(h) {
  const x = short(h, 'power');
  if (x === 'e3') return 'noAdmin';
  if (x === 'noCentral') return 'noCentral';
  if (inList(x, 'splitInstitutions', 'unspecifiedMandate')) return 'central';
  if (inList(x, 'e1', 'e2')) return x === 'e1' ? 'local' : 'shared';
  if (inList(x, 'a', 'b', 'e0')) return 'central';
  return 'unknown';
}
function rep(h) {
  const s = short(h, 'election');
  if (s === 'a') return 'board';
  if (inList(s, 'limited', 'oversight', 'drawCouncil')) return 'advice';
  if (inList(s, 'b', 'known', 'excluded')) return 'none';
  return 'unknown';
}
function electionType(h) {
  const x = answer(h, 'election'), y = answer(h, 'election', 1), z = answer(h, 'election', 2);
  if (
    x === 'a' && inList(y, 'a', 'e0') || x === 'u' && inList(y, 'limited', 'oversight') && inList(z, 'a', 'e0')
  ) return 'city';
  return '';
}
function who(h) {
  const x = answer(h, 'executive'), k = answer(h, 'executive', 1), z = answer(h, 'executive', 2);
  if (x === 'u' && k === 'e3' && inList(z, 'perCommunity', 'chosenTogether', 'rotate')) return 'temporary';
  if (inList(system(h), 'shared', 'noAdmin')) {
    return memberAB(x) && inList(k, 'a', 'b', 'e0', 'e1') && !(x === 'b' && k === 'e1') ? 'temporary' : '';
  }
  if (x === 'a') {
    if (k === 'a') return 'direct';
    if (k === 'directAppointer') return 'appointed';
    const source = rep(h) === 'board', central = system(h) === 'central';
    if (source && k === 'b' || source && central && k === 'e2') return 'board';
    if (central && k === (source ? 'e0' : 'b')) return 'appointed';
    if (k === (source ? (central ? 'e1' : 'e0') : (central ? 'e0' : 'b'))) return 'hire';
    if (!central && k === (source ? 'e1' : 'e0')) return 'rotation';
    if (!source && k === 'e1') return 'delegated';
    return 'single';
  }
  if (x === 'b') return k === 'a' ? 'votedGroup' : 'group';
  if (x === 'u' && k === 'e0' && inList(z, 'a', 'b')) return 'temporary';
  return '';
}

const additionalDeps = {
  referendum: ['power'],
  lobby: ['participation'],
  assembly: ['power'],
  privacy: ['power'],
  records: ['power'],
  justice: ['power'],
  health: ['power'],
  access: ['power'],
  participation: ['term'],
  parental: ['labour'],
  carbon: ['power'],
  tuition: ['power'],
};
const kindTopics7 = {
  planning: [
    '生产数量',
    '各地需要多少产品，生产者通常怎样安排产量？',
    '各地公开库存和需求，自愿协商产量',
    '各生产单位自行安排',
    '由共同设立的机构统一分配生产任务',
    '按上期实际用量补足库存',
  ],
  market: [
    '公交服务',
    '城市公交的日常运营由谁负责？',
    '公交工作人员共同管理',
    '由乘客和工作人员共同管理',
    '由各社区联合安排',
    '由专门的公共交通机构负责',
  ],
  competition: [
    '关键物资的供应',
    '一种必需品只有一个生产点供应，应增加独立的生产点吗？',
    '应当增加，减少对单一来源的依赖',
    '保留集中生产',
    '只在现有供应不足时增设',
    '由使用者和生产者共同决定',
  ],
  prices: [
    '必需品短缺时的分配',
    '必需品暂时不够分，先按什么原则分配？',
    '先满足最紧迫的实际需要',
    '每人先分到相同的份额',
    '按原先登记的需求比例分配',
    '由领取者共同协商',
  ],
  property: [
    '土地使用',
    '一块土地交给某个人或团体长期单独使用，应该允许吗？',
    '允许长期单独使用',
    '只在实际使用期间保留使用权',
    '共同使用，不设专属使用权',
    '由当地决定，不作统一安排',
  ],
  land: [
    '转交使用权',
    '使用者不再需要这块地时，可以自己指定下一位使用者吗？',
    '可以自行转交',
    '应交回共同安排',
    '需要受影响的人同意后才可转交',
  ],
  workplace: [
    '生产事务的决定',
    '生产单位的重要事务由谁决定？',
    '参加生产的人直接表决',
    '由参加生产的人推选代表决定',
    '生产者和使用者共同决定',
    '由受托的负责人决定',
  ],
  labour: [
    '劳动分工',
    '日常工作主要怎样分配？',
    '按能力和意愿自愿分工',
    '每个人按约定承担一定工作',
    '轮流承担必要工作',
    '由各生产小组统一安排',
  ],
  automation: [
    '设备更新后怎样分工',
    '使用新设备后，需要参加这项工作的人减少了。应当怎样安排？',
    '所有人一起缩短工作时间',
    '由空出时间的人自行选择其他工作',
    '使用新设备前先为受影响的人安排其他工作',
    '由工作小组集体决定',
  ],
  tax: [
    '公共事务所需的物资',
    '公共事务所需的物资主要怎样取得？',
    '按实际需要从共有物资中调配',
    '各地按约定份额提供',
    '逐项自愿募集',
    '每个人按能力承担一定份额',
  ],
  income: [
    '生活物资的分配',
    '取得生活物资时，是否要考虑每个人参加了多少劳动？',
    '按实际需要领取，不看劳动贡献',
    '按劳动贡献分配',
    '基本生活按需保障，其余按贡献分配',
    '人人领取相同份额',
  ],
  inheritance: [
    '个人用品的归属',
    '一个人去世后，他生前使用的个人物品怎样处理？',
    '允许按本人意愿留给家人或他人',
    '交回共同使用',
    '只保留有纪念意义的物品，其余交回',
    '按家人的实际需要分配',
    '没有可留给后人的个人物品',
  ],
  budget: [
    '物资短缺与公共服务',
    '共同储备不足时，应怎样维持基本公共服务？',
    '从其他地方调配物资',
    '减少其他用途的物资消耗',
    '临时缩减服务范围',
    '申请互助并约定日后补还',
    '由使用者协商决定',
  ],
  finance: [
    '扩大生产所需的资源',
    '扩大生产需要额外的设备和原料，主要从哪里取得？',
    '从共有的设备和原料中按需调配',
    '生产小组先自行积累',
    '与其他生产小组互借，约定归还',
    '共同评议项目后分配',
  ],
  welfare: [
    '基本生活保障',
    '个人无法独立取得生活所需时，应当如何保障基本生活？',
    '每个人都能按需领取基本生活物资',
    '先由亲友帮助，不足时再由大家补足',
    '只靠自愿互助',
    '只保障没有劳动能力的人',
  ],
  benefits: [
    '食品领取条件',
    '有劳动能力的人暂时没有参加工作，还能领取基本口粮吗？',
    '仍能按需领取',
    '须参加约定的工作才能领取',
    '只能临时领取',
    '要看未参加工作的原因',
  ],
  universal: [
    '幼儿照护',
    '家庭照顾幼儿时，最需要提供哪种共同支持？',
    '安排托育服务',
    '优先提供照护所需的物品',
    '托育和物品都提供',
    '只由家庭或亲友自行安排',
  ],
  care: [
    '老人日常照护',
    '老人不能独立生活，谁负责安排日常照护？',
    '由社区安排共同照护',
    '由家人负责',
    '由专业照护人员负责',
    '家人、邻里和专业人员一起承担',
    '由老人自己选择照护人',
  ],
  pension: [
    '老人的生活物资',
    '老人不再参加生产后，生活物资怎样保障？',
    '和其他人一样按需领取',
    '每人领取固定份额',
    '根据过去的劳动贡献分配',
    '先由家人提供，不足时共同补足',
  ],
  health: [
    '医疗资源的分配',
    '基本医疗服务应当对所有居民开放吗？',
    '人人都能按需要获得服务',
    '由参加互助的人共同使用',
    '先保障紧急救治，其他服务另行安排',
  ],
  housing: [
    '住房使用',
    '一户人家有空置的住房，其他人需要住处。房屋应怎样安排？',
    '由现有使用者决定是否让出',
    '由大家按居住需要重新分配',
    '长期空置才重新分配',
    '双方协商共同使用',
  ],
  parental: [
    '育儿期间的分工',
    '照顾新生儿的人应当暂时免去其他工作吗？',
    '有权暂停其他工作',
    '自行与其他人商量',
    '只减少部分工作',
    '按照护需要安排替代人手',
  ],
  education: [
    '新增教学资源',
    '有了更多教师和教学设备，应优先改善薄弱学校还是培养特长生？',
    '优先改善薄弱学校',
    '优先培养特长生',
    '两者同等优先',
    '由学校自行决定',
  ],
  tuition: [
    '高等教育的资源',
    '办大学所需的劳动和物资，主要由谁提供？',
    '各地共同提供',
    '由学校和学生共同安排',
    '由受益的生产单位提供',
    '各地与学校分担',
  ],
  climate: [
    '减排与工作安排',
    '减排会使一部分人无法继续原来的工作，哪一项优先？',
    '优先减排',
    '优先保留原来的工作',
    '先安排其他工作，再逐步减排',
    '共同决定减少生产的进度',
  ],
  carbon: [
    '减排改造',
    '生产设备需要改造以减少排放，谁先提供工具和人手？',
    '由生产单位自己安排',
    '从共有资源中调配',
    '生产单位和使用者共同承担',
    '按各方能提供的资源协商',
  ],
  energy: [
    '电力供应',
    '供电同样可靠时，应当允许社区自行组织供电吗？',
    '允许社区自行供电',
    '由当地电网统一供电',
    '社区自行发电，由电网统一调度',
  ],
  patents: [
    '发明的使用',
    '发明公开后，应当允许其他人直接使用吗？',
    '公开后人人可以使用',
    '一段时间内须经发明人同意',
    '满足基本生活需要时可以直接使用',
    '注明发明人后就可使用',
  ],
};
function require7(id, dep) {
  additionalDeps[id] = [...(additionalDeps[id] || []), dep];
}
require7('workplace', 'planning');
for (const id of new Set([...Object.keys(kindTopics7), 'access', 'migration', 'solidarity', 'trade', 'wage'])) {
  const dependency = ranks[id] <= ranks.tax ? 'ownership' : 'tax';
  require7(id, dependency);
}

const labels4 = {
  court: '法律的制定与审查',
  property: '土地归属与使用权',
  care: '老人照护费用与服务',
  participation: '投票的参与义务',
  universal: '幼儿照护支持',
  power: '全国政府的设置与留任',
  labour: '雇佣与劳动报酬',
  tax: '个人所得税',
  parental: '育儿期间的保障',
  borders: '工作许可与国界',
  transparency: '讨论意见的公开',
  service: '执行任务与提出异议',
  term: '留任与轮换',
  executive: '日常管理与临时委托',
};
for (const v of up) {
  v.deps = [...new Set([...v.deps, ...(additionalDeps[v.id] || [])])].sort((a, b) => ranks[a] - ranks[b]);
  v.title = labels4[v.id] || v.title;
}
const commonVariants = {
  migration: ['movement', '自由迁居与公共服务'],
  integration: ['water', '社区共用水源'],
  solidarity: ['relief', '社区之间的物资互助'],
};
const familiarTitles5 = {
  aid: '跨地区的医疗物资援助',
  election: '市级代表的权限与产生方式',
  lobby: '公开竞选与经费',
  justice: '监禁与提前出狱',
  market: '城市公交由谁经营',
  income: '缩小收入差距',
  budget: '经济低迷时的借款',
  culture: '伴侣关系与家庭登记',
  school: '公民课的学习方式',
  transport: '道路通行的优先顺序',
  integration: '跨境河流的用水规则',
  world: '国际仲裁与裁决执行',
};
for (const v of up) if (familiarTitles5[v.id]) v.title = familiarTitles5[v.id];
const localTitles5 = {
  assembly: '集会与场地使用',
  health: '社区医疗互助',
  tuition: '社区办学与学费',
  executive: '跨社区事务的临时委托',
  access: '无障碍设施的共同约定',
};
function topicTitle4(v, h) {
  const id = v.id, sys = system(h);
  if (inKind7(id, h)) return kindTopics7[id][0];
  if (id === 'automation' && alternativeLabour7(v, h)) return '设备更新后的共同分工';
  if (id === 'court' && answer(h, 'power', 1) === 'contracts') return '契约与争议处理';
  if (commonVariants[id] && countries(h) === 'absent') return commonVariants[id][1];
  if (id === 'court' && sys === 'shared') return '共同规则的争议';
  if (id === 'land' && landKind(h) === 'rights') return '土地使用权的转让与补偿';
  if (id === 'land') return '土地买卖与增值收益';
  if (id === 'term' && who(h) === 'temporary') return '临时委托与轮换';
  if (inList(sys, 'shared', 'noAdmin') && localTitles5[id]) return localTitles5[id];
  return v.title;
}
const hints5 = {
  local: '共同规定基本要求、地方没有制定权',
  sortition: '居民直接参加、交给办事人处理',
  court: '受影响的人共同决定、不设审查',
  lobby: '统一发布资料、限定竞选时段、没有这项选举',
  speech: '只针对具体个人时才可禁止',
  press: '先征求意见、只审查特定报道',
  assembly: '只需通知、只限制大型集会',
  disobedience: '免去拘留，保留罚款',
  autonomy: '告知风险、规定等待时间',
  records: '延后隐去姓名、一开始就不公开',
  trial: '补交证据的理由、其他审理安排',
  punishment: '减轻罚款、不采用罚款',
  reparations: '只补偿仍在承受损失的后代',
  affirmative: '按个人实际学习机会决定',
  planning: '先定最低产量，其余自行决定',
  property: '不同土地分别安排、只承认使用权、没有专属使用权',
  land: '只允许无偿转让、满足条件才可出售',
  labour: '部分行业保留雇佣、不按劳动取得报酬',
  income: '只保障基本生活、差距特别大时再干预',
  benefits: '救济期限、社区服务、不设这类救济',
  care: '分担费用、照护保险、社区照护',
  access: '先定基本要求，其余按需求增设',
  pluralism: '共同文化和各群体的传统并重',
  religion: '居民自行主持、只办纪念仪式',
  education: '同等优先、学校自定用途',
  growth: '限制用水量，允许节水后扩产',
  future: '同等重视、先保障当代基本生活',
  carbon: '共同分担、先垫付再分期偿还',
  energy: '社区发电，电网统一供电',
  patents: '奖励发明、部分领域例外、不设独占期',
  asylum: '按需要接收、不按国界区分',
  aid: '不按国别区分、平均分配',
  solidarity: '先留足近期口粮、按缺粮人数分配',
  alliance: '临时合作、按威胁决定、不设武装力量',
  conscription: '志愿者不足时才服役、只训练、不设武装力量',
};
const regionalHints5 = {
  migration: '只需告知、住房和供水不足时协商',
  integration: '最低供水量、遇到争议再协商',
  solidarity: '按约定互助、各户自愿捐助',
};
function choiceHint5(t) {
  if (t.regional) return regionalHints5[t.id];
  if (t.id === 'term') return t.initial.extra[0];
  return t.comboHint || (grouped4(t) ? comboNames3[t.id] : '') || hints5[t.id] || '';
}

function useVote4(h) {
  const source = who(h), exec = answer(h, 'executive'), appointment = answer(h, 'executive', 1);
  if (source === 'direct') return 'mayor';
  if (source === 'hire' && answer(h, 'executive', 2) === 'hiringVote') return 'shortlist';
  if (electionType(h)) return 'city';
  if (source === 'votedGroup') return 'group';
  const a = answer(h, 'sortition'), b = answer(h, 'sortition', 1), z = answer(h, 'sortition', 2);
  if (a === 'a' && inList(b, 'b', 'e0') || a === 'u' && b === 'limited' && inList(z, 'b', 'e0')) {
    return 'community';
  }
  if (
    inList(system(h), 'shared', 'noAdmin') &&
    (exec === 'a' && appointment === 'a' || exec === 'b' && appointment === 'b')
  ) return 'delegate';
  if (
    answer(h, 'court') === 'a' && inList(answer(h, 'court', 1), 'electedLegislators', 'partlyElected', 'twoHouses')
  ) return 'legislators';
  if (answer(h, 'power') === 'a' && answer(h, 'power', 1) === 'a') return 'confidence';
  if (answer(h, 'power') === 'a' && inList(answer(h, 'power', 1), 'b', 'e0')) return 'national';
  if (answer(h, 'power') === 'b' && inList(answer(h, 'power', 2), 'recallVote', 'petitionRecall')) return 'recall';
  if (inList(short(h, 'referendum'), 'a', 'known', 'limited', 'eitherTrigger')) return 'issue';
  if (answer(h, 'referendum', 2) === 'petitionVote') return 'petition';
  if (inList(answer(h, 'court', 1), 'citizenLaw', 'advisedLaw', 'sortitionLaw')) return 'law';
  if (short(h, 'election') === 'drawCouncil') return 'cityRules';
  if (answer(h, 'court', 2) === 'publicReview') return 'review';
  if (source === 'board' && answer(h, 'term') === 'e0') return 'extension';
  if (z === 'bindingElection') return 'binding';
  if (inList(short(h, 'power'), 'a', 'e0')) return 'mandate';
  return '';
}
function polling(h) {
  return useVote4(h);
}
const voteTitle4 = {
  cityRules: '表决市级重大规则',
  mayor: '直选市长',
  city: '选市级代表',
  group: '选城市管理小组',
  community: '选社区代表',
  national: '选出决定政府去留的代表',
  confidence: '表决全国政府能否留任',
  recall: '表决是否罢免全国政府',
  issue: '表决本地项目',
  law: '表决全国性法律',
  review: '表决一部法律是否违反基本规则',
  shortlist: '从合格应聘者中投票选出市长',
  petition: '联署达标后表决本地项目',
  extension: '表决是否允许市长超期留任',
  binding: '选举有权制定共同规则的社区代表',
  delegate: '投票选临时办事人',
  legislators: '选全国议员',
  mandate: '全国政府接受定期选举授权',
};
function pollCandidates4(poll) {
  return inList(
    poll,
    'mayor',
    'city',
    'group',
    'community',
    'national',
    'delegate',
    'legislators',
    'binding',
    'shortlist',
  );
}
function taxChoice(h) {
  const s = short(h, 'tax'), detail = answer(h, 'tax', 1);
  if (s === 'excluded' || inList(detail, 'refuseTax', 'voluntaryOnly')) return 'all';
  if (s === 'currency' || detail === 'cashless') return 'none';
  if (s === 'b') return 'reject';
  if (inList(s, 'a', 'known', 'limited')) return 'base';
  return 'wait';
}
function hasCommunity4(h, id) {
  const choice = commonVariants[id];
  return !!choice && countries(h) === 'absent' && h.borders?.at(-1)?.values?.includes(choice[0]);
}
function communityItem4(id, h) {
  if (!hasCommunity4(h, id)) {
    return cut(id, commonVariants[id] ? '没有选择讨论这项跨社区事务。' : '已明确不设国家和国界。');
  }
  const common = { id, cat: 'opt', title: commonVariants[id][1], separate: true, regional: true };
  if (id === 'migration') {
    return qualify(
      {
        ...common,
        initial: ask84(
          '迁往另一个社区长期生活，需要先征得当地同意吗？',
          '可以自由迁居',
          '须先征得当地同意',
          '只需告知，不能拒绝',
          '仅在住房或供水不足时需要协商',
          '不实行固定的社区成员资格',
        ),
        a: groupQ(
          'moveServices',
          '新迁入的居民可以立即和原有居民一样使用共同出资的服务吗？',
          '迁入后就可以',
          '参与分担开支后才可以',
          '基本服务立即开放，其余另行约定',
          '由使用服务的人共同商议',
        ),
        b: groupQ(
          'moveLimits',
          '当地有足够的住房和用水，居民仍可拒绝他人迁入吗？',
          '仍可拒绝',
          '不能拒绝',
          '只能根据事先公开的条件决定',
        ),
        clarify: {
          e0: groupQ(
            'moveServices',
            '迁入并告知当地后，可以立即使用社区共同提供的服务吗？',
            '可以立即使用',
            '先分担开支',
            '基本服务立即开放，其余另行约定',
          ),
        },
      },
      '自由迁居',
      '只讨论社区之间的迁居，不涉及国籍。',
    );
  }
  if (id === 'integration') {
    return qualify(
      {
        ...common,
        initial: ask84(
          '几个社区共用一条河流，用水规则应当一起制定吗？',
          '共同制定',
          '各自制定',
          '只共同约定最低供水量，其余各自决定',
          '每次出现争议时再共同协商',
        ),
        a: groupQ(
          'waterDecision',
          '上游和下游意见不一，共同规则怎样才能生效？',
          '所有受影响的社区都同意',
          '按事先约定的多数通过',
          '先保证各地基本用水，其余部分继续协商',
          '只约束愿意加入约定的社区',
        ),
        b: groupQ(
          'waterDamage',
          '上游取水使下游的基本用水不足，应该怎样处理？',
          '双方重新商定取水量',
          '上游先减少取水',
          '请双方认可的人调解',
          '仍由各地自行决定',
        ),
      },
      '用水协作',
      '只讨论几个社区共用的水源。',
    );
  }
  return qualify(
    {
      ...common,
      initial: ask84(
        '邻近社区即将缺粮，本地应当拿出部分储备粮支援吗？',
        '应当支援',
        '没有这样的义务',
        '只按事先约定的互助办法支援',
        '由各户自愿捐出，不动用共同储备',
      ),
      a: groupQ(
        'foodPriority',
        '本地口粮只够一周，邻近社区明天就会断粮，应该怎样安排？',
        '先帮即将断粮的社区',
        '先留足本地一周的口粮',
        '各地按人数分配，分担短缺',
        '共同商定最低保障量，再分配余粮',
      ),
      b: groupQ(
        'foodPact',
        '如果以前各社区共同出资储粮，并约好缺粮时互助，这次应该支援吗？',
        '按约定支援',
        '仍由每个社区自行决定',
        '重新协商可以拿出的份额',
      ),
    },
    '社区互助',
    '只讨论社区之间的粮食互助。',
  );
}

function activeDeps4(v, h) {
  if (answer(h, 'ownership') === 'inKind') {
    if (v.id === 'land') return ['ownership', 'property'];
    if (v.id === 'benefits') return ['ownership', 'welfare'];
    if (v.id === 'automation') return ['ownership', 'labour'];
    if (Object.hasOwn(kindTopics7, v.id) || v.id === 'wage') return ['ownership'];
  }
  if (v.id !== 'participation') return v.deps;
  const poll = useVote4({ ...h, term: [] });
  if (who(h) === 'board' && inList(poll, '', 'mandate', 'binding')) return v.deps;
  return v.deps.filter((k) => k !== 'term');
}

function hadLaw(h) {
  if (system(h) === 'shared') return false;
  return answer(h, 'court') === 'a';
}
function noCourts(h) {
  return hadLaw(h) && answer(h, 'court', 1) === 'e2';
}
function landKind(h) {
  const s = short(h, 'property');
  if (s === 'e3') {
    return ({ privateUses: 'base', publicUses: 'rights', commonUses: 'none' })[answer(h, 'property', 2)] ||
      'unknown';
  }
  if (inList(s, 'a', 'e0', 'e4')) return 'base';
  if (s === 'e2' || s === 'b' && answer(h, 'property', 1) === 'e1') return 'none';
  if (inList(s, 'e1', 'e5') || s === 'b' && inList(answer(h, 'property', 1), 'a', 'b', 'e0', 'e2')) {
    return 'rights';
  }
  return 'unknown';
}
const groupsWithoutBorders = [
  'asylum',
  'citizenship',
  'migration',
  'integration',
  'world',
  'intervention',
  'aid',
  'solidarity',
  'trade',
  'peace',
  'alliance',
  'conscription',
];
function countries(h) {
  const s = short(h, 'borders');
  if (s === 'excluded') return 'absent';
  if (inList(s, 'a', 'b', 'known', 'limited', 'states')) return 'yes';
  return 'unresolved';
}
const qualify = (t, version, scope) => {
  t.version = version;
  t.scope = scope;
  return t;
};
function swapStrings(t, from, to) {
  for (const key of ['initial', 'a', 'b', 'main', 'side', 'clar', 'after']) {
    if (t[key]) t[key] = JSON.parse(JSON.stringify(t[key]).replaceAll(from, to));
  }
}

function termSet(id, _h, mode, def) {
  if (mode === 'direct') return qualify(def, '直选市长', '由市民选出一位市长');
  const q = ask84, g = groupQ;
  const alt = {
    board: [
      q('由市级代表机构选任的市长，连续任职应有上限吗？', '应设上限', '不设上限', '超出上限须交市民表决'),
      g('代表机构更替', '市级代表已全部更换，仍须限制同一位市长连续任职吗？', '仍须限制', '可以不限制'),
      g('反复续任', '同一人已连续任职十二年，仍可再次获选吗？', '这时应换人', '仍可续任'),
    ],
    appointed: [
      q('上级任命的市长，连续任职应有时间上限吗？', '应设上限', '不设上限', '通过定期考核就可留任'),
      g('考核', '每年通过独立考核，仍须在上限到达时离任吗？', '仍须离任', '可以续任'),
      g(
        '当地居民意见',
        '市长已经连续任职十二年。如果当地居民要求更换，任命方应当换人吗？',
        '应该更换',
        '仍可续任',
      ),
    ],
    hire: [
      q(
        '公开招聘的市长，任满一定年限后必须重新接受公开选聘吗？',
        '应重新选聘',
        '考核合格即可留任',
        '届满必须换人',
      ),
      g('绩效', '现任市长考核优秀，也须重新接受选聘吗？', '仍须重新选聘', '可以继续留任'),
      g('任职时间', '已经任职十二年，还可以只凭考核合格留任吗？', '应重新选聘', '可以继续留任'),
    ],
    group: [
      q('共同管理城市的成员需要定期轮换吗？', '至少要定期更换一部分', '允许原班成员继续负责', '每次都要全部更换'),
      g('交接成本', '新成员要用很长时间才能熟悉工作，仍须定期更换吗？', '仍须更换', '可以暂缓轮换', '分批更换'),
      g('长期没有新成员', '已经连续十年没有新成员，仍可以维持原班人马吗？', '应更换一部分', '可以保持不变'),
    ],
    temporary: [
      q(
        '下次再合办同类事务，可以让同一个人继续负责吗？',
        '应当换人',
        '可以继续由原来的人负责',
        '隔一次才能再负责',
      ),
      g('上次经验', '上任负责人有不可替代的经验，也必须换人吗？', '仍须换人', '可以例外'),
      g('连续负责次数', '同一个人连续负责五次后，下次须换人吗？', '须换人', '仍能继续负责'),
    ],
    rotation: [
      q(
        '各区轮流派人管理城市。再次轮到同一区时，可以派上次的人吗？',
        '同一区也须换人',
        '可以再派同一个人',
        '只能再派一次',
      ),
      g('人才有限', '这个区目前只有上次的人愿意负责，也须换人吗？', '仍要换人', '可以继续派他'),
      g('长期代表同一区', '一个人已代表这个区五次，还可以再派同一个人吗？', '应该换人', '仍可以'),
    ],
    single: [
      q('同一位城市负责人连续任职的时间应当有上限吗？', '应设时间上限', '不设时间上限', '定期考核合格后可以继续'),
      g('任职表现', '任职表现一直很好，到达上限时也须离任吗？', '仍须离任', '可以例外'),
      g('连续任职的年限', '已经连续任职十二年，还可继续任职吗？', '这时应换人', '可以继续'),
    ],
  };
  const key = mode === 'votedGroup' ? 'group' : mode === 'delegated' ? 'single' : mode;
  if (!alt[key]) return cut(id, '没有确认可连续任职的负责人，暂不问连任或轮换。');
  const [initial, a, b] = alt[key];
  return qualify(
    { ...def, initial, a, b },
    ({
      board: '代表选任',
      appointed: '上级任命',
      hire: '公开招聘',
      group: '多人轮换',
      temporary: '临时委托',
      rotation: '各区轮派',
      single: '一人负责',
    })[key],
    '沿用刚才选择的负责人产生办法',
  );
}

function waterRule7(h) {
  return answer(h, 'local') === 'b' && inList(answer(h, 'local', 1), 'a', 'e0');
}
function resolveOld(v, h) {
  const id = v.id,
    sys = system(h),
    generalRule = sys === 'central',
    flat = sys === 'shared',
    noAdmin = flat || sys === 'noAdmin',
    r = rep(h);
  if (id === 'trade' && answer(h, 'tax', 1) === 'landTaxOnly') return cut(id, '只征土地价值税，跳过加征关税。');
  if (groupsWithoutBorders.includes(id)) {
    if (countries(h) === 'absent') return communityItem4(id, h);
    if (countries(h) === 'unresolved') return cut(id, '还不知道是否保留国家和国界。暂缓依赖这项前提的题。');
  }
  let t = v.cat === 'one' ? prepare(v.n) : clone(v.cat === 'two' ? twins[id] : pairs[id]);
  t.id = id;
  t.cat = v.cat;
  t.version = '一般情形';
  t.scope = '';
  if (id === 'executive') {
    if (flat) {
      Object.assign(t, t.sync);
      t.temp = true;
      t.a.a = '由参加者直接投票选出';
      t.b.b = '由所有参与者投票选出';
      return qualify(t, '临时委托', '不设常设政府或常设代表机构，居民按事项协作');
    }
    const key = r === 'board' ? (generalRule ? 'board' : 'boardLocal') : (generalRule ? 'upper' : 'local');
    t.a = t.replace[key];
    return qualify(
      t,
      ({ board: '代表有决定权', boardLocal: '地方代表有决定权', upper: '其他选任办法', local: '本地选任' })[key],
      r === 'board' ? '已决定设置有决定权的市级代表机构' : '尚未授予常设市级代表机构决定权',
    );
  }
  if (id === 'court' && flat) {
    Object.assign(t, t.sync);
    t.temp = true;
    return qualify(t, '共同规则的争议', '不设常设政府和常设代表机构');
  }
  if (id === 'property' && !generalRule) {
    swapStrings(t, '政府', '负责这项工程的各方');
    return qualify(t, '共同建设', '围绕共同建设的项目回答，不假定由政府征地');
  }
  if (id === 'term') return termSet(id, h, who(h), t);
  if (v.cat === 'opt') return conditionalForm(t, h, sys);
  if (v.cat === 'two') return t;
  let k = 'base', context = '';
  if (id === 'federal') {
    if (!generalRule) return cut(id, '未确认有可收回地方权限的中央政府。');
    if (!inList(short(h, 'local'), 'a', 'e0') && !waterRule7(h)) {
      return cut(id, '尚未确认地方对这类事务有制定规则的权力。');
    }
    if (hadLaw(h)) k = 'parl';
  }
  if (id === 'referendum') {
    k = r === 'board' ? 'base' : r === 'advice' ? 'advice' : r === 'none' || flat ? 'other' : 'unknown';
  }
  if (id === 'election' && flat) return cut(id, '明确不设各级常设代表机构，不问市级代表席位。');
  if (id === 'participation' || id === 'lobby') {
    const poll = polling(h);
    if (
      id === 'lobby' && (short(h, 'participation') === 'excluded' || answer(h, 'participation') === 'unsuitable')
    ) return cut(id, '已表示这项投票或其前提不适用，略过相应竞选问题。');
    if (!poll) return cut(id, '上文没有明确适用的投票。');
    if (id === 'lobby' && !pollCandidates4(poll)) {
      return cut(
        id,
        poll === 'mandate' ? '仅确认要定期授权，尚未确认投票选人。' : '只确认了对事项的表决，未确认选人。',
      );
    }
    const name = voteTitle4[poll];
    k = inList(poll, 'mayor', 'community', 'national', 'issue') ? poll : 'base';
    t = prepare(v.n, k);
    t.cat = 'one';
    if (id === 'participation') {
      t.initial.q = name + '时，即使可以投空白票，也应要求有投票权的人参加吗？';
      t.side.q = '上次只有三成有投票权的人参加。下次' + name + '时，还可以自行决定是否参加吗？';
    } else {
      if (poll !== 'mayor') {
        swapStrings(t, '候选人', '参选者');
        swapStrings(t, '每位参选者', '每个参选者');
        swapStrings(t, '每名参选者', '每个参选者');
        swapStrings(t, '每人', '每个参选者');
        t.initial.q = name + '时，应当允许参选的个人或团体公开竞选吗？';
        t.clar.excluded = '没有个人或团体参选';
        t.note = '参选者可以是个人或团体，只问刚才选定的投票。没有参选者就结束。';
      }
    }
    if (id === 'participation' && inList(poll, 'law', 'issue', 'confidence', 'recall', 'review')) {
      t.note = '只讨论这次表决。要求参加、要求到场和要求明确赞成或反对各自判断。';
    }
    return qualify(t, name, '只讨论' + name + '这一次投票');
  }
  if (id === 'press' && (noAdmin || noCourts(h))) k = noAdmin ? 'peer' : 'base';
  if (id === 'land') {
    k = landKind(h);
    if (answer(h, 'property', 2) === 'localUses') return cut(id, '其他用地由各地决定，暂不统一询问买卖或转让。');
    if (k === 'none') return cut(id, '没有可供私人转让的土地所有权或专属使用权。');
    if (k === 'unknown') return cut(id, '尚未确认有可供转让的所有权或专属使用权。');
  }
  if (id === 'wage' && !inList(short(h, 'labour'), 'a', 'limited')) return cut(id, '未确认存在雇佣和工资。');
  if (id === 'income' || id === 'inheritance') {
    k = taxChoice(h);
    if (id === 'inheritance' && k === 'none') k = 'wait';
  }
  if (id === 'benefits' && (noAdmin || short(h, 'welfare') === 'e2')) k = 'mutual';
  if (id === 'patents' && !generalRule) k = 'peer';
  if (id === 'migration') {
    const c = short(h, 'citizenship');
    if (c === 'e2' || c === 'e4') {
      return cut(id, c === 'e2' ? '已选择不按国籍区分居民。' : '不设外籍永久居民身份。');
    }
    if (!inList(c, 'a', 'b', 'e0', 'e1', 'e3', 'e5', 'denyCitizenship')) {
      return cut(id, '尚未确认用国籍区分居民，暂缓国籍优先顺序。');
    }
  }
  if (id === 'conscription' && short(h, 'alliance') === 'excluded') return cut(id, '前面已经排除武装力量。');
  t = prepare(v.n, k);
  t.cat = v.cat;
  if (t.block) return cut(id, t.block);
  if (id === 'sortition' && flat) {
    t.initial.q = '居民临时商议一项社区事务时，需要专门选出代表参加这次讨论吗？';
    t.initial.a = '这次另选居民代表';
    t.main.q = '只为这次讨论选出的居民代表，应该怎样产生？';
    swapStrings(t, '从愿意任职但不愿竞选的居民中抽签', '从愿意参与但不愿竞选的居民中抽签');
    t.clar.known = '这次交给受托的办事人处理，不另选代表';
    t.clar.excluded = '居民自行参加这次讨论，不另设代表';
    t.mixed.q = '这次临时选出的代表中，抽签和选举各占多少席位？';
    t.a.q = '如果这次讨论要作出所有居民都须遵守的决定，临时代表仍由抽签产生吗？';
    return qualify(t, '临时代表', '只谈这次讨论，不设常设席位');
  }
  if (id === 'press' && noCourts(h)) {
    t.main.extra = t.main.extra.filter((w) => !w.includes('法院'));
  }
  if (id === 'emergency') {
    if (hadLaw(h)) t.moreClar = { legislative: '应当由议会审查，但先后顺序还未决定' };
    t.clar.excluded = '不允许临时采取措施，只能按预先确定的规则办事';
  }
  if (id === 'tax') t.moreClar = { currency: '不以货币收入来分配生活资料' };
  if (id === 'housing') t.moreClar = { coop: '只采用合作住房，没有私人出租' };
  if (id === 'parental') t.moreClar = { one: '只有一名照护者，应当享有带薪假' };
  if (id === 'borders') t.moreClar = { states: '保留国家和国界，但工作许可还没想好' };
  if (id === 'alliance') t.clar.excluded = '本国不设武装力量';
  if (id === 'benefits' && short(h, 'welfare') === 'e0' && k === 'base') {
    t.initial.q = '仅在紧急情况下救济时，应向有劳动能力的困难居民提供食品吗？';
    t.main.q = '有劳动能力的人领取紧急食品救济，必须参加社区服务吗？';
    t.main.extra = t.main.extra.filter((x) => !x.includes('长期'));
    t.a = null;
    t.clar.known = '提供这项紧急救济，无须参加社区服务';
    t.clar.what = '已同时说明领取资格和社区服务条件。';
    t.clar.limited = '只在紧急情况持续期间提供救济';
    context = '只讨论紧急救济';
  }
  if (id === 'benefits' && short(h, 'welfare') === 'e1' && k === 'base') {
    return cut(id, '政府只救助无劳动能力者，不问有劳动能力者领取政府救济的条件。');
  }
  if (id === 'benefits' && short(h, 'welfare') === 'b' && k === 'base') {
    t.initial.q = '即使不要求政府保障全部基本生活，是否仍向有劳动能力的困难居民提供食品救济？';
  }
  if (id === 'land' && short(h, 'property') === 'e0') context = '本题只谈允许私人所有的土地';
  if (id === 'land' && short(h, 'property') === 'e1') {
    context = '仅讨论个人使用权，不假定有土地所有者';
  }
  if (id === 'income' && short(h, 'tax') === 'limited') context = '个人所得税只对高收入者征收';
  if (id === 'inheritance' && taxChoice(h) === 'none') context = '只问财产继承，收入不用货币计量';
  if (id === 'federal' && k === 'parl') return qualify(t, t.ctx.name, '');
  let name = k === 'base' ? '一般情形' : t.ctx.name;
  if (id === 'referendum' || id === 'land' || id === 'income' || id === 'inheritance') name = t.ctx.name;
  return qualify(t, name, context || (name === '一般情形' ? '' : name));
}
function conditionalForm(t, h, sys) {
  const id = t.id;
  const generalRule = sys === 'central';
  const noAdmin = inList(sys, 'shared', 'noAdmin');
  if (inList(id, 'wage', 'automation')) {
    const v = short(h, 'labour');
    if (!inList(v, 'a', 'limited')) return cut(id, '没有确认这种雇佣关系，不能将共同经营或独立接活视作受雇。');
    if (v === 'limited') qualify(t, '部分行业', '仅在保留雇佣关系的行业');
  }
  if (id === 'trade') {
    if (taxChoice(h) === 'all') return cut(id, '已明确排除强制征税。');
    if (noAdmin) return cut(id, '未设置实施进口关税的行政机关。');
    if (!generalRule) {
      swapStrings(t, '政府应当', '本国应当');
      qualify(t, '进口关税', '单独判断加征关税，不要求先接受个税');
    }
  }
  if (id === 'solidarity' && !generalRule) {
    swapStrings(t, '本国政府的储备粮', '本国储备的粮食');
    qualify(t, '共同储备', '只问如何分配储备粮');
  }
  if (generalRule && !noCourts(h)) return t;
  const peer = inList(sys, 'local', 'shared', 'noAdmin', 'unknown', 'noCentral');
  const a = ask84;
  if (id === 'service' && peer) {
    swapStrings(t, '这名主管', '这名办事人');
    swapStrings(t, '部门主管', '一名办事人');
    swapStrings(t, '政府可以', '委托人可以');
    swapStrings(t, '政策', '共同决定');
    swapStrings(t, '政见', '意见');
    t.initial = a(
      '一名办事人反对大家的决定，但照常办理。委托人能只因他反对就撤换他吗？',
      '不能只因他反对就撤换他',
      '可以只因他反对就撤换他',
      '让他退出讨论，保留执行任务',
      '要看他是否参与作决定',
      '要看他在内部提意见，还是公开表示反对',
      '要同时看他的职责和表态场合',
    );
    t.a.q = '这名办事人也参与作决定，随后照常办理。能只因他在讨论时表示反对就撤换他吗？';
    t.a.extra = ['只取消他参与作决定的职责'];
    t.a.cue = '参与作决定';
    t.b.q = '这名办事人只负责执行，仍照常办理。能只因他表示反对就撤换他吗？';
    t.clarify.e1 = { ...t.b, cue: '想谈只负责执行的情形' };
    t.clarify.e2.q = '办事人只在内部讨论时提出反对意见，随后照常办理。委托人能只因他提过反对意见就撤换他吗？';
    t.clarify.e2.extra = ['还要看他是否参与作决定'];
    t.clarify.e3.q = '只负责执行的办事人在内部提了反对意见，随后照常办理。委托人能只因这次表态撤换他吗？';
    return qualify(t, '受委托的办事人', '只讨论已受委托的工作');
  }
  if (id === 'local' && peer) {
    swapStrings(t, '由全国统一规定', '各地共同制定统一规则');
    swapStrings(t, '在全国统一规定', '由各地共同制定');
    swapStrings(t, '全国统一', '各地共同');
    t.initial.extra[0] = '共同约定基本要求，各地决定具体做法';
    return qualify(t, '地区协商', '只问各地如何协调');
  }
  if (id === 'transparency' && peer) {
    t.initial = a(
      '一项共同决定作出后，讨论中的不同意见应当公开吗？',
      '公开不同意见',
      '只公开最后决定',
      '隐去提出者姓名再公开',
      '过一段时间再公开',
    );
    swapStrings(t, '各部门的意见', '不同意见');
    return qualify(t, '共同决定', '没有预设政府部门');
  }
  if (id === 'trial' && (peer || noCourts(h))) {
    swapStrings(t, '法院应该', '处理争议的人应该');
    swapStrings(t, '法院应当', '处理争议的人应当');
    swapStrings(t, '判决', '裁决');
    t.initial.extra = ['有正当理由才允许补交', '这类争议不设统一的提交期限'];
    return qualify(t, '争议处理者', '不指定法院');
  }
  if (qualifiedPeer(id) && peer) {
    const word = id === 'planning' ? '各方共同协调' : id === 'budget' ? '各地共同' : '社区';
    if (id === 'planning') {
      t.initial = a(
        '生产多少产品，通常应当由谁决定？',
        '各方统一协调',
        '各生产单位自行决定',
        '先商定最低产量，其余自行决定',
      );
      swapStrings(t, '企业', '生产单位');
    } else if (id === 'budget') {
      t.initial = a(
        '经济低迷时，各地可以借钱增加共同开支吗？',
        '可以借钱增加共同开支',
        '不应借钱增加共同开支',
        '只为长期建设借款',
        '可以借，但须设上限',
      );
      swapStrings(t, '政府', '各地');
    } else {
      swapStrings(t, '政府官员', '受社区委托的办事人');
      swapStrings(t, '政府', word);
      swapStrings(t, '公共政策造成不公', '社区的一项决定造成不公');
      if (id === 'welfare') t.initial.extra[2] = '只接受自愿互助，不设统一的救助义务';
    }
    return qualify(t, '社区安排', '这里单独判断社区可以怎样做');
  }
  return t;
}
function qualifiedPeer(id) {
  return inList(
    id,
    'speech',
    'autonomy',
    'reparations',
    'planning',
    'competition',
    'prices',
    'budget',
    'welfare',
    'religion',
  );
}

const letters84 = 'ABCDEFGHJKL';
const consoleCodes = {
  U: 'uncertain',
  I: 'missing',
  T: 'condition',
  W: 'either',
  N: 'neither',
  X: 'unsuitable',
  O: 'other',
  S: 'skip',
};
const stop84 = (why) => ({ end: true, why });
const briefEnd = '这项选择已经保留。';
const universalEnd = (v) => clarifyGuide[v] || briefEnd;
const promptStep = (item, cost, tag, signal = '', scope = '') =>
  request(cost ? 'probe' : 'start', item, tag, cost, signal, scope);
function bothNext(t, values, h) {
  const [x, y, z] = values;
  if (!x) return promptStep(t.initial, 0, '初答');
  if (!memberAB(x) && x !== 'u') return stop84(universalEnd(x));
  if (z) return stop84(universalEnd(z));
  if (x === 'u') {
    if (!y) return request('u', { q: '哪种说法更符合你的意思？' }, '说明原意', 1, '想说明原意');
    if (t.temp) return stop84(universalEnd(y));
    let follow;
    if (t.id === 'executive' && y === 'e0') follow = t.after.task;
    if (t.id === 'court' && inList(y, 'e0', 'e2')) follow = t.b;
    if (t.id === 'court' && y === 'e1') follow = t.after.peer;
    if (t.id === 'property' && y === 'e0') {
      return promptStep(t.a, 2, '部分土地可私有', '', '只讨论可以私有的那一部分土地');
    }
    if (t.id === 'property' && y === 'e1') follow = t.after.used;
    if (follow) return promptStep(follow, 2, '按补充的条件继续');
    return stop84(universalEnd(y));
  }
  if (!y) {
    return promptStep(
      t[x],
      1,
      t.id === 'executive' ? '负责人怎样产生' : t.id === 'court' ? '审查权限' : '征用条件',
    );
  }
  if (t.temp || Object.hasOwn(general, y)) return stop84(universalEnd(y));
  let last;
  if (t.id === 'executive') {
    const key = x === 'a' ? who(h) : ({ a: 'group', b: 'districts', e0: 'draw', e1: 'hire' })[y];
    if (!(x === 'b' && y === 'e1')) last = t.after[key];
  }
  if (t.id === 'court') {
    const key = x === 'a'
      ? ({ a: 'disputed', b: 'another', e0: 'specialty', e2: 'another', e3: 'basic' })[y]
      : ({ a: 'outside', b: 'return' })[y];
    last = t.after[key];
    if (y === 'e2' && x === 'a' && last) last = { ...last, q: '不设法院时，谁可以推翻议会通过的违宪法律？' };
  }
  if (t.id === 'property') last = t.after[x + '_' + y];
  if (last) return promptStep(last, 2, last.cue ? '换一个条件' : '确认还有谁能决定', last.cue || '');
  return stop84(briefEnd);
}
function selectedNext(t, values) {
  const [x, y, z] = values;
  if (!x) return promptStep(t.initial, 0, '初答');
  if (x === 'u') {
    if (!y) return request('u', { q: '哪种说法更符合你的意思？' }, '说明原意', 1, '想说明原意');
    if (z) return stop84(universalEnd(z));
    const detail = t.clarify?.[y];
    if (detail) return promptStep(detail, 2, '按补充的条件继续', detail.cue);
    return stop84(universalEnd(y));
  }
  if (!memberAB(x)) return stop84(universalEnd(x));
  if (!y) return promptStep(t[x], 1, '换一个条件', t[x].cue);
  if (z) return stop84(z === 'e1' ? '已记下想重新考虑，需要本人回到原题修改。' : universalEnd(z));
  if (!memberAB(y) || x === y || t.separate || t.id === 'workplace' && x === 'a') return stop84(universalEnd(y));
  return promptStep(relation, 2, '说明两次选择的关系', '愿意说明两次回答的关系');
}
function singleNext(t, values) {
  const [x, y, z] = values;
  if (x && x !== 'u' && !memberAB(x)) return stop84(universalEnd(x));
  if (x === 'u' && y && Object.hasOwn(t.moreClar || {}, y)) {
    if (z) return stop84(universalEnd(z));
    if (y === 'security') return promptStep(t.ifThreat, 2, '只谈本次威胁', t.ifThreat.cue);
    if (y === 'flexible') return stop84('只接受临时合作，不问对固定盟国的承诺。');
    if (y === 'coop') return promptStep(t.edits[1], 2, '合作住房', '想继续讨论谁能优先居住');
    if (y === 'legislative') return promptStep(t.edits[0], 2, '议会审查');
    return stop84('已经说明适用的安排。');
  }
  return next(t, values);
}
function phaseOld(t, history, h, inspect = false) {
  if (t.irrelevant) return stop84(t.irrelevant);
  const values = history.map((a) => a.value);
  const s = t.cat === 'one'
    ? singleNext(t, values)
    : t.cat === 'two'
    ? bothNext(t, values, h)
    : selectedNext(t, values);
  if (s.end) return s;
  if (!inspect && s.signal && !history.at(-1)?.more) {
    return { ...stop84('未选择展开，保留已经给出的回答。'), offered: s };
  }
  return s;
}
function letters(t, s) {
  const choices = {};
  if (s.id === 'start') {
    return {
      A: { value: 'a', text: t.initial.a },
      B: { value: 'b', text: t.initial.b },
      M: { value: 'u', text: '其他主张' },
      U: { value: 'uncertain', text: '我拿不准' },
      S: { value: 'skip', text: '略过' },
    };
  }
  let base = {};
  if (s.id === 'u') {
    if (t.cat === 'one') {
      base = { known: t.clar.known, limited: t.clar.limited, excluded: t.clar.excluded, ...t.moreClar };
    } else base = Object.fromEntries((t.cat === 'two' ? t.other : t.initial.extra).map((v, i) => ['e' + i, v]));
  } else base = opts(s.item);
  Object.entries(base).forEach(([value, text], i) => choices[letters84[i]] = { value, text });
  for (const [symbol, value] of Object.entries(consoleCodes)) {
    choices[symbol] = { value, text: general[value] };
  }
  return choices;
}
const copyList = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.text]));
function cardOld(t, s, records, _h) {
  const v = byID[t.id];
  const prev = records.map((a) => a.text);
  const caption = s.cost ? (s.id === 'u' ? '原题　' + t.initial.q : '原答　' + prev.join(' → ')) : '';
  const scope = [t.scope, s.scope].filter(Boolean).filter((x, i, a) => i === a.indexOf(x)).join('。');
  return {
    id: v.id,
    ix: v.ix,
    field: v.field,
    version: t.version || '',
    tag: s.tag,
    stage: s.cost,
    sub: s.id,
    subject: t.title,
    scope,
    caption,
    q: s.item.q,
    choices: letters(t, s),
    kind: s.cost === 0 ? '初答' : s.id === 'u' ? '澄清' : s.signal ? '自选追问' : '补充判断',
    canExpand: s.cost < 2,
    cohort: v.cat,
    source: records.map((r) => r.value),
  };
}

function survey(h) {
  const rows = [], closed = new Set();
  for (const v of up) {
    if (activeDeps4(v, h).some((d) => !closed.has(d))) {
      rows.push({ id: v.id, state: 'wait' });
      continue;
    }
    const t = resolve(v, h), records = h[v.id] || [];
    const s = phase(t, records, h);
    if (s.end) {
      closed.add(v.id);
      rows.push({
        id: v.id,
        state: t.irrelevant ? 'skip' : 'done',
        why: s.why,
        optional: s.offered?.signal || '',
      });
      continue;
    }
    const card = card84(t, s, records, h);
    rows.push({ id: v.id, state: 'ready', card });
  }
  const open = rows.filter((v) => v.card).map((v) => v.card);
  const same = open.filter((z) => z.field === open[0]?.field);
  const due = same.filter((z) => z.stage).sort((a, b) => a.ix - b.ix);
  const remaining = same.filter((z) => !z.stage);

  const priority = { alliance: 78.5, trade: 79.3, peace: 79.6 };
  const order = (c) => priority[c.id] || c.ix;
  remaining.sort((a, b) => order(a) - order(b));
  const batch = due.length ? due.concat(remaining.slice(0, Math.max(0, 4 - due.length))) : remaining.slice(0, 5);
  if (!batch.length && closed.size !== up.length) throw Error('尚有未决定的议题但没有可回答的题目');
  return { rows, batch, done: closed.size === up.length };
}
function addOld(h, c, symbol, more) {
  const answer = c.choices[symbol];
  if (!answer) throw Error('题号 ' + c.ix + ' 没有选项 ' + symbol);
  if (c.stage !== (h[c.id] || []).length) throw Error('重复或跳过了前题 ' + c.id);
  const text = answer.text;
  return {
    ...h,
    [c.id]: [...(h[c.id] || []), {
      value: answer.value,
      text,
      more: !!(more && c.canExpand && !Object.hasOwn(general, answer.value)),
      symbol,
    }],
  };
}
function round84(h, batch, selections) {
  if (selections.length !== batch.length) {
    throw Error('这批需要 ' + batch.length + ' 个答案，收到 ' + selections.length + ' 个。');
  }
  let out = h;
  for (let i = 0; i < batch.length; i++) {
    const [s, more] = selections[i];
    out = addChoice(out, batch[i], s, more);
  }
  return out;
}
function signature(cards) {
  return JSON.stringify(
    cards.map(
      (c) => [
        c.id,
        c.stage,
        c.version,
        c.scope,
        c.caption,
        c.q,
        copyList(c.choices),
        c.combo || null,
        c.comboHint || '',
      ],
    ),
  );
}

function adjust(h, id, level, now, more) {
  let revised = {};
  const closed = new Set(), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const v of up) {
    if (activeDeps4(v, revised).some((parent) => !closed.has(parent))) continue;
    const t = resolve(v, revised);
    if (t.irrelevant) {
      closed.add(v.id);
      continue;
    }
    const prior = h[v.id] || [];
    for (const [i, p] of prior.entries()) {
      const history = revised[v.id] || [], s = phase(t, history, revised);
      if (s.end) break;
      const c = card84(t, s, history, revised);
      if (v.id === id && i === level) {
        revised = addChoice(revised, c, now, more);
        break;
      }
      const old = details3(h, v.id, i).card;
      if (!old || signature([old]) !== signature([c])) break;
      if (!possibleKeys3(c).includes(p.symbol) || answerTo3(revised, c, p.symbol, p.more)[1] !== p.more) break;
      const carried = addChoice(revised, c, p.symbol, p.more);
      if (!same(carried[v.id].at(-1), p)) break;
      revised = carried;
    }
    if (phase(t, revised[v.id] || [], revised).end) closed.add(v.id);
  }
  return revised;
}

const topics3 = {
  '授权的办法': '选民直接决定还是由代表决定',
  '政府能否被撤换': '居民能否发起罢免投票',
  '跨区通勤': '跨市通勤时的乘车规则',
  '愿意说明两次回答的关系': '两次回答的关系',
  '当地情况差异': '各地用水习惯相差很大时',
  '本人想继续说明非投票席位的来源': '非民选代表怎样产生',
  '提到代表权力的大小': '代表能定规则时还抽签吗',
  '提到参选人数': '参选人数不够怎么办',
  '想说明抽签和选举各占多少席位': '抽签和选举各占多少席位',
  '提到由谁负责外部审查': '谁作最终裁决',
  '提到是否有权要求重议': '有人要求重议时怎么办',
  '参与制定政策': '主管也参与制定政策时',
  '只负责执行': '主管只负责执行时',
  '想谈只负责执行的情形': '只负责执行时能否撤换',
  '想谈内部建言': '只在内部提出反对时',
  '想谈只负责执行的人在内部提意见': '只负责执行且只在内部反对时',
  '参与作决定': '办事人也参与决定时',
  '提到本地规则影响邻近地区': '规则影响邻近地区时',
  '只有本人想说明两次回答的关系时才问。': '两次回答的关系',
  '本人还想讨论中央统一执行办法前要听取谁的意见': '是否须先听取当地意见',
  '提到代表意见一致': '代表一致赞成时还要投票吗',
  '提到居民联署': '居民联署能否要求表决',
  '提到其他决策者': '谁作最后决定',
  '本人想讨论居民投票以外的决定办法': '谁作最后决定',
  '提到任期内如何撤换': '市民能否提前撤换市长',
  '提到谁能撤换市长': '代表机构能否撤换市长',
  '提到地方反对任命': '当地反对上级任命时',
  '提到公开招聘由谁决定': '招聘市长时谁作最后决定',
  '提到管理小组的代表性': '每个区是否都要有席位',
  '提到各区人口差异': '各区人口相差三倍时',
  '提到抽签人选的资格': '抽签前是否要求有经验',
  '罢免办法': '随时能罢免还要限任吗',
  '每届任期长短': '每届只有两年时',
  '考核': '每年通过独立考核时',
  '当地居民意见': '居民要求更换人选时',
  '上次经验': '上任负责人的经验难以替代时',
  '连续负责次数': '连续负责五次后',
  '代表机构更替': '市级代表全部换届后',
  '反复续任': '同一人连续任职十二年后',
  '交接成本': '新人需要很长时间熟悉工作时',
  '长期没有新成员': '十年没有新成员时',
  '绩效': '考核优秀还要重新选聘吗',
  '任职时间': '任职十二年后能否凭考核留任',
  '人才有限': '只有上次的人愿意负责时',
  '长期代表同一区': '同一人已代表本区五次时',
  '任职表现': '任职表现一直很好时',
  '连续任职的年限': '连续任职十二年后',
  '提到投票率低': '上次只有三成人参加时',
  '提到未能投票的责任': '系统故障导致选票未送达时',
  '提到行动不便': '选民行动不便时',
  '提到公共经费如何分配': '公共竞选经费如何分配',
  '提到捐款来源': '不能接受捐款时谁付费',
  '提到救援延误': '等待批准会延误救援时',
  '提到人身自由': '措施限制居民外出时',
  '提到措施是否会长期延续': '是否须预先规定终止日期',
  '能否识别举报人': '公开会暴露举报人时',
  '开支数额': '涉及大额公共开支时',
  '发言人负有公职': '发言人承担公共职责时',
  '听众范围': '现场只有几个人听到时',
  '提到个人隐私': '报道将公开个人病史时',
  '提到评议机构的权限': '能否另请他人复核',
  '提到审批迟迟没有答复': '迟迟没有审批结果时',
  '提到占用道路': '集会占用道路时',
  '提到临时集会': '临时集会来不及通知时',
  '提到参加人数': '只有十人参加时',
  '妨碍他人': '抗议妨碍他人时',
  '能否申诉': '申诉渠道已经关闭时',
  '不可逆损害': '损害无法挽回时',
  '只损失金钱': '只有金钱损失时',
  '提到能否找到替班的人': '没有人能接手原任务时',
  '提到由本人负责安排替班': '有人自愿换班时',
  '提到数据留存': '立即删除无关记录后',
  '提到什么才算线索': '知道车次能否比对全车乘客',
  '提到误认的后果': '系统经常认错人时',
  '无法识别个人': '使用时已无法认出个人，收集时如何征求同意',
  '仍能认出当事人': '隐去姓名仍能认出本人时',
  '想谈仍可能认出本人的情况': '仍能认出本人时',
  '想谈本人能否退出': '匿名前如何告知和退出',
  '当事人的决定权': '参与者有最终决定权时',
  '公开姓名引起骚扰': '公开姓名引起持续骚扰时',
  '逾期的原因': '为什么错过提交期限',
  '另一方核实证据的机会': '对方无法核实证据时',
  '其他人也受到影响': '违规还影响其他人时',
  '初次违规': '第一次违规时',
  '提到罪行严重程度是否影响获准的机会': '原来的罪行更严重时',
  '提到改过表现是否足以改变结果': '改过表现不同时',
  '损失是否已经消失': '损失已经消失时',
  '损失是否持续到子女一代': '子女仍在承受损失时',
  '考生个人就读的学校': '考生就读的学校条件很好时',
  '考生实际获得的机会': '考生实际获得的机会',
  '效率相同后怎样决定': '效率相同时怎样选',
  '想比较两个行业': '零售企业与供水企业的区别',
  '建厂资金来源': '建厂完全靠自己出资时',
  '必需品短缺': '生活必需品短缺时',
  '能否同时竞争': '同一线路允许多家经营时',
  '线路长期亏损': '线路长期亏损时',
  '其他企业进入市场的难度': '其他企业能随时进入时',
  '是否滥用垄断地位': '垄断企业收取高价时',
  '涨价只持续一周': '预计一周后价格回落时',
  '涨价会持续一年': '预计涨价持续一年时',
  '提到能否改用其他地块': '没有其他合适地块时',
  '提到所有者依靠这块土地生活': '这块地是全家唯一收入来源时',
  '提到集体决定是否有效': '其他成员全都同意时',
  '提到需要多长的准备时间': '作物一个月后就能收获时',
  '提到业主已出资': '业主已分担工程费时',
  '提到是否有其他人承担成本': '工程费全由公众承担时',
  '提到使用者已出资': '使用者已分担工程费时',
  '职工怎样表决': '职工直接投票还是选代表',
  '工厂要关闭': '企业要关闭工厂时',
  '提到个人能否另谈': '有集体协议还能单独谈薪吗',
  '提到对其他职工的影响': '个人谈薪会降低同事工资时',
  '本人愿意说明其他工作方式': '不用雇佣制怎样工作',
  '有无工会协商': '有工会代为谈薪时',
  '学徒期的待遇': '学徒期怎样定工资',
  '已允许公交职工停工，并提到替代交通': '当地没有其他公共交通时',
  '已允许邮政人员停工，并提到影响程度': '普通信件只晚几天送到时',
  '带薪培训能否替代新岗位': '带薪培训能否代替新岗位',
  '当地的再就业机会': '当地很难再就业时',
  '明确房租收入需要计税，并提到收入来源': '房租收入如何定税率',
  '提到最高收入部分': '只提高超出部分的税率吗',
  '确认分红在征税范围内，并提到收入来源': '收入主要来自股票分红时',
  '提到差距大小': '收入相差百倍时是否加税',
  '提到差距大小会改变政策目标': '收入相差百倍时是否要缩小差距',
  '提到唯一住房': '遗产是全家唯一住房时',
  '提到遗产金额，且增加后的金额也允许继承': '遗产增加到十倍时',
  '还债对公共服务的影响': '还债会削减公共服务时',
  '举债用途': '能否借钱增加失业救济',
  '提到损失由谁承担': '亏损只由出资人和放贷人承担时',
  '提到风险会波及银行，且存在银行': '倒闭会波及多家银行时',
  '有劳动能力但找不到工作': '有劳动能力却找不到工作时',
  '只需要帮助一周': '只需要一周帮助时',
  '提到领取时间长短': '已经连续领取一年时',
  '提到照护责任': '领取人还要照护家人时',
  '提到补贴金额': '每个孩子的补贴是否一样多',
  '提到扩大范围的代价': '扩大范围不影响原有补贴时',
  '本人想讨论现金以外的帮助': '是否提供公共托育服务',
  '家庭负担能力强': '家庭能轻松负担费用时',
  '家庭无力负担': '家庭付不起基本照护费时',
  '提到今后缴费人数可能减少': '未来缴费人数大幅减少时',
  '提到眼下养老金不足': '现在养老金不够发时',
  '本人想说明其他筹资来源': '不靠在职人员缴费如何养老',
  '本人接受私人医保，并提到已有保障': '已有同等私人医保时',
  '提到个人要交多少钱': '本人无须缴保费时',
  '提到房东需要自己住': '房东要收回自住时',
  '提到居住时间': '租客已连续住了十年时',
  '本人想谈公租房分配时。': '公租房原租客能否优先续租',
  '想继续讨论谁能优先居住': '合作住房原住户能否优先',
  '已有通道能否替代': '附近已有同样方便的通道时',
  '额外成本': '增设设施只需很少费用时',
  '登记的继承效力': '登记后享有配偶继承权时',
  '共同抚养孩子': '伴侣共同抚养孩子时',
  '提到一方用不完假期': '一方用不完假期时',
  '提到一方可能完全不休假': '能否把假期都给一方',
  '面向新居民': '活动专为新居民举办时',
  '一种语言即将消失': '一种本地语言即将消失时',
  '追悼仪式': '举行公共追悼会时',
  '信仰多样性': '当地居民信仰不同时',
  '基础课程已经齐备': '各校已开齐基础课程时',
  '基础课程尚未开齐': '还有学校没开齐基础课程时',
  '学生的年龄': '学生已经十六岁时',
  '在家学习': '能否选择在家上课',
  '第二个本科学位': '攻读第二个本科学位时',
  '家庭是否负担得起': '家庭付不起学费时',
  '急救需要': '修路能加快急救时',
  '最后一处栖息地': '仅剩最后一处栖息地时',
  '新增用水量很小': '扩产只增加少量用水时',
  '当地常年缺水': '当地常年缺水时',
  '当代人的基本生活': '当代人的基本生活受到影响时',
  '资源一旦用掉便无法补回': '资源耗尽后无法补回时',
  '长期找不到工作': '失业后几年都很难再就业时',
  '容易找到同等收入的工作': '很快能找到同等收入的工作时',
  '企业的承担能力': '企业负担不起改造费时',
  '现有标准的责任': '只为达到现有排放标准时',
  '其他住户电费上涨': '其他住户电费会上涨时',
  '其他住户不增加费用': '其他住户不增加费用时',
  '公交班次稀少': '公交班次很少时',
  '高峰时段拥堵': '高峰时段发生拥堵时',
  '后果能否完全消除': '试用影响可以完全消除时',
  '无法挽回的后果': '试用影响无法消除时',
  '提到系统已经解释了理由': '系统已解释拒绝理由时',
  '确有住房救助申请由系统决定，且本人提到拒绝的后果': '被拒的是住房救助申请时',
  '想说明系统能否按明确条件初筛': '年龄不达标时系统能做什么',
  '提到研发费用的来源': '研发完全由发明人出资时',
  '本人提到急需药品，且这类药品享有独占权': '发明用于生产急需的药品时',
  '提到发明人应否得到报酬': '没有独占权还要付费吗',
  '用户事前知情': '用户事先知道规则时',
  '平台自身利益': '帖子批评平台本身时',
  '想谈适用规则时的复核程序': '删除刷屏内容前是否需要复核',
  '提到本国就业情况': '本国失业率很高时',
  '提到已经获得工作机会': '申请人都已获录用时',
  '提到安置能力': '安置场所已用尽时',
  '提到是否另有住处': '可以住在亲友家时',
  '提到境外等待的危险': '在境外等待会有生命危险时',
  '父母短暂停留': '父母只在本国短暂停留时',
  '孩子可能没有国籍': '孩子会没有任何国籍时',
  '父母不符合居留条件，孩子可能没有国籍': '父母不符合居留要求，孩子会没有国籍时',
  '提到名额不足': '福利名额只剩一个时',
  '这项福利来自共同参加的保险，且本人提到缴费': '参加同一保险且缴费相同时',
  '提到紧急情况下是否可以例外': '紧急救助能否例外',
  '共同机构表决办法': '共同机构按多数票决定时',
  '上游用水影响下游': '上游取水影响下游时',
  '提到政府更替': '新政府是否履行上届的承诺',
  '提到事先承诺': '事先承诺接受仲裁结果后',
  '是否进入该国境内': '要进入该国境内调查时',
  '政府本身受到指控': '被指控的是该国政府时',
  '国内需要更紧迫': '国内诊所更急需设备时',
  '国外需要更紧迫': '国外诊所更急需设备时',
  '本国的最低口粮': '本国口粮也只够一周时',
  '储备由各国共同出资': '储备粮由多国共同购买时',
  '保护期限短': '只在转型的一年内加税时',
  '生活必需品涨价': '基本生活用品会涨价时',
  '平民受到攻击': '平民居住区受到攻击时',
  '自卫行动的范围': '能否打击对方的发射基地',
  '提到对方也应承诺援助': '盟国没有作出对等承诺时',
  '提到不愿承诺派兵': '只提供装备而不用派兵时',
  '提到临时军事合作': '不结盟能否临时提供援助',
  '想谈安全威胁怎样影响结盟决定': '邻国持续威胁进攻时',
  '提到志愿者不足': '志愿者长期不足时',
  '提到人员是否充足': '志愿者已经足够时',
  '本人想谈训练的强制性时。': '只安排训练还须强制参加吗',
};

const sets3 = {
  service: ['决定能否撤换时，哪些情况需要一起考虑？', 'BC', {
    B: '他的职责是参与决定，还是只负责执行',
    C: '他是在内部提意见，还是公开表示反对',
  }, 'factors'],
  federal: ['中央不经当地同意收回权限，需要满足哪些条件？', 'AB', {
    A: '经过比通常立法更严格的程序',
    B: '限于事先划定的部分事务',
  }],
  referendum: ['重大项目交给居民投票，需要满足哪些条件？', 'AB', {
    A: '居民联署达到规定人数',
    B: '项目属于事先规定的类别',
  }],
  participation: [
    '要求参加投票时，你接受哪些安排？',
    'AB',
    { A: '可以远程投票', B: '有正当理由的人可以不参加' },
    'terms',
  ],
  emergency: ['紧急措施交给外部审查时，你主张哪些安排？', 'AB', {
    A: '可以先执行，事后必须审查',
    B: '只要求审查限制人身自由的措施',
  }, 'terms'],
  transparency: ['公开讨论意见时，应当怎样处理？', 'AB', {}, 'terms'],
  conscience: ['要求居民承担公共服务时，哪些限制应当保留？', 'AB', {
    A: '与信念冲突时，可以改做同样时长的其他服务',
    B: '仅限紧急情况',
  }],
  privacy: ['车站使用人脸识别，必须遵守哪些限制？', 'ABCDE', {
    A: '只比对有具体线索指向的人',
    B: '事先取得独立机构批准',
    C: '只用于追查严重暴力案件',
    D: '限定使用的地点和时段',
    E: '比对后立即删除无关乘客的记录',
    F: '车站没有可用的人脸识别系统',
  }],
  information: ['公益研究可以免去逐一征得同意，须满足哪些条件？', 'ABC', {
    A: '在还能联系本人时，已告知用途并允许退出',
    B: '使用前已无法从记录中认出本人',
    C: '研究方案已通过伦理审查',
    D: '只须事先告知，不必允许退出',
    E: '即使本人同意，也不能这样使用记录',
    F: '要看隐去姓名后能否认出本人',
  }],
  competition: ['强制拆分垄断企业需要满足哪些条件？', 'AB', {
    A: '企业确实滥用了垄断地位',
    B: '已经尝试过其他办法，仍然无效',
  }],
  prices: ['对生活必需品限价时，哪些限制应当保留？', 'AB', {
    A: '只在短缺期间临时限价',
    B: '只对指定的基本用品限价',
  }],
  workplace: ['哪些情况下，职工才应有权参与表决？', 'AB', {
    A: '决定直接涉及职工利益',
    B: '企业人数达到规定规模',
    C: '须听取职工意见，是否表决由企业自定',
    D: '全体劳动者共同管理企业',
  }],
  wage: [
    '规定最低工资时，你主张哪些安排？',
    'AB',
    { A: '只对部分行业设工资下限', B: '由工会和雇主协商确定下限' },
    'terms',
  ],
  strike: ['允许集体停工时，应当有哪些限制？', 'AB', { A: '停工期间仍须维持最低服务', B: '部分关键岗位不得停工' }],
  automation: ['企业无须保证新岗位时，还应尽哪些责任？', 'ABC', {
    A: '提前告知受影响的员工',
    B: '向失去岗位的员工支付补偿',
    C: '为员工提供转岗培训',
    D: '可由企业选择另行安置或支付补偿',
    E: '不以雇佣关系安排这些工作',
    F: '无须另作安排',
  }, 'terms'],
  tax: [
    '征收个人所得税时，你主张哪些规定？',
    'AB',
    { A: '所有应税收入用同一税率', B: '只对高收入者征税' },
    'terms',
  ],
  inheritance: ['允许继承大额财产时，你主张哪些规定？', 'AB', {
    A: '不征遗产税',
    B: '继承有上限，上限内仍可继承大额财产',
  }, 'terms'],
  budget: ['允许借钱增加开支时，需要满足哪些条件？', 'AB', {
    A: '限于长期建设项目',
    B: '借款后债务总额不能超过规定上限',
  }],
  finance: ['投资机构借钱投资时，须遵守哪些限制？', 'AB', { A: '借款不得超过规定上限', B: '不得动用储户资金' }],
  welfare: ['基本生活保障应当受哪些限制？', 'AB', { A: '仅限紧急救助', B: '只保障没有劳动能力的人' }],
  pension: ['筹集和使用养老金时，你主张哪些安排？', 'AB', {
    A: '个人缴费一部分用于当期养老金，一部分留给本人',
    B: '由个人缴费和公共资金共同筹集',
  }, 'terms'],
  health: ['设立公共基本医保时，你主张哪些安排？', 'AB', {
    A: '符合资格的成年人自愿参保',
    B: '只向部分成年人开放',
  }, 'terms'],
  housing: ['允许出租私人住宅时，你主张哪些条件？', 'AB', {
    A: '房东愿意继续出租时，守约的原租客才有优先权',
    B: '只允许出租闲置的私人住宅',
  }, 'terms'],
  parental: ['安排带薪育儿假时，你主张哪些规定？', 'AB', {
    A: '父母各保留一部分假期，其余自行分配',
    B: '休假时只保留部分收入',
  }, 'terms'],
  tuition: ['分担公立大学学费时，你主张哪些安排？', 'AB', {
    A: '由公共财政和学生分担',
    B: '学生承担的金额按家庭经济情况确定',
  }, 'terms'],
  climate: ['减排会影响现有岗位时，你主张采取哪些措施？', 'ABC', {
    A: '在明确的期限内分阶段减排',
    B: '安排受影响的职工转岗',
    C: '转岗期间保障职工的基本收入',
    D: '减排与保住现有岗位同样重要',
  }, 'terms'],
  precaution: ['允许小范围试用前，必须满足哪些条件？', 'ABCD', {
    A: '有办法控制已经发现的风险',
    B: '一旦出问题，试用造成的影响能够消除',
    C: '只在封闭环境中试用，不影响外界',
    D: '让参与者充分了解风险，由本人自愿决定是否参加',
  }],
  algorithm: ['允许系统直接拒绝申请，必须有哪些限制？', 'AB', {
    A: '申请人有权要求人工复核',
    B: '仅限年龄等可以直接核实的明确条件',
  }],
  platform: ['平台删除合法帖子时，必须遵守哪些限制？', 'BC', {
    B: '删帖前须有独立人员复核',
    C: '只按适用于各种立场的同一规则处理刷屏，不因观点删帖',
  }],
  citizenship: ['哪些情况可以单独作为孩子出生时自动入籍的理由？', 'AB', {
    A: '父母符合本国的居留要求',
    B: '如果不能自动入籍，孩子将没有任何国籍',
    F: '父母符合居留要求，且孩子无法取得其他国籍，两项缺一不可',
  }, 'any'],
  migration: ['外籍永久居民申请福利时，你主张哪些规定？', 'AB', {
    A: '在有资格申请的人中，不按国籍排先后',
    B: '只有部分福利向外籍永久居民开放',
  }, 'terms'],
  integration: ['共同制定用水规则时，你主张哪些安排？', 'AB', {
    A: '共同规则须经各国一致同意',
    B: '共同机构只定基本规则，各国自行制定细则',
  }, 'terms'],
  world: ['接受国际仲裁时，你主张哪些规定？', 'AB', {
    A: '一旦同意仲裁，只有程序严重违规或仲裁机构越权时才可拒绝执行',
    B: '每次发生争端时单独决定是否接受仲裁',
  }, 'terms'],
  intervention: ['国际组织调查时，你主张哪些规定？', 'AB', {
    A: '进入该国境内调查才需要征得同意',
    B: '获得国际法院授权后可以免去该国同意',
  }, 'terms'],
  trade: ['为保护国内企业加征关税时，须遵守哪些限制？', 'AB', {
    A: '只在国内企业转型期间临时加税',
    B: '只对少数关键行业的产品加税',
  }],
  peace: ['谈判期间动用武力自卫，须遵守哪些限制？', 'AB', {
    A: '行动只能用于拦截正在发生的攻击',
    B: '平民须面临直接危险',
  }],
};
const meanings3 = {
  all: ['可多选。勾选的条件必须同时满足。', '须同时满足'],
  any: ['每条理由单独成立就够了。勾选两条表示满足其中任一条即可。', '满足任一条即可'],
  factors: ['可多选。决定时一起考虑勾选的因素。', '一起考虑'],
  terms: ['可多选。勾选的安排同时适用。', '同时采用'],
};
const valueMap3 = {
  service: { B: 'e1', C: 'e2', BC: 'e3' },
  privacy: { C: 'serious', D: 'duration', E: 'erase', F: 'excluded' },
  information: { A: 'notice', B: 'anonymous', C: 'ethics', D: 'e1', E: 'e2', F: 'e3' },
  welfare: { AB: 'e1' },
  citizenship: { AB: 'e0', F: 'e5' },
  tax: { AB: 'limited' },
  referendum: { AB: 'limited' },
  federal: { AB: 'limited' },
};
const cue3 = {
  micro: '小企业如何听取职工意见',
  archive: '旧记录匿名后已无法联系本人时',
  contact: '记录匿名前如何告知本人',
  exception: '父母达标但孩子已有其他国籍时',
};

function benefit4(t, h) {
  const labour = short(h, 'labour');
  if (inList(labour, 'a', 'limited')) {
    if (labour === 'limited') qualify(t, '受雇期间', '只讨论仍采用雇佣关系的工作。');
    return t;
  }
  const noPay = labour === 'known' || labour === 'b' && answer(h, 'labour', 1) === 'e1';
  const noContract = labour === 'b' || labour === 'known';
  const guarantee = noPay ? '基本生活保障' : noContract ? '收入保障' : '基本生活保障';
  return qualify(
    {
      ...t,
      cat: 'opt',
      separate: true,
      altTerms: true,
      noPay,
      initial: ask84(
        '照护者为照顾新生儿暂时停工，应当享有' + guarantee + '吗？',
        '应当享有' + guarantee,
        '不另设这项保障',
        '只在生活有困难时提供保障',
        '按照护需要决定保障期限',
        '不设统一安排，由参与互助的人自行商定',
        '只有一名照护者，应当享有保障',
      ),
      a: groupQ(
        'benefitDays',
        '如果有两名照护者，两人享受保障的总天数固定，应该怎样分配？',
        '各用一半，不能转让',
        '由照护者自行分配',
        '双方各保留一部分，其余自行分配',
        '不设固定总天数',
        '只涉及一名照护者',
      ),
      b: groupQ(
        'onlyCarer',
        '新生儿只有一名照护者，停工后没有其他生活来源。应当提供专门保障吗？',
        '应当提供',
        '仍不另设这项保障',
        '纳入一般生活救助',
      ),
      comboHint: '保障条件、照护人数、互助安排',
    },
    noPay ? '照护期间的生活资料' : noContract ? '非雇佣劳动' : '照护保障',
    noPay
      ? '按生活需要分配，不以工资计算。'
      : noContract
      ? '照顾孩子期间暂时不能工作，不要求有雇主。'
      : '不限定照护者的工作方式。',
  );
}
function communityLanguage4(t, h) {
  const id = t.id, sys = system(h);
  if (t.version === '共同决定') t.a.a = '仍公开不同意见';
  if (t.version === '社区安排' && id === 'speech') {
    t.a.extra = ['只限制受委托代表社区发言的场合'];
    t.a.cue = 'communitySpeaker';
  }
  if (!inList(sys, 'shared', 'noAdmin')) return t;
  if (id === 'executive' && sys === 'noAdmin') {
    Object.assign(t, t.sync);
    t.temp = true;
    t.a.a = '由参加者直接投票选出';
    t.b.b = '由所有参与者投票选出';
    qualify(t, '临时协作', '这里只讨论一件具体事务由谁办理。');
  }
  if (id === 'assembly') {
    t.initial.q = '居民在公共场所举行和平集会，需要事先得到其他使用者的同意吗？';
    t.initial.a = '无须事先取得同意';
    t.initial.b = '必须事先取得同意';
    t.main.q = '无须征得同意时，组织者还需要提前告知受影响的人吗？';
    t.a.extra = ['占用道路须与受影响的人另行协商'];
    t.b.extra = ['可以先开始，同时告知受影响的人'];
    t.side.q = '只有十个人参加的小型集会也要事先取得同意吗？';
    t.side.a = '无须同意，也无须通知';
    t.side.b = '仍须事先取得同意';
    t.clar.known = '只需通知受影响的人，无须征得同意';
    t.clar.limited = '只在大规模集会前需要取得同意';
    t.clar.what = '已说明是否需要提前通知和取得同意。';
    return qualify(t, '集会与场地使用', '只讨论场地的共同使用。');
  }
  if (id === 'privacy') {
    swapStrings(t, '被通缉的人', '涉嫌严重暴力行为的人');
    return qualify(t, '公共场所识别', '只讨论寻找特定人员的情形。');
  }
  if (id === 'records') {
    swapStrings(t, '离任后', '受托事项办完后');
    swapStrings(t, '卸任后', '受托事项办完后');
    t.initial.q = '一项公共事务办完后，参与决定的人有权要求从公开记录中隐去姓名吗？';
    return qualify(t, '共同决定的记录', '');
  }
  if (id === 'justice') t.comboHint = '提前结束监禁，或不采用监禁';
  if (id === 'access') {
    t.initial.q = '共同约定应当要求所有新建公共场所配备无障碍设施吗？';
    return qualify(t, '共同建设', '');
  }
  if (id === 'health') {
    t.initial = ask84('居民应当共同建立基本医疗互助制度吗？', '共同建立医疗互助制度', '不建立这样的互助制度');
    t.main = ask84(
      '加入基本医疗互助制度应当完全自愿吗？',
      '所有人都可以自愿加入',
      '所有居民都应当参加',
      '只要求部分居民参加',
      '已有同等保障的人可以不参加',
    );
    t.a = null;
    t.b = null;
    t.clar.known = '所有人都可以自愿加入，不限年龄和户籍';
    t.clar.limited = '只有部分居民可以参加';
    t.clar.excluded = '共同提供医疗服务，不设保险或互助基金';
    t.side = null;
    t.altTerms = true;
    t.stop = '已记录不共同建立医疗互助制度。';
    t.comboHint = '自愿参加、谁可以加入、直接提供医疗';
    return qualify(t, '社区医疗互助', '');
  }
  if (id === 'tuition') {
    swapStrings(t, '公立大学', '由社区共同举办的大学');
    swapStrings(t, '公共财政', '各社区共同筹资');
    swapStrings(t, '政府', '社区');
    t.initial.extra[0] = '由社区和学生分担';
    return qualify(t, '共同办学', '只问共同举办的大学。');
  }
  if (id === 'carbon') {
    swapStrings(t, '政府先垫付', '共同基金先垫付');
    swapStrings(t, '公共财政', '共同基金');
    return qualify(t, '共同减排', '');
  }
  return t;
}
function extendForm4(t, h) {
  const id = t.id, sys = system(h);
  if (id === 'court' && !t.temp) {
    t.comboHint = '公民直接立法、地方自行约定';
    t.noAdmin = sys === 'noAdmin';
    t.after.disputed.publicVote = 'D';
    t.after.another.publicVote = 'B';
    t.after.specialty.publicVote = 'C';
    t.after.basic.publicVote = 'C';
  }
  if (id === 'election') {
    t.clar.excluded = '不设市级常设代表机构，社区可以另行安排';
    t.comboHint = '只提供建议、临时选派代表';
  }
  if (id === 'participation') t.comboHint = '远程参加、豁免、没有这项投票';
  if (id === 'sortition' && t.a) t.a.voteKeys = { B: 'bindingElection', C: 'bindingElection' };
  if (id === 'referendum' && t.a) t.a.voteKeys = { A: 'petitionVote' };
  if (id === 'referendum' && inList(sys, 'central', 'local')) {
    const q = t.nonrep ? t.main : t.b;
    if (q) {
      q.extra.push('由负责审批的市政主管机关决定');
      q.decider = letters84[q.extra.length + 1];
    }
    t.hasAuthority = !!q;
  }
  if (id === 'executive' && !t.temp) {
    t.after.hire.voteKeys = { A: 'hiringVote' };
    t.after.appointed = groupQ(
      '提到地方反对任命',
      '当地居民反对上级提出的市长人选，应当怎样处理？',
      '上级必须另提人选',
      '上级可按原程序任命',
      '上级必须说明理由，可以维持原任命',
      '先听证并复核异议，再由上级作最终决定',
    );
  }
  if (id === 'term' && who(h) === 'appointed') {
    t.b.extra = ['先听证并核查履职情况，再根据考核结果决定'];
  }
  if (id === 'punishment') t.a.extra.push('用修复公共损害的实际行动代替罚款');
  if (id === 'ownership') {
    t.clarify.e3.extra.push('零售由合作社成员共有，供水由居民和职工共有共管', '两类企业都由职工或社员共同所有');
    t.comboHint = '职工共有、合作社、不同行业分别决定';
  }
  if (id === 'tax') t.comboHint = '只对高收入征税、税率、拒绝一切强制征税';
  if (id === 'inheritance') {
    t.comboHint = t.pause ? '继承范围、金额上限、没有私人遗产' : '征不征税、累进税率、继承上限';
    if (!t.pause && taxChoice(h) === 'reject') t.scope = '个人所得税和遗产税分开判断。';
    if (taxChoice(h) === 'all') t.scope = '已选择不接受任何强制征税，只讨论继承范围。';
  }
  if (id === 'universal') t.comboHint = '托育、现金补贴或两者并行';
  if (id === 'parental') return benefit4(t, h);
  if (id === 'ecosystem') {
    t.initial.extra.push('先比较改线、隧道或生态通道等方案，再决定如何取舍');
    t.comboHint = '调整路线、缩小规模、兼顾两者';
  }
  if (id === 'strike') t.comboHint = '关键岗位例外、停工期间保留最低服务';
  if (id === 'automation') t.comboHint = '不保证新岗位时的告知、补偿和培训';
  if (id === 'trade') t.comboHint = '限定行业、临时征收或不设关税';
  if (id === 'platform') t.comboHint = '限制推荐、处理刷屏、删帖后的复核';
  if (id === 'borders') t.comboHint = '部分行业、禁止来工作、不设国家和国界';
  return communityLanguage4(t, h);
}

function resolve(v, h) {
  const alt = formInKind7(v, h) || alternativeLabour7(v, h);
  if (alt) return alt;
  const t = resolveOld(v, h);
  if (t.irrelevant) return t;
  if (t.regional) return socialForm7(economy7(t, h));
  if (v.id === 'service') t.initial.extra = t.initial.extra.slice(0, 3);
  if (v.id === 'court' && !t.temp) {
    t.after.disputed.q = '法院认为一部法律违宪，议会不同意。按现行宪法，谁有最终决定权？';
  }
  if (v.id === 'climate') {
    t.a.extra = ['设定过渡期限，分阶段减排并帮助职工转岗', '分阶段减排，转岗期间同时保障职工收入'];
  }
  if (v.id === 'benefits' && short(h, 'welfare') === 'e1') {
    return cut(v.id, '只保障无劳动能力者，略过有劳动能力者的食品救济条件。');
  }
  if (v.id === 'power') t.a.extra.push('直接投票或由代表决定都可以，要看其他权力怎样受到约束');
  if (v.id === 'solidarity') {
    t.initial.q = '本国和国外都面临缺粮，国外一些地区会更早断粮。' + t.initial.q.split('。').at(-1);
  }
  if (v.id === 'inheritance' && answer(h, 'tax', 1) === 'landTaxOnly') {
    t.version = '只征土地价值税';
    t.pause = '只征土地价值税。';
    t.scope = '只征土地价值税，本题讨论哪些财产可以继承。';
  }
  if (v.id === 'inheritance' && answer(h, 'tax', 1) === 'onlyGoods') {
    t.version = '只对商品或服务征税';
    t.pause = '只接受对商品或服务征税。';
    t.scope = '只讨论继承范围和金额上限。';
  }
  if (v.id === 'inheritance' && t.pause) {
    t.comboHint = '财产用途、继承上限';
    t.clar.what = '已记录可以继承的财产范围。';
    t.pause = '已记录继承范围及金额限制。';
  }
  if (v.id === 'information') {
    t.a.q = '收集记录时还能联系本人，研究人员拿到的记录将无法识别个人。收集时仍须征得本人同意吗？';
    t.a.extra = ['应告知研究用途，允许本人退出', '只须告知研究用途'];
    t.b.q = '隐去姓名后仍能认出当事人，也能联系本人。研究人员使用记录前需要征得同意吗？';
    t.clarify.e3.q = '隐去姓名后仍能根据住址和职业认出本人，也能联系本人。研究人员应怎样做？';
  }
  if (v.id === 'automation') t.b.extra = ['无须保证岗位，但须提前告知、支付补偿并提供培训', '只须支付补偿'];
  if (v.id === 'transparency') {
    t.initial.extra[0] = t.version === '共同决定' ? '隐去提出意见者的姓名' : '隐去提出意见的部门名称';
  }
  return form7(form6(form5(extendForm4(t, h), h), h), h);
}

const comboNames3 = {
  'service': '职责、表态场合',
  'federal': '程序、事务范围',
  'referendum': '联署人数、项目类型',
  'participation': '远程投票、豁免',
  'emergency': '审查时间、适用范围',
  'transparency': '匿名、延后公开',
  'conscience': '紧急情况、替代服务',
  'privacy': '适用案件、批准、删除记录',
  'information': '能否识别、伦理审查、退出',
  'competition': '滥用行为、其他办法',
  'prices': '限价期限、商品范围',
  'workplace': '职工利益、企业规模',
  'wage': '行业范围、工会协商',
  'strike': '关键岗位、最低服务',
  'automation': '告知、补偿、转岗培训',
  'tax': '收入门槛、税率',
  'inheritance': '遗产税、继承上限',
  'budget': '借款用途、债务上限',
  'finance': '金额上限、储户资金',
  'welfare': '紧急情况、劳动能力',
  'pension': '资金来源、使用办法',
  'health': '参保资格、是否自愿',
  'housing': '闲置住房、续租优先权',
  'parental': '假期分配、收入比例',
  'tuition': '个人负担、家庭条件',
  'climate': '过渡期限、转岗、收入',
  'precaution': '风险、可逆性、环境、知情自愿',
  'algorithm': '年龄等硬性条件、人工复核',
  'platform': '适用规则、独立复核',
  'citizenship': '父母居留、孩子无国籍',
  'migration': '福利种类、优先顺序',
  'integration': '表决办法、细则制定',
  'world': '是否接受、何时执行',
  'intervention': '境内调查、法院授权',
  'trade': '征税期限、行业范围',
  'peace': '平民安全、行动范围',
};

const specific3 = (t, records, h) => {
  const rec = records[1], id = t.id, k = rec.symbol, vals = records.map((a) => a.value);
  if (records.length > 2) return stop84(universalEnd(vals[2]));
  if (Object.hasOwn(general, rec.value)) return stop84(universalEnd(rec.value));
  if (id === 'information') {
    if (k === 'F') return promptStep(t.clarify.e3, 2, '记录仍能识别个人', t.clarify.e3.cue);
    if (k.includes('B') || k.includes('A')) {
      const lead = k.includes('C') ? '这项研究已通过伦理审查。' : '';
      return promptStep(
        ask84(
          lead + '有一批旧记录早已匿名，现在无法联系本人，也不知道当初是否告知过研究用途。能使用这些记录吗？',
          '可以使用',
          '不能使用',
          '公开说明研究用途后才可以使用',
          '由独立机构另行审查后再决定',
        ),
        2,
        '旧记录的使用',
        'archive',
      );
    }
    if (k === 'C') {
      return promptStep(
        ask84(
          '研究方案已通过伦理审查。收集记录时还能联系本人，在匿名处理之前应当怎样做？',
          '说明用途并允许退出',
          '只须告知用途',
          '须先征得同意',
          '可以不另行通知',
        ),
        2,
        '收集记录时',
        'contact',
      );
    }
    return stop84(briefEnd);
  }
  if (id === 'workplace' && k.includes('B')) {
    const subject = k.includes('A') ? '这项决定直接涉及职工利益。' : '';
    return promptStep(
      ask84(
        '一家小企业没有达到表决所需的人数。' + subject + '作出重大决定前，企业还应当怎样听取职工意见？',
        '让每位职工有机会直接表达意见',
        '听取职工推选的代表的意见',
        '由企业自行决定是否征求意见',
        '由职工选择直接表达或推选代表',
      ),
      2,
      '未达到人数要求的企业',
      'micro',
    );
  }
  if (id === 'citizenship' && k === 'B') {
    return promptStep(
      ask84(
        '父母已符合本国居留要求，孩子也能取得其他国籍。还应让他在出生时自动取得本国国籍吗？',
        '可以自动入籍',
        '仍须另行申请',
        '只在放弃其他国籍后才可取得本国国籍',
      ),
      2,
      '另一项入籍理由',
      'exception',
    );
  }

  if (k.length > 1 && !inList(id, 'federal', 'referendum', 'service')) {
    return stop84('已按所选条件记录，不再逐项重复询问。');
  }
  return phaseOld(t, records, h, true);
};

const cues4 = {
  mandate: '由谁决定政府留任',
  recall: '居民能否发起罢免投票',
  approvalRights: '听证、理由和申诉',
  allTaxes: '是否还接受其他税种',
  estateCap: '是否限制继承总额',
  cashRange: '补贴对象和条件',
  beyondBorders: '迁居、共用水源、物资互助',
  communitySpeaker: '代表社区发言时',
  moveServices: '新迁入者使用公共服务',
  moveLimits: '住房和用水充足时',
  waterDecision: '上游与下游意见不一时',
  waterDamage: '下游用水不足时',
  foodPriority: '两地的存粮都不足时',
  foodPact: '有共同储备和互助约定时',
  benefitDays: '两名照护者怎样分配保障天数',
  onlyCarer: '只有一名照护者时',
};
function question4(cost, tag, q, items, signal = '', keys = '', mode = 'terms', exact = false) {
  const table = Object.entries(items);
  if (!table.length || table.length > letters84.length) throw Error('选项数量不符 ' + q);
  return {
    ...request(exact ? 'u' : 'extra', { q }, tag, cost, signal),
    options: table,
    group: keys ? { keys, mode } : null,
  };
}
function mandateStep4(records) {
  if (records[0].value !== 'b') return;
  if (records.length === 1) {
    return question4(1, '留任的决定方式', '不要求定期选举时，全国政府能否继续执政，通常由谁决定？', {
      assessment: '由任命机关根据履职考核决定',
      assembly: '由常设代表机构表决',
      panel: '由独立的考核机构决定',
      jointDelegates: '由各地或行业团体派人共同决定',
      criteria: '符合事先规定的条件就能留任',
      untilRemoved: '不另作审查，除非启动撤换程序',
      monarch: '君位世袭，君主亲政并任免官员',
      leader: '最高领导人自行决定去留并任免官员',
      party: '由执政党按党内程序决定',
      faith: '由宗教法学者依教法裁定',
      military: '由军方委员会集体决定',
    }, 'mandate');
  }
  return question4(2, '撤换程序', '居民应当有权发起投票，提前撤换全国政府吗？', {
    recallVote: '可以发起罢免投票',
    noRecall: '没有这项权利',
    reviewOnly: '可以要求复核，但不能直接发起罢免投票',
    petitionRecall: '联署达到规定人数后可以发起罢免投票',
  }, 'recall');
}
function courtStep4(t, records) {
  if (t.temp) return;
  const [x, y] = records.map((r) => r.value);
  if (x === 'a') {
    if (!records[0].more) return;
    if (!y) {
      return question4(1, '议员的产生方式', '全国常设议会的议员应当怎样产生？', {
        electedLegislators: '由居民投票选出',
        regionsSelect: '由各地区委派',
        guildsSelect: '由行业或社会团体委派',
        regionsAndGuilds: '由各地区和行业团体分别委派',
        appointLegislators: '由指定的机构任命',
        drawLegislators: '从符合条件的人中抽签产生',
        partlyElected: '部分由居民投票选出，其他席位另行产生',
        partyElection: '由执政党审核提名，从基层逐级选出',
        twoHouses: '一院由居民选举，另一院代表各地区',
        professional: '按专业资格公开选聘、考核录用',
      });
    }
    return question4(2, '法律审查', '议会通过的法律被指违反宪法或共同认可的基本规则，谁能作最终决定？', {
      courtFinal: '由法院作最终裁决',
      reviewBodyFinal: '由专门审查机构作最终裁决',
      returnToHouse: '审查机构只能要求议会重议，最终由议会决定',
      houseAlone: '由议会自行审查并决定',
      jointReview: '议会与审查机构必须达成一致',
      publicReview: '交由居民表决',
      noReview: '不设这类审查',
    });
  }
  if (!inList(x, 'b', 'u')) return;
  if (!y) {
    return question4(
      1,
      '立法主体',
      '全国性的法律通常应当由谁制定？',
      {
        advisedLaw: '由公民表决，代表或专家可以提出建议，没有最终决定权',
        localRules: '没有全国性法律，由各地自行约定',
        citizenLaw: '由公民直接表决，暂不规定咨询或提案方式',
        adHocLaw: '按事项临时委托一组人制定',
        jointLaw: '由各地协商制定',
        ...(t.noAdmin ? {} : { appointedLaw: '由获授权的行政机关制定' }),
        noCentralReview: '各方逐事达成约定，不另设立法和审查机构',
        sortitionLaw: '由抽签产生的小组审议提案，交公民表决',
      },
      x === 'u' ? '想说明原意' : '',
      '',
      'terms',
      x === 'u',
    );
  }
  if (inList(y, 'citizenLaw', 'advisedLaw', 'sortitionLaw')) {
    return question4(2, '公民立法后的审查', '有人质疑公民表决通过的法律违反基本规则，应当怎样处理？', {
      publicRepeat: '直接交由公民重新表决',
      adviceThenVote: '独立专家或审查机构先提意见，再由公民重新表决',
      externalFinal: '交给独立的审查机构作最终裁决',
      threshold: '联署达到规定人数后再表决',
      noReview: '不再另行审查',
    });
  }
  if (y === 'localRules') return promptStep(t.after.peer, 2, '地方约定的争议');
  if (y === 'noCentralReview') return stop84(briefEnd);
  return question4(2, '处理立法争议', '有人质疑这项法律违反基本规则，应当由谁作最终决定？', {
    byMaker: '由原制定者决定',
    externalFinal: '由独立审查机构决定',
    renewal: '审查机构提出意见后，由原制定者重新决定',
    publicReview: '由居民投票决定',
    jointReview: '由制定者和审查机构共同决定',
    noReview: '不设这类审查',
  });
}
function localProject4(t, records) {
  if (
    !t.hasAuthority || records.length !== 2 || !inList(records[1].value, 'projectAuthority', 'executiveProject')
  ) return;
  const officer = records[1].value === 'executiveProject';
  return question4(
    2,
    '参与决策的权利',
    officer
      ? '市长或市政管理小组决定项目时，应当保障居民哪些权利？'
      : '市政主管机关决定项目时，应当保障居民哪些权利？',
    {
      hearing: '决定前可以参加听证、提出意见',
      reasons: officer ? '可以要求作决定的人说明理由' : '可以要求主管机关说明决定的理由',
      appeal: '决定后可以申诉，要求复核',
      noProcedure: '不要求另设这些程序',
    },
    'approvalRights',
    'ABC',
  );
}
function estate4(t, records) {
  const [x, y] = records.map((a) => a.value);
  if (!inList(x, 'a', 'u')) return;
  if (!y) {
    if (t.pause) {
      return question4(
        1,
        '继承的范围',
        '后代可以继承哪些财产？',
        {
          household: '只允许继承维持家庭生活所需的财产',
          capped: '可以继承大额财产，但应当设金额上限',
          noLimit: '不设金额上限',
          noEstate: '没有可供继承的私人财产',
        },
        x === 'u' ? '想说明原意' : '',
        '',
        'terms',
        x === 'u',
      );
    }
    const options = {
      charge: '应征遗产税，税率另定',
      waive: '不征遗产税',
      categories: '只对部分种类的遗产征税',
      above: '先扣除免税额，再按统一税率征税',
      progressive: '不设免税额，按遗产金额分档累进征税',
      aboveProgressive: '只对超过免税额的部分按累进税率征税',
      unspecified: '先谈继承上限，税收问题暂不决定',
    };
    if (x === 'u') options.noEstate = '没有可供继承的私人财产';
    return question4(
      1,
      '遗产税',
      '允许继承大额财产时，遗产税应当怎样规定？',
      options,
      x === 'u' ? '想说明原意' : '',
      '',
      'terms',
      x === 'u',
    );
  }
  if (t.pause || y === 'noEstate') return stop84(briefEnd);
  return question4(2, '继承上限', '对于每个人可以继承的财产总额，还应当规定上限吗？', {
    noLimit: '不设继承总额上限',
    capped: '规定统一的金额上限',
    byCategory: '只对部分种类的财产设上限',
    housingExempt: '设上限，但自住的唯一住房不计入',
  }, y === 'unspecified' ? '' : 'estateCap');
}
function childcare4(_t, records) {
  const [x, y] = records.map((r) => r.value);
  if (x === 'b') return;
  if (!y && x === 'u') {
    return question4(
      1,
      '照护安排',
      '照顾幼儿时，家庭可以获得哪些支持？',
      {
        nursery: '提供公共托育服务',
        money: '发放现金补贴',
        familyChoice: '两种都提供，由家庭选择其中一种',
        neitherPlan: '不提供公共托育或现金补贴',
      },
      '想说明原意',
      'AB',
      'terms',
      true,
    );
  }
  if (!y && x === 'a') {
    return question4(1, '托育与补贴', '发放现金补贴的同时，还应当提供公共托育服务吗？', {
      together: '同时提供，家庭可以兼用两项',
      cashOnly: '只发现金补贴',
      familyChoice: '两种都提供，由家庭选择其中一种',
      emergencyOnly: '发放补贴，只在紧急时提供托育',
    });
  }
  if (x === 'u' && !records[1].parts?.includes('B') && y !== 'familyChoice') {
    return stop84('已记录托育安排，不再询问现金补贴的范围。');
  }
  return question4(2, '现金补贴的范围', '哪些家庭可以领取幼儿照护现金补贴？', {
    everyone: '所有有幼儿的家庭',
    lowIncome: '只限低收入家庭',
    incomeLimit: '排除收入最高的家庭',
    extraCare: '只限幼儿需要额外照护的家庭',
    byNeed: '按家庭的实际照护困难决定，不以收入划分',
    lowWithoutHelp: '只给经济困难、又无法从亲友、宗教团体或社区得到足够帮助的家庭',
  }, 'cashRange');
}
function platform4(records) {
  if (records[0].value !== 'u') return;
  if (records.length === 1) {
    return question4(
      1,
      '删帖的适用范围',
      '对讨论公共事务的合法帖子，平台可以采取哪些措施？',
      {
        reduceReach: '只能减少推荐，不能删除',
        spamOnly: '只按统一规则删除刷屏内容，不因观点删帖',
        ruleBased: '可以按公开且统一适用的内容规则删帖',
        never: '不得删除或限制推荐',
      },
      '想说明原意',
      '',
      'terms',
      true,
    );
  }
  if (!inList(records[1].value, 'spamOnly', 'ruleBased')) return stop84(briefEnd);
  return question4(2, '删帖复核', '在你允许删帖的情形下，独立复核应当怎样安排？', {
    reviewBefore: '必须先复核，再决定是否删除',
    reviewAppeal: '可以先删，作者申诉后再独立复核',
    reviewAfter: '可以先删，之后每次都要独立复核',
    noReview: '无须独立复核',
  });
}
function step4(t, records, _h) {
  if (!records.length) return;
  if (records.length >= 3) return stop84(universalEnd(records.at(-1).value));
  const tail = records.at(-1);
  if (Object.hasOwn(general, tail.value)) return stop84(universalEnd(tail.value));
  const x = records[0].value, y = records[1]?.value;
  if (t.id === 'power') return mandateStep4(records);
  if (t.id === 'court') return courtStep4(t, records);
  if (t.id === 'referendum') return localProject4(t, records);
  if (t.id === 'tax' && x === 'b') {
    if (y) return stop84(briefEnd);
    return question4(1, '其他税种', '不征个人所得税时，其他税种应该怎样处理？', {
      otherLevies: '其他税种分别判断',
      refuseTax: '不接受任何强制征税',
      onlyGoods: '只接受对商品或服务征税',
      voluntaryOnly: '只通过自愿出资筹集公共费用',
      landTaxOnly: '只征土地价值税，不对劳动收入、建筑和其他改良征税',
      cashless: '不使用货币，公共事务靠劳动和实物协作',
    }, 'allTaxes');
  }
  if (t.id === 'inheritance') return estate4(t, records);
  if (t.id === 'universal') return childcare4(t, records);
  if (t.id === 'platform') return platform4(records);
  if (t.id === 'borders' && x === 'excluded' && !y) {
    return question4(
      1,
      '跨社区合作',
      '你还愿意讨论哪些跨社区事务？',
      {
        movement: '自由迁居和使用当地公共服务',
        water: '共用水源和协商取水规则',
        relief: '缺粮时不同社区怎样互助',
        none: '本次不再讨论',
      },
      'beyondBorders',
      'ABC',
      'topics',
    );
  }
  if (t.id === 'health' && t.altTerms && x === 'u' && y) return stop84(briefEnd);
}

delete sets3.inheritance;
delete sets3.platform;
sets3.tax[0] = '关于个人所得税，你赞成哪些规定？';
sets3.participation[0] = '关于参加这项投票，你希望怎样安排？';
sets3.universal = ['照顾幼儿时，家庭可以获得哪些支持？', 'AB', {}, 'terms'];
sets3.service = ['决定能否撤换时，哪些情况需要一起考虑？', 'AB', {
  A: '他的职责是参与决定，还是只负责执行',
  B: '他是在内部提意见，还是公开表示反对',
}, 'factors'];
valueMap3.service = { A: 'e1', B: 'e2', C: 'e0', AB: 'e3' };
meanings3.topics = ['可多选。接下来只问你选中的议题。', '愿意继续讨论'];
Object.assign(comboNames3, {
  tax: '个税范围、税率、拒绝强制征税',
  participation: '远程参加、豁免、投票不存在',
  universal: '公共托育与现金补贴',
  strike: '停工的限制和例外',
  automation: '没有新岗位时的保障',
  trade: '临时征税和行业限制',
});
function grouped4(t) {
  return !t.altTerms && !t.regional && sets3[t.id];
}
function form5(t, h) {
  const id = t.id;
  if (id === 'power') {
    t.initial = ask84(
      '你主张怎样安排全国政府？',
      '全国政府常设，留任须定期获得选举授权',
      '全国政府常设，可以不经定期选举留任',
      '通常要定期选举，紧急时可以延期',
      '分设几个常设机构，各自决定留任办法',
      '全国政府常设，具体的留任办法另议',
    );
    t.comboHint = '选举延期、分设机构、留任办法另议';
  }
  if (id === 'election') t.comboHint = '常设代表只提建议、按项目临时选派代表';
  if (id === 'executive') {
    t.other.push('日常事务由各社区自行处理，跨社区事务再临时委托');
    t.comboHint = '各社区自行处理，跨社区事务临时委托';
  }
  if (id === 'term' && who(h) === 'temporary') {
    const x = answer(h, 'executive'), y = answer(h, 'executive', 1), z = answer(h, 'executive', 2);
    if (z === 'perCommunity' || x === 'b' && y === 'a') {
      t.initial.q = '下次合办同类事务，各社区可以再派上次的人吗？';
      t.a.q = '某个社区上次派的人有不可替代的经验，也必须换人吗？';
      t.b.q = '某个社区已连续五次派同一个人，下次必须换人吗？';
    }
    if (z === 'rotate' || x === 'u' && y === 'e0' && z === 'b') {
      t.initial.q = '各社区轮流派人。再轮到同一社区时，可以派上次的人吗？';
      t.a.q = '这个社区只有上次派的人熟悉这件事，也必须换人吗？';
      t.b.q = '同一个人已代表这个社区五次，下次必须换人吗？';
    }
  }
  if (id === 'privacy') {
    t.comboHint = '限制案件范围、事先批准、限定时段、删除记录';
    t.main = ask84(
      '可以对哪些进站乘客进行人脸扫描？',
      '只扫描有具体线索指向的乘客',
      '可以扫描所有进站乘客',
      '只在指定时段扫描所有进站乘客',
    );
    t.a.q = '只知道要找的人今天可能乘这趟车，可以扫描这趟车的所有乘客吗？';
    t.a.b = '可以扫描这趟车的所有乘客';
    t.b.q = '如果系统经常把无关乘客误认成要找的人，还可以扫描所有进站乘客吗？';
    t.b.a = '仍可扫描所有进站乘客';
    t.b.b = '只扫描有具体线索指向的乘客';
    if (t.version === '公共场所识别') t.initial.q = '为查找伤人事件的嫌疑人，可以在车站使用人脸识别吗？';
  }
  if (id === 'justice') t.comboHint = '只在特殊情况下提前出狱、不采用监禁';
  if (id === 'market') {
    t.comboHint = '合作经营、单线统一经营';
    t.initial.extra.push('每条线路只选一家机构经营，经营者可以是公共机构或民营企业');
    t.a.q = '同一条公交线路应当怎样经营？';
    t.a.a = '允许多家同时经营，以公共机构为主';
    t.a.b = '允许多家同时经营，以民营企业为主';
    t.a.extra = ['允许多家同时经营，公开选择经营者', '同一条线路只交给一家机构经营，统一调度'];
  }
  if (id === 'land' && landKind(h) === 'rights') {
    t.comboHint = '无偿转让使用权、补偿房屋和改良投入';
    t.moreClar = { ...t.moreClar, improvements: '土地使用权只能无偿转让，可以补偿自建房屋和改良土地的投入' };
  }
  if (id === 'income') {
    t.initial.q = '应当主动缩小居民之间的收入差距吗？';
    if (t.side) t.side.q = '如果高收入家庭的平均收入是低收入家庭的一百倍，应当主动缩小差距吗？';
    if (taxChoice(h) === 'all') t.comboHint = '只保障基本生活、差距特别大时再干预';
  }
  if (id === 'budget') t.comboHint = '借款用途、债务上限、居民同意';
  if (id === 'pension') t.comboHint = '个人缴费、公共资金、社区或合作社互助';
  if (id === 'tuition' && t.version === '共同办学') swapStrings(t, '公共资金', '社区共同筹集的资金');
  if (id === 'culture') {
    t.initial.extra.push('伴侣可以自行声明组成家庭，无须登记');
    t.comboHint = '不经登记确认家庭关系、由伴侣自行声明';
  }
  if (id === 'school') t.comboHint = '学生自己选、学生参与决定、不设统一课程';
  if (id === 'transport') {
    t.a.q = '如果公交车每天只有几班，这段路上的车辆应当怎样通行？';
    t.a.a = '公交车应当优先，具体办法另议';
    t.a.b = '私家车优先通行';
    t.a.extra = ['共用道路，按到达顺序通行', '平时共用道路，公交车驶近时优先放行', '始终给公交车留出专用车道'];
    t.initial.extra.push('平时共用道路，公交车驶近时优先放行');
    t.comboHint = '公交车驶近时优先、高峰期优先、步行和骑行优先';
  }
  if (id === 'integration' && !t.regional) {
    t.a.q = '共同机构按多数票决定跨境河流的用水规则。你赞成怎样分配用水？';
    t.a.a = '交给共同机构按多数票决定';
    t.a.b = '由各国分别制定用水规则';
    t.a.extra = ['只有各国一致同意才共同制定', '先保障各地居民的基本生活用水，剩余水量按多数票决定'];
  }
  if (id === 'world') {
    t.comboHint = '事先约定仲裁、逐案同意、拒绝执行的条件';
    t.main.extra[0] = '只有程序严重违规或仲裁机构越权时才可拒绝执行';
  }
  return t;
}
delete sets3.world;
delete valueMap3.privacy;
sets3.privacy = ['在车站使用人脸识别时，必须遵守哪些限制？', 'ABCD', {
  A: '事先取得独立机构批准',
  B: '只用于追查严重暴力案件',
  C: '限定使用的地点和时段',
  D: '比对后立即删除无关乘客的记录',
  E: '不另设以上限制',
  F: '车站没有可用的人脸识别系统',
}];
valueMap3.privacy = { A: 'approval', B: 'serious', C: 'duration', D: 'erase', E: 'unrestricted', F: 'excluded' };
sets3.budget = ['允许借钱增加共同开支时，必须满足哪些条件？', 'ABC', {
  A: '只允许用于事先约定的用途',
  B: '借款后债务总额不能超过规定上限',
  C: '借款须事先征得居民同意',
  D: '不另设以上条件',
}];
valueMap3.budget = { A: 'uses', B: 'ceiling', C: 'residents', D: 'unrestricted' };
sets3.pension[2].D = '保留统一养老金，另由社区或合作社自愿筹资互助';
valueMap3.pension = { ...valueMap3.pension, D: 'localFunds' };
Object.assign(comboNames3, {
  privacy: '批准、案件、时段和记录保留',
  budget: '用途、债务上限和居民同意',
  pension: '缴费和养老互助',
});
Object.assign(cues4, {
  pensionSupport: '个人储蓄、养老互助和跨地区支援',
  budgetUse: '能否用于紧急生活互助',
  communityIncome: '社区和合作社可以怎样缩小差距',
  prisonCase: '现有服刑者能否提前出狱',
  partnershipRights: '是否享有与配偶相同的继承权',
});
function organization5(records) {
  const x = records[0].value;
  if (!inList(x, 'noCentral', 'unsuitable')) return;
  if (records.length > 1) return stop84(universalEnd(records.at(-1).value));
  const setup = {
    e1: '不设常设全国政府，各地设常设地方政府',
    e2: '各级都不设常设政府和常设代表机构，只按具体事项临时委托',
    e3: '各级都不设常设行政机关，可以设常设代表机构',
  };
  const voluntary = {
    communes: '不设政府，各公社自愿合作，受托人无强制权，可随时撤换',
    contracts: '不设政府，个人和自愿组织通过契约安排服务和仲裁',
  };
  if (x === 'unsuitable') {
    return question4(1, '补充制度安排', '你希望怎样安排全国和地方的公共事务？可以补充其他设想，也可以略过。', {
      ...setup,
      noCentral: '只确定不设常设全国政府，其他安排另议',
      ...voluntary,
      unspecifiedMandate: '保留常设全国政府，留任办法另议',
    });
  }
  return question4(1, '地方与共同事务', '不设常设全国政府时，各地怎样处理公共事务？', {
    ...setup,
    noDetail: '由各地自行决定是否设常设机构',
    ...voluntary,
  });
}
function alternative5(t, records, h) {
  if (!records.length || records.length > 2) return;
  const [x, y] = records.map((r) => r.value), id = t.id;
  if (id === 'power') return organization5(records);
  if (y && Object.hasOwn(general, y)) return;
  if (id === 'income' && x === 'a' && !y && taxChoice(h) === 'all') {
    return question4(
      1,
      '缩小收入差距',
      '不通过强制征税，你支持哪些缩小收入差距的办法？',
      {
        shareIncome: '合作社分配收入时缩小成员之间的差距',
        sharedServices: '共同提供住房、医疗等服务，减少个人开支',
        mutualHelp: '自愿筹集互助资金，补助低收入家庭',
        noMethod: '支持缩小差距，具体办法另议',
      },
      'communityIncome',
      'ABC',
    );
  }
  if (id === 'income' && x === 'a' && y && taxChoice(h) === 'all') return stop84(briefEnd);
  if (x !== 'u') return;
  if (id === 'election' && inList(y, 'limited', 'oversight')) {
    return question4(
      2,
      '常设代表的产生方式',
      y === 'oversight'
        ? '有监督权、没有最终决定权的常设代表应当怎样产生？'
        : '常设代表只提建议时，这些代表应当怎样产生？',
      {
        a: '由居民投票选出',
        b: '由社区、专业机构或行业团体推荐或委派',
        e0: '部分席位由居民投票产生，其他席位另行产生',
        appointed: '由指定机构任命',
        drawn: '从符合条件的居民中抽签产生',
        otherMethod: '由多种方式产生，不设居民投票',
      },
    );
  }
  if (id === 'executive' && y === 'e3') {
    return question4(2, '跨社区事务', '几个社区临时合办一件事时，由谁负责？', {
      perCommunity: '各社区分别派人共同办理',
      chosenTogether: '由参与的社区共同委托一名负责人',
      rotate: '由各社区轮流派人',
      everyone: '参与者一起办理，不设专人',
    });
  }
  if (id === 'privacy' && y) {
    if (y === 'excluded') return stop84('车站没有可用的设备，略过扫描范围。');
    return question4(2, '扫描范围', '在这些条件下，可以对哪些进站乘客进行人脸扫描？', {
      targeted: '只扫描有具体线索指向的乘客',
      allPassengers: '可以扫描所有进站乘客',
      noScanning: '不允许扫描进站乘客',
    });
  }
  if (id === 'justice' && y === 'excluded') {
    return question4(2, '现有服刑者', '如果仍有人正在服刑，他们应当有机会在刑期届满前出狱吗？', {
      early: '应有机会提前出狱',
      now: '应当立即结束监禁',
      full: '仍须服满刑期',
      individual: '根据每个人的情况决定',
    }, 'prisonCase');
  }
  if (id === 'budget' && y) {
    return question4(
      2,
      '借款用途',
      '经济低迷时，你同意借款用于哪些方面？',
      {
        construction: '长期建设项目',
        relief: '为生活遇到紧急困难的居民提供帮助',
        services: '维持日常公共服务',
        ...(records[1].parts?.includes('A') ? {} : { anyUse: '不限用途' }),
        notSettled: '具体用途另议',
      },
      records[1].parts?.includes('A') ? '' : 'budgetUse',
      'ABC',
      'terms',
    );
  }
  if (id === 'pension' && y === 'excluded') {
    return question4(
      2,
      '养老互助',
      '不设统一养老金时，你赞成哪些养老安排？',
      {
        household: '由个人或家庭积累养老资金',
        mutualFunds: '由各社区或合作社自愿筹集养老互助资金',
        supportAcrossRegions: '各地养老互助组织在需要时相互支援',
        undecided: '暂不指定其他安排',
      },
      'pensionSupport',
      'ABC',
    );
  }
  if (id === 'pension' && y === 'localFunds') return stop84('已记录由社区或合作社分别筹集养老互助资金。');
  if (id === 'culture' && inList(y, 'e1', 'e2')) {
    return question4(2, '家庭权利', '长期共同生活的伴侣没有登记为家庭，也应当享有与配偶相同的继承权吗？', {
      same: '应当享有同等继承权',
      statement: '双方声明组成家庭后享有同等继承权',
      will: '只按遗嘱办理',
      different: '不享有同等继承权',
    }, 'partnershipRights');
  }
  if (id === 'world') {
    if (!y) {
      return question4(
        1,
        '仲裁的适用范围',
        '本国应当在什么情况下接受国际仲裁？',
        {
          agreement: '事先约定仲裁的按约定办理，其余争端逐案同意',
          caseByCase: '所有争端都须在发生后逐案同意',
          onlyAgreed: '只接受事先约定的仲裁',
          consented: '只讨论已经同意仲裁的情形',
          excluded: '没有国家间仲裁这种安排',
        },
        '',
        '',
        'terms',
        true,
      );
    }
    if (y === 'excluded') return stop84('没有国家间仲裁安排，略过裁决的执行。');
    return question4(2, '执行仲裁裁决', '一旦同意仲裁，裁决对本国不利时应当怎样处理？', {
      comply: '仍须执行',
      procedural: '只有程序严重违规或仲裁机构越权时才可拒绝执行',
      confirm: '须经国内另行确认',
      discretion: '本国可以自行决定是否执行',
    });
  }
}

function form6(t, h) {
  const id = t.id;
  if (id === 'sortition') {
    t.comboHint = '代表与居民都参加、委托办事人处理';
    if (t.version === '临时代表') t.clar.excluded = '由直接受影响的居民商议，其他人不参加';
  }
  if (id === 'court' && !t.temp) {
    t.initial.b = '通过其他方式制定，如公民表决或各地自行约定';
    t.direct = true;
  }
  if (id === 'court' && t.temp) {
    t.other[2] = '不另行审查新规则是否符合原有约定';
  }
  if (id === 'press') {
    t.side.q = '一篇报道涉及某人的病史。编辑部在什么情况下可以刊登？';
    t.side.a = '无论能否认出当事人，都由编辑部自行决定';
    t.side.b = '即使隐去身份信息，也要先征得本人同意';
    t.side.extra = ['经本人同意，或隐去所有能识别本人的信息后即可刊登', '还须经独立的新闻评议机构同意'];
    if (t.version !== '没有行政审批部门') t.side.extra.push('还须经负责新闻管理的部门批准');
  }
  if (id === 'assembly') {
    const local = t.version === '集会与场地使用';
    t.initial.a = local ? '无须征得同意，再选哪些集会须通知' : '无须批准，再选哪些集会须通知';
    t.initial.b = local ? '所有集会都须事先征得同意' : '所有集会都须事先获批';
    t.extraInitial = {
      C: { text: local ? '只有大型集会须征得同意' : '只有大型集会须获批', value: 'largePermit' },
    };
    t.main.extra.push('只有大型集会须提前通知');
    t.direct = true;
  }
  if (id === 'disobedience') {
    t.initial.extra = ['有损害就协商修复，不另作处罚', '可以免去拘留，但罚款照常'];
    t.direct = true;
  }
  if (id === 'punishment') {
    t.initial.q = '假如违规原本要罚款，赔偿并与受损方自愿和解后，应免去罚款吗？';
    t.initial.extra = ['减轻罚款，但不全免', '不采用罚款，优先修复损害'];
    t.direct = true;
  }
  if (id === 'records' && t.version === '共同决定的记录') {
    t.initial.q = '一项公共事务办完后，受托办事人有权要求从公开记录中隐去自己的姓名吗？';
    t.initial.b = '受托办事人仍须公开姓名';
    t.initial.extra.push('只有受托人掌握最终决定权时才公开姓名');
    t.a.q = '如果受托办事人有权作最终决定，办完后还能要求隐去姓名吗？';
    t.b.q = '受托办事人因公开姓名受到持续骚扰，办完后能要求隐去姓名吗？';
    t.comboHint = '延后隐去、从不公开、按受托人的权限区分';
    t.b.extra.push('对外隐去姓名，社区内部保留可供监督核查的实名记录');
  }
  if (id === 'planning' && t.initial.extra.length > 1) t.comboHint = '协商决定、先定最低产量';
  if (id === 'competition') {
    t.comboHint = '按行业区分、满足条件才拆分、改由公共服务保障';
    t.initial.q = t.initial.q.replace('垄断了整个市场', '垄断了某种商品或服务的供应');
    t.scope = '';
    t.initial.b = '不应强制拆分';
  }
  if (id === 'property') {
    t.initial.b = '土地只归公众或集体所有，另选使用权安排';
    t.comboHint = '按用途区分、土地没有所有者、没有专属使用权';
    t.other[0] = '部分土地可以私有，其余土地归公众或集体所有';
    t.other[1] = '土地没有所有者，个人或单位可以享有专属使用权';
    t.other.push('按用途和当地情况决定，公益用地归公众所有');
    t.a.a = '只能由所有者自愿转让，不得强制征用';
    t.a.extra = ['只有找不到其他合适地块时才能强制征用', '还须经独立审查确认确有公共需要'];
    t.b = ask84(
      '土地归公众或集体所有时，个人或单位可以享有什么样的使用权？',
      '享有长期稳定的专属使用权',
      '只在约定的短期内享有专属使用权',
      '承认专属使用权，期限按用途决定',
      '不设专属使用权',
    );
  }
  if (id === 'land') {
    const owned = landKind(h) === 'base';
    if (short(h, 'property') === 'e3') {
      t.scope = owned ? '只讨论公益用地以外允许私人所有的土地' : '只讨论公益用地以外的长期专属使用权';
    }
    if (!owned) {
      t.clar.limited = '只有符合原定规划用途时，才允许有偿转让使用权';
      t.comboHint = '按规划用途有偿转让、无偿转让、补偿房屋和改良投入';
      if (short(h, 'property') === 'e1') t.version = '无所有者时的使用权';
    }
  }
  if (id === 'finance') {
    t.comboHint = '借款上限、对储户资金的限制';
    t.extraInitial = {
      C: { text: '不设专门投资机构', value: 'noInvestmentAgency' },
      D: { text: '优先由成员互助筹资，投资机构能否借款另议', value: 'memberFunding' },
    };
  }
  if (id === 'care') {
    t.initial.q = '老人无法独立生活时，日常照护费用主要由谁承担？';
    t.direct = true;
    t.extraInitial = {
      C: { text: '主要由长期照护保险承担', value: 'careInsurance' },
      D: { text: '主要由社区互助资金承担', value: 'carePool' },
      E: { text: '多方共同分担，不指定主要来源', value: 'sharedExpense' },
    };
    t.b.extra = ['由长期照护保险承担', '由社区互助资金承担'];
  }
  if (t.cat === 'opt' && !grouped4(t) && t.initial.extra.length === 1) t.direct = true;
  if (t.direct) t.comboHint = '';
  return t;
}
function initial6(t, c) {
  if (t.extraInitial) Object.assign(c.choices, t.extraInitial);
  if (!t.direct) return;
  delete c.choices.M;
  c.comboHint = '';
  if (t.cat === 'opt' && !t.extraInitial) {
    t.initial.extra.forEach((text, i) => {
      c.choices[letters84[i + 2]] = { text, value: 'e' + i };
    });
  }
  c.choices.O = { text: '另有主张', value: 'other' };
}
Object.assign(cues4, {
  alternatives: '企业借垄断抬价时可以怎样处理',
  landUse: '补偿后还须满足哪些腾地条件',
  moreCare: '不足的费用怎样分担',
  providers: '谁来提供日常照护',
});
function alternativeMeasures6() {
  const title = '这家企业利用垄断地位收取高价。你主张采取哪些措施？';
  const options = {
    competitors: '支持其他企业或合作社与它竞争',
    privileges: '取消排斥其他经营者的独占特权',
    boycott: '由消费者自愿联合抵制',
    regulate: '限制企业滥用垄断地位的行为',
    noAction: '不采取干预措施',
    noDecision: '仍不拆分，具体办法另议',
  };
  options.a = '在这种情况下应当拆分';
  return question4(1, '替代措施', title, options, 'alternatives', 'ABCD');
}
function care6(records) {
  const [first, second] = records;
  if (second) {
    return question4(
      2,
      '服务提供者',
      '不论费用由谁承担，你希望由谁为老人提供日常照护？',
      {
        communityCare: '社区或照护合作社',
        homeCare: '愿意承担照护的家人或亲友',
        publicCare: '公办的专业照护人员，可上门服务，也可在机构内照护',
        privateCare: '民营照护机构或个人照护人员',
        personal: '由老人和家人自行选择，不指定服务提供者',
        faithCare: '宗教团体的照护人员或志愿者',
      },
      'providers',
      'ABCDF',
    );
  }
  if (first.value === 'sharedExpense') {
    const s = question4(
      1,
      '照护费用',
      '你主张由哪些来源分担日常照护费用？',
      {
        public: '由公共资金支付',
        family: '由家庭按能力分担',
        insurance: '由长期照护保险支付',
        mutual: '由社区互助资金支付',
        noPlan: '根据每户情况决定，不预设分担方式',
      },
      '',
      'ABCD',
      'terms',
    );
    s.group.minimum = 2;
    s.group.notice = '共同分担请至少勾选两项。尚未确定来源时，可以按家庭情况另定。';
    return s;
  }
  if (!inList(first.value, 'careInsurance', 'carePool')) return;
  const insurance = first.value === 'careInsurance';
  const lead = insurance ? '长期照护保险' : '社区互助资金';
  return question4(
    1,
    '照护费用',
    lead + '不能付清照护费时，剩下的部分由谁承担？',
    {
      public: '由公共资金兜底',
      family: '由家庭按能力分担',
      ...(insurance ? { mutual: '由社区互助资金补足' } : { insurance: '由长期照护保险支付' }),
      otherSource: '按个案协商，不预设分担方式',
    },
    'moreCare',
    'ABC',
  );
}
function step6(t, records, _h) {
  if (!records.length || records.length > 2) return;
  const id = t.id;
  const [x, y] = records.map((r) => r.value);
  if (Object.hasOwn(general, records.at(-1).value)) return;
  if (id === 'care') return care6(records);
  if (id === 'assembly' && x === 'largePermit') {
    if (y) return stop84(briefEnd);
    const local = t.version === '集会与场地使用';
    return question4(
      1,
      '小型集会的通知',
      local ? '小型集会无须征得同意，是否还须提前通知受影响的人？' : '小型集会无须批准，是否还须提前通知管理方？',
      {
        noNotice: '无须通知',
        notify: '须提前通知',
        impact: '只在影响他人使用场地或道路时才须通知',
      },
    );
  }
  if (t.direct && !memberAB(x)) return stop84(briefEnd);
  if (id === 'property' && x === 'u' && y === 'e3') {
    return question4(2, '其他用地', '公益用地归公众所有。住宅、经营等其他用地的归属应当怎样安排？', {
      privateUses: '允许私人所有',
      publicUses: '归公众或集体所有，使用者享有长期专属使用权',
      localUses: '由各地按实际情况决定，不统一规定能否私有',
      commonUses: '共同使用，不设专属使用权',
    });
  }
  if (id === 'property' && (x === 'b' && y || x === 'u' && inList(y, 'e1', 'e5'))) {
    if (x === 'b' && y === 'e1') return stop84('没有专属使用权，不再问个人能否转让。');
    return question4(
      2,
      '公共建设用地',
      '修建公共设施确需调整用地。除足额补偿外，还须满足哪些条件才能要求使用者腾地？',
      {
        consent: '取得现有使用者的同意',
        consult: '先与使用者协商具体补偿或安置方案',
        relocate: '使用者需要安置时，除补偿外还须安排合适的去处',
        review: '经独立审查确认项目符合公共利益且确有用地需要',
        compensationOnly: '足额补偿后即可要求腾地，无须其他条件',
      },
      x === 'b' ? 'landUse' : '',
      'ABCD',
      'all',
    );
  }
  if (id === 'finance') {
    if (inList(x, 'noInvestmentAgency', 'memberFunding')) {
      return stop84('未确认采用专门投资机构借款，不追问借款上限。');
    }
    if (x === 'u' && !y) {
      return question4(
        1,
        '借款限制',
        '投资机构借钱投资时，须遵守哪些限制？',
        { known: '借款不得超过规定上限', limited: '不得动用储户资金' },
        '',
        'AB',
        'all',
        true,
      );
    }
  }
  if (id === 'competition') {
    if (x === 'b' && !y) return alternativeMeasures6();
    if (x === 'b' && y !== 'a') return stop84(briefEnd);
    if (x === 'u' && !y) {
      return question4(
        1,
        '拆分条件',
        '你对强制拆分这家企业有什么条件或其他主张？',
        {
          abuse: '只有企业确实滥用了垄断地位，才可以拆分',
          lastResort: '只有试过其他办法仍然无效，才可以拆分',
          divisible: '只适用于适合多家经营的业务，统一供水管网等除外',
          noTrade: '这种商品或服务应当由公共服务保障，不通过市场交易',
        },
        '',
        'ABC',
        'all',
        true,
      );
    }
    if (x === 'u' && y) return stop84(briefEnd);
  }
}

Object.assign(cues4, {
  higherRules: '谁认定法令违反基本规则',
  legalSource: '宗教法的解释与审查',
  privacyResponsibility: '由谁判断公开病史确有必要',
  noCitizenship: '孩子将没有任何国籍时怎么办',
  arbitration: '没有事先约定时怎样处理',
  landValue: '房屋和土地增值怎样区分',
});
sets3.federal[2].D = '中央只管宪法列明的事项。改变地方保留权须修宪，权限争议由法院裁决';
valueMap3.federal.D = 'enumerated';
sets3.citizenship[2].D = '至少一位父母也在本国出生';
sets3.citizenship[0] = '除了按申请取得国籍，你主张怎样规定孩子出生时的国籍？';
function polity7(t, h) {
  const id = t.id, context = answer(h, 'power', 1);
  if (id === 'local' && system(h) === 'central') {
    t.a.q = '许多人每天跨市通勤，公共交通的乘车规则应当怎样制定？';
    t.a.extra.push('跨市事项先由各地协商，只有宪法列明的事项才统一规定');
  }
  if (id === 'election') {
    t.moreClar = {
      ...t.moreClar,
      drawCouncil: '抽签组成审议小组，重大规则由市民直接表决',
      oversight: '常设代表可提建议、质询和监督，由其他人或机构作最终决定',
    };
    t.comboHint = '只提建议、有监督权、临时选派代表、抽签审议后市民表决';
  }
  if (id === 'court' && !t.temp) {
    t.initial.q = '全国性的法律通常怎样制定？';
    t.initial.b = '由公民、各地或其他机构制定，也可不设全国统一法律';
    t.extraInitial = {
      C: { text: '由统治者或执政组织颁布法令', value: 'decree' },
      D: { text: '以宗教法为最高准则，其他规定须符合教法', value: 'faithLaw' },
    };
  }
  if (id === 'court' && context === 'contracts') {
    t.initial = ask84(
      '契约发生争议，双方无法自行解决时，按什么规则处理？',
      '按双方契约和自选仲裁机构的规则处理',
      '按当事人共同认可的行业惯例处理',
      '每次由双方另行协商解决办法',
    );
    t.direct = true;
    t.version = '契约与仲裁';
    t.scope = '各方自愿订立契约。';
  }
  if (id === 'federal' && waterRule7(h)) {
    const limited = answer(h, 'local', 1) === 'e0';
    t.scope = limited ? '只讨论各地在统一要求下制定节水细则的权力。' : '只讨论各地自行制定节水规则的权力。';
    t.initial.q = limited
      ? '中央可以不经当地同意，收回地方制定节水细则的权力吗？'
      : '中央可以不经当地同意，收回地方制定节水规则的权力吗？';
    t.main.q = '在节水这件事上，地方可以自己立法，还是只能制定执行办法？';
  }
  if (id === 'federal') {
    t.comboHint = '程序、事务范围、宪法分权与法院裁决';
    localAgreements7(t, h);
  }
  if (id === 'emergency' && (answer(h, 'court') === 'faithLaw' || context === 'faith')) {
    t.main.extra.push('可先采取短期救援措施，事后由宗教法学者依教法审查');
    t.b.extra.push('只允许短期执行，事后须由宗教法学者依教法审查');
  }
  if (id === 'trial' && context === 'contracts') {
    t.initial.q = '契约争议中，一方逾期提交了可能改变仲裁结果的证据。应当允许补交吗？';
    t.extraInitial = { C: { text: '按双方约定及自选仲裁机构的程序决定', value: 'arbitrationTerms' } };
    t.scope = '只讨论当事人自愿选择的仲裁。';
  }
  if (id === 'press') {
    t.side.extra.push('通常须经本人同意或隐去身份。只有为重大公共利益确有必要公开病史时才能例外，并须事后担责');
    t.privacyChoice = 'e' + (t.side.extra.length - 1);
  }
  if (id === 'religion' && system(h) === 'central') {
    t.b.extra.push('只主持国家指定宗教的仪式，居民自愿参加', '不同宗教应有同等机会，居民自愿参加');
    t.b.b = '可以主持，具体主持哪些仪式另议';
  }
  if (id === 'borders') {
    t.initial.q = '外国人来工作，是否需要取得工作许可？';
    t.b.q = '申请人都已经在本地找到工作，还要限制工作许可总数吗？';
    t.b.b = '已找到工作的人不受总数限制';
    t.initial.b = '保留国家和国界，但无须工作许可';
    t.extraInitial = { C: { value: 'excluded', text: '不设国家和国界' } };
    t.comboHint = '禁止外国人来工作、只限部分行业、许可办法另议';
  }
  if (id === 'citizenship') {
    t.initial.b = '可另行申请取得国籍';
    t.extraInitial = { C: { text: '父母都没有本国国籍，孩子也不能取得', value: 'denyCitizenship' } };
    t.comboHint = '父母居留或出生地、避免无国籍、不按国籍区分';
  }
  return t;
}
function policyStep7(t, records, _h) {
  const [x, y] = records.map((r) => r.value);
  if (t.id === 'court' && t.version === '契约与仲裁') {
    if (y || !memberAB(x)) return stop84(briefEnd);
    return question4(1, '没有约定时', '如果双方原先没有约定怎样解决争议，现在该怎么办？', {
      appoint: '双方再协商选定仲裁人',
      custom: '适用交易时双方认可的惯例',
      separate: '未能达成协议前，任何一方都不能单方指定仲裁人',
    }, 'arbitration');
  }
  if (t.id === 'court' && x === 'decree') {
    if (y) {
      return question4(2, '法令争议', '有人质疑法令违反基本规则，谁有权作最终决定？', {
        maker: '由颁布法令的一方决定',
        judge: '交由独立机构裁决',
        consult: '先听取咨询机构的意见，再由颁布者决定',
        noReview: '不另行审查',
      }, 'higherRules');
    }
    return question4(1, '制定法令', '谁有权颁布具有法律效力的法令？', {
      monarch: '世袭君主本人',
      leader: '最高领导人决定，行政机关执行',
      party: '执政党领导机构',
      council: '军方委员会集体决定',
      cabinet: '非军事的行政委员会集体决定',
    });
  }
  if (t.id === 'court' && x === 'faithLaw') {
    if (y) return stop84(briefEnd);
    return question4(1, '解释和裁断', '有人质疑一项新规定违反教法。应当由谁作最终裁断？', {
      jurists: '宗教法学者依据教法裁断',
      ruler: '统治者听取宗教人士意见后裁断',
      court: '由法院依据教法裁判',
      joint: '由宗教机构与制定者共同确定',
      noReview: '不另行审查',
    }, 'legalSource');
  }
  if (t.id === 'press' && x === 'a' && y && y === t.privacyChoice) {
    return question4(2, '例外决定权', '以公共利益为由公开可识别的个人病史，谁来判断公开确有必要？', {
      editor: '编辑部自行判断并承担责任，无须另行批准',
      ethics: '刊登前须经独立的新闻评议机构同意',
      review: '编辑部先决定，事后必须交独立机构复核',
    }, 'privacyResponsibility');
  }
  if (t.id === 'federal' && inList(y, 'enumerated', 'consentOnly')) return stop84(briefEnd);
  if (t.id === 'borders' && x === 'u' && !y) {
    return question4(
      1,
      '许可范围',
      '保留国家和国界时，哪种说法更符合你的意思？',
      {
        known: '不允许外国人来工作',
        limited: '只对部分行业要求工作许可',
        states: '保留国家和国界，但工作许可还没想好',
      },
      '',
      '',
      'terms',
      true,
    );
  }
  if (t.id === 'citizenship' && x === 'denyCitizenship') {
    if (y) return stop84(briefEnd);
    return question4(1, '无国籍情形', '孩子无法取得任何其他国籍，这时应怎样处理？', {
      deny: '仍不授予本国国籍',
      automatic: '这种情况下自动取得本国国籍',
      onRequest: '允许作为例外另行申请',
    }, 'noCitizenship');
  }
}
function usesGoods7(h) {
  return answer(h, 'ownership') === 'inKind' || answer(h, 'tax', 1) === 'cashless';
}
function inKind7(id, h) {
  if (!Object.hasOwn(kindTopics7, id)) return false;
  if (ranks[id] <= ranks.tax) return answer(h, 'ownership') === 'inKind';
  return usesGoods7(h) || id === 'income' && short(h, 'tax') === 'currency';
}
function formInKind7(v, h) {
  const id = v.id;
  if (id === 'wage' && answer(h, 'ownership') === 'inKind') return cut(id, '不使用货币支付工资，跳过最低工资。');
  if (id === 'trade' && usesGoods7(h)) return cut(id, '不通过货币交易，跳过加征关税。');
  if (!inKind7(id, h)) return;
  if (id === 'land' && !memberAB(answer(h, 'property'))) return cut(id, '没有确认专属使用权，跳过转交使用权。');
  if (id === 'benefits' && answer(h, 'welfare') === 'e1') {
    return cut(id, '只保障没有劳动能力的人，跳过有劳动能力者的口粮条件。');
  }
  const [title, ...options] = kindTopics7[id];
  const scope = usesGoods7(h) ? '这里讨论不用货币时的安排。' : '生活资料不按货币收入分配。';
  return qualify(
    {
      id,
      cat: 'opt',
      title,
      initial: ask84(...options),
      inKind: true,
      direct: true,
      altTerms: true,
      separate: true,
    },
    '实物分配',
    scope,
  );
}
function goodsStep7(t, records) {
  if (records.length !== 1) return stop84(briefEnd);
  const first = records[0].value;
  if (t.id === 'tax') {
    return question4(1, '公共劳动', '维护道路和供水设施等必要的公共劳动，主要怎样安排？', {
      volunteer: '由有意愿的人自愿承担',
      rotate: '由有能力的人轮流承担',
      teams: '由各地按约定派人承担',
      allot: '按工作需要统一分派',
    }, 'commonLabour');
  }
  if (t.id === 'prices' && first === 'a') {
    return question4(1, '需求相同', '两户人家同样急需，现有物资只够其中一户使用，该怎么分？', {
      split: '两家平分',
      draw: '抽签决定先后',
      transfer: '优先从别处调入物资',
      agree: '由两家协商先后',
    }, 'equalNeed');
  }
  if (t.id === 'labour' && first === 'e1') {
    return question4(1, '统一安排后的分工', '生产任务统一安排后，必要的岗位由谁承担？', {
      rotate: '由有能力的人轮流承担',
      skills: '按技能指定相对固定的人选',
      volunteer: '先征求志愿，缺额再协商',
      assign: '全部由生产小组指定',
    }, 'assignedShifts');
  }
  if (t.id === 'labour' && first === 'a') {
    return question4(1, '无人自愿时', '一项必要的工作一直无人自愿承担，应该怎么办？', {
      conditions: '先改善条件，再征求志愿者',
      rotate: '由有能力的人轮流承担',
      cooperate: '请其他小组自愿协助',
      adjust: '调整原来的工作安排，仍不强制分派',
    }, 'unfilledWork');
  }
  if (t.id === 'income' && first === 'a') {
    return question4(1, '按需领取', '一个人领取的物品远多于其他人，需要说明理由吗？', {
      none: '无须说明',
      scarce: '只在库存不足时说明',
      always: '应说明具体需要',
      peer: '由领取者共同约定',
    }, 'largeUsage');
  }
  if (t.id === 'care' && first !== 'e2') {
    return question4(1, '亲友无法照护', '家人和邻里都无法照护时，应怎样安排？', {
      visit: '安排专业人员上门',
      facility: '安排集中照护',
      choice: '由老人选择上门或集中照护',
      other: '从其他社区寻找自愿协助的人',
    }, 'careWhere');
  }
  if (t.id === 'finance' && first === 'a') {
    return question4(1, '工具短缺', '两组人都需要同一台设备，怎样确定使用顺序？', {
      need: '先满足最紧迫的生活需要',
      share: '事先排好轮用时间',
      vote: '由使用者共同表决',
      agree: '各组协商决定',
    }, 'scarceTools');
  }
  return stop84(briefEnd);
}
Object.assign(cues4, {
  equalNeed: '需要同样紧迫的两户人家怎样分',
  unfilledWork: '必要的工作无人自愿承担时',
  largeUsage: '领取量差别很大时',
  careWhere: '亲友无法提供照护时',
  scarceTools: '两组人需要同一台设备时',
});
function economy7(t, h) {
  const id = t.id, central = system(h) === 'central';
  if (id === 'ownership') {
    t.extraInitial = { C: { value: 'inKind', text: '共同使用生产资料，产品直接分配，不使用货币' } };
    t.initial.q = '大规模生产所用的厂房和设备，通常应归谁所有？';
    t.extraInitial.D = { value: 'directedPrivate', text: '企业可私有，但须完成统一规定的任务，关键行业可被接管' };
  }
  if (id === 'planning' && central) {
    t.initial.extra.push('国家通过行业组织分配生产配额，企业按配额自行安排');
    t.comboHint = '政企协商、最低产量、通过行业组织下达配额';
  }
  if (id === 'market') {
    t.initial.extra.push('由职工自治的合作社经营，行业工会协调服务');
    t.comboHint = '乘客与职工合作、职工自治、单线统一经营';
  }
  if (id === 'prices') t.comboHint = '限价期限、商品范围、按需领取不出售';
  if (id === 'property') {
    t.other.push('允许私人持有和转让。地租归社会，建筑与改良的收益归个人');
    t.comboHint = '按用途区分、土地无所有者、无专属使用权、地租归社会';
  }
  if (id === 'land' && short(h, 'property') === 'e4') {
    t.scope = '土地可私人持有并转让。地租归社会，建筑与改良的收益归个人。';
    t.initial.q = '土地转让时，怎样区分土地本身的增值和个人投入带来的收益？';
    t.initial.a = '分别估价，地价上涨的部分归社会，改良收益归个人';
    t.initial.b = '按约定比例分摊增值，补偿个人的实际投入';
    t.extraInitial = { C: { text: '平时收取地租，转让时不另行分摊', value: 'noExtra' } };
    t.direct = true;
    t.landIncome = true;
  }
  if (id === 'workplace' && central && (answer(h, 'planning') === 'a' || answer(h, 'planning', 1) === 'e2')) {
    t.a.extra.push('职工代表表决内部管理事项，不得改变统一生产计划');
  }
  if (id === 'labour') t.main.extra.push('由雇主与职工自愿约定采用哪种协商方式');
  if (id === 'tax') t.comboHint = '个税范围、税率、拒绝强制征税、不按货币收入分配';
  if (usesGoods7(h)) {
    if (id === 'access') swapStrings(t, '很少的额外费用', '很少的额外材料和人手');
    if (id === 'migration') {
      swapStrings(t, '共同出资', '共同安排');
      swapStrings(t, '分担开支', '分担工作');
      swapStrings(
        t,
        '两人参加了同一保险，缴费金额和年限相同。发放这项保险的待遇时',
        '两人对同一项公共服务作出的贡献相同。使用这项服务时',
      );
      if (t.clarify) t.clarify = JSON.parse(JSON.stringify(t.clarify).replaceAll('分担开支', '分担工作'));
    }
    if (id === 'solidarity') {
      swapStrings(t, '共同购买', '共同储备');
      swapStrings(t, '共同出资储粮', '共同储粮');
    }
  }
  return t;
}
const selectingBody7 = {
  military: '军方委员会',
  leader: '最高领导人',
  monarch: '君主',
  faith: '宗教法学者组成的机构',
  party: '执政党领导机构',
};
function appointing7(t, h) {
  const body = selectingBody7[answer(h, 'power', 1)];
  if (!body || system(h) !== 'central') return;
  if (t.id === 'executive' && !t.temp) {
    t.a.extra.push('由' + body + '直接任命');
    t.specialKey = letters84[t.a.extra.length + 1];
  }
  if (t.id === 'term' && answer(h, 'executive', 1) === 'directAppointer') {
    t.initial.q = body + '直接任命的市长，连续任职应有时间上限吗？';
    t.scope = '只讨论由' + body + '直接任命的市长。';
  }
}
function application7(t, h) {
  const id = t.id;
  appointing7(t, h);
  if (id === 'emergency') {
    t.main.extra.push('可以先执行，事后必须由独立于决策者的机构审查');
    t.b.extra.push('只能短期执行，事后须由独立机构审查');
  }
  if (id === 'tax') t.comboHint = '限于高收入者、拒绝强制征税、不按货币收入分配';
  if (id === 'conscription') {
    t.main.extra[1] = '必须参加，但可以改做同等时长的民事服务';
    t.main.extra.push('只接受自愿服役，也可自愿参加非武装救援');
    t.a.extra.push('仍自愿服役，另可自愿参加非武装救援');
    t.comboHint = '志愿者不足时才征兵、只安排训练、不设武装力量';
  }
  if (id === 'property') {
    t.comboHint = '按用途区分、按实际使用取得权利、地租归社会、无所有者或无专属权';
    t.other.push('土地没有所有者，只有实际占用和使用期间才享有专属使用权');
    t.b.extra.push('只在实际占用和使用期间享有专属使用权');
  }
  if (
    id === 'land' &&
    (short(h, 'property') === 'e5' || answer(h, 'property') === 'b' && answer(h, 'property', 1) === 'e2')
  ) {
    t.scope = '专属使用权以实际使用为条件。';
    t.initial = ask84(
      '原使用者不再使用这块地时，下一位使用者怎样取得使用权？',
      '原使用者可直接指定下一位使用者',
      '原使用权终止，由实际使用这块地的人取得使用权',
      '共同商议后重新安排',
      '可以补偿房屋和改良投入，不能出售土地使用权',
    );
    t.direct = true;
    t.altTerms = true;
    t.extraInitial = {
      C: { value: 'allocateAgain', text: t.initial.extra[0] },
      D: { value: 'recoverCost', text: t.initial.extra[1] },
    };
    t.landIncome = true;
  }
  if (id === 'budget') t.comboHint = '借款用途、债务上限、居民同意、由谁还款';
  return t;
}
sets3.budget[1] = 'ABCD';
sets3.budget[2].D = '只有自愿承诺的人承担还款责任';
sets3.budget[2].E = '不另设以上条件';
valueMap3.budget.D = 'borrowers';
valueMap3.budget.E = 'unrestricted';
comboNames3.budget = '借款用途、上限、同意与还款责任';
cues4.commonLabour = '必要的公共劳动怎样分担';
function alternativeLabour7(v, h) {
  if (v.id !== 'automation' || answer(h, 'labour') !== 'b') return;
  const joint = answer(h, 'labour', 1) === 'a' ||
    short(h, 'ownership') === 'e1' && answer(h, 'labour', 1) === 'e0';
  if (!joint) return;
  return qualify(
    {
      id: v.id,
      cat: 'opt',
      direct: true,
      altTerms: true,
      cooperative: true,
      initial: ask84(
        '共同经营的生产单位采用新设备，原来的工作不再需要那么多人，应当怎样安排？',
        '一起缩短工作时间',
        '帮助受影响的成员学习新技能或转岗',
        '由成员共同决定如何分工',
        '由成员自行寻找其他工作',
      ),
    },
    '共同经营',
    '共同经营的成员之间没有雇佣关系。',
  );
}
function actionHints7(t, c) {
  if (t.inKind) {
    if (t.id === 'labour') c.choices.D.hint = '可以再选岗位轮换等办法';
    return;
  }
  if (t.id === 'borders') {
    c.choices.A.hint = '接着选许可数量，跨国援助另问';
    c.choices.B.hint = '可说明哪些人免办，跨国援助另问';
    c.choices.C.hint = '可选择迁居、用水、缺粮互助等跨社区事务';
  }
  if (t.id === 'tax') c.choices.A.hint = '接着选分档累进、统一税率或按收入来源区分';
  if (t.id === 'conscription') c.choices.A.hint = '接着选自愿、强制或民事服务替代';
}

function crossBorderStep7(t, x, y) {
  if (t.id === 'borders' && x === 'b') {
    if (!y) {
      return question4(1, '免办范围', '哪些人可以免办工作许可？', {
        everyone: '所有来工作的人',
        members: '签有自由就业协定的成员国之间互相免办',
        resident: '已获长期居留资格的人',
        temporary: '只来短期工作的人',
      }, 'permitFree');
    }
    if (y === 'everyone') return stop84(briefEnd);
    return question4(2, '其他申请人', '其他人来工作，应当怎样办理？', {
      open: '需要许可，不限每年发放的总数',
      quota: '需要许可，每年发放的总数有上限',
      industry: '只在特定行业需要许可',
      decide: '另行协商，不定统一规则',
    }, 'otherApplicants');
  }
  if (t.id === 'solidarity' && !t.regional && y) {
    return question4(2, '跨国救灾', '邻国因洪灾断粮，本国有余粮可以调出。应当怎样做？', {
      relief: '直接调拨余粮救灾',
      joint: '和其他国家一起调拨救灾物资',
      pact: '只履行事先约定的援助义务',
      voluntary: '只由个人和民间团体自愿援助',
      reserve: '把余粮留在本国备用',
    }, 'foreignRelief');
  }
  if (t.id === 'aid' && x === 'u' && y === 'e0') {
    return question4(2, '设备分配', '两家诊所同样紧急，但需要的数量不同，设备应当怎样分？', {
      need: '按各自需要的数量分配，两家需要一样多时平分',
      equal: '各分一半',
      access: '优先照顾更难从别处获得设备的诊所',
      together: '由两家诊所共同商定',
    }, 'aidByNeed');
  }
}
Object.assign(cues4, {
  foreignRelief: '本国有余粮时是否参加跨国救灾',
  permitFree: '哪些人可以免办工作许可',
  otherApplicants: '免办范围以外的申请人',
  aidByNeed: '同样紧急时怎样分配设备',
});

function supportForm7(t) {
  if (t.inKind) return t;
  if (t.id === 'benefits' && t.version === '一般情形' && !t.scope) {
    t.extraInitial = { C: { value: 'afterMutual', text: '亲友、宗教团体和社区都无力帮助时，再由公共部门救济' } };
  }
  if (t.id === 'care') {
    t.b.extra.push('先由宗教团体或社区互助承担，仍不足的部分由公共资金补足');
  }
  if (t.id === 'carbon') {
    t.a.q = '排放企业付不起设备改造费时，你主张怎样处理？';
    t.a.extra.push('企业减产或停产，公共资金不补贴设备改造');
  }
  return t;
}
function supportStep7(t, x, y) {
  if (t.id === 'market' && x === 'b' && y === 'b') {
    return question4(2, '亏损线路的经营条件', '亏损线路继续由民营企业经营，你希望怎样安排？', {
      tender: '公开招标，按服务标准用公共资金补贴中标企业',
      operator: '补贴原有经营者，并要求它达到约定的服务标准',
      cross: '把盈利线路和亏损线路交给同一家企业，用盈利弥补亏损',
      voluntary: '乘客或社区自愿出资，和企业约定服务',
      self: '由企业自负盈亏，允许调整班次或退出',
    }, 'busSupport');
  }
  if (t.id === 'benefits' && x === 'afterMutual') {
    if (!y) {
      return question4(1, '救济条件', '亲友和互助团体都无力帮助时，领取食品救济还要满足什么条件？', {
        need: '只要仍有困难就可以领取',
        period: '只能领一段时间',
        service: '须参加社区服务',
        both: '领取有期限，也须参加社区服务',
        extendedService: '短期领取不设条件，继续领取须参加社区服务',
      }, 'supportTerms');
    }
    if (inList(y, 'service', 'both', 'extendedService')) return promptStep(t.b, 2, '照护家人', t.b.cue);
    return stop84(briefEnd);
  }
  if (t.id === 'carbon' && x === 'a' && y === 'e1') {
    const source = t.version === '共同减排' ? '共同基金' : '公共资金';
    return question4(2, '减产或停产后的职工', '企业减产或停产后，怎样帮助失去工作的职工？', {
      transition: '用' + source + '保障基本生活，并帮助转岗',
      training: '用' + source + '帮助转岗，不发生活补助',
      living: '用' + source + '提供生活补助，转岗由职工自行安排',
      employer: '由原企业负责安置和补偿',
      mutual: '由工会或社区自愿互助',
      self: '由职工自行安排，不另设援助',
    }, 'workerSupport');
  }
}
Object.assign(cues4, {
  busSupport: '亏损线路如何招标和补贴',
  supportTerms: '互助无力承担后的救济条件',
  workerSupport: '减产或停产后怎样帮助职工',
});

function localAgreements7(t, h) {
  if (hadLaw(h)) return;
  if (!inList(answer(h, 'court', 1), 'localRules', 'noCentralReview')) {
    t.a.q = '中央要收回地方的立法权，按中央平时作决定的程序就够了吗？';
    t.a.a = '按平时的程序就够';
    return;
  }
  t.byAgreement = true;
  t.version = '地方自行约定';
  t.direct = true;
  t.comboHint = '';
  t.scope = t.scope || '全国政府常设，地方规则由各地自行约定。';
  const topic = waterRule7(h) ? answer(h, 'local', 1) === 'e0' ? '节水细则' : '节水规则' : '地方事务';
  t.initial = ask84(
    '中央可以不经当地同意，接手原来由各地决定的' + topic + '吗？',
    '每次都须征得当地同意',
    '可以不经当地同意',
  );
  t.extraInitial = {
    C: { value: 'alwaysLocal', text: '始终由地方自行决定，中央无权接手' },
    D: { value: 'previousConsent', text: '只有各地事先同意交给中央的事，中央才能直接决定' },
  };
}
function agreementStep7(t, x, y) {
  if (!t.byAgreement) return;
  if (y || x === 'alwaysLocal') return stop84(briefEnd);
  if (x === 'a') {
    return question4(1, '影响邻近地区', '当地的约定也影响邻近地区时，应该怎样处理？', {
      revise: '由受影响的各地协商修改',
      mediate: '中央可以协调，修改仍须当地同意',
      change: '这种情况下中央可以直接决定',
    }, 'agreementConflict');
  }
  if (x === 'b') {
    return question4(1, '中央作决定的条件', '中央什么时候可以不经当地同意直接决定？', {
      emergency: '只有遇到紧急情况时，事后交回地方',
      neighbours: '只有在影响其他地区且各地协商不成时',
      normal: '中央按平时的程序就能决定',
      strict: '必须经过比平时更严格的程序',
    }, 'agreementOverride');
  }
  if (x === 'previousConsent') {
    return question4(1, '约定的范围', '各方对原先交给中央的事项范围有争议，谁来决定？', {
      local: '由当事各地重新协商',
      mediator: '由各方共同选定的第三方裁决',
      central: '由中央决定',
      original: '维持原状，达成新约定后再改',
    }, 'agreementScope');
  }
  return stop84(briefEnd);
}
Object.assign(cues4, {
  agreementConflict: '约定影响邻近地区时怎样处理',
  agreementOverride: '哪些情况下可以直接决定',
  agreementScope: '对事先约定的范围有争议时',
});

function socialForm7(t) {
  if (t.id === 'borders') t.initial.b = '保留国家和国界，来工作可以免办许可';
  if (t.id === 'trial') t.initial.a = '原则上不接受逾期补交';
  if (t.id === 'access') t.a.extra.push('已有通道能直达新场所、同样方便且能长期开放时，可以共用');
  if (t.id === 'welfare' && t.initial.extra?.[2]?.includes('自愿互助')) {
    if (t.version === '社区安排') {
      t.extraInitial = { C: { value: 'e2', text: '支持社区成员自愿救助，不规定谁必须承担' } };
      t.initial.extra.pop();
    } else t.comboHint = '紧急情况、劳动能力、自愿互助';
  }
  if (t.id === 'health' && t.version === '社区医疗互助') {
    t.main.a = '居民自行决定是否加入';
    t.moreClar = { mutualAgreement: '个人自愿加入，由互助成员商定参加条件' };
    t.comboHint = '自愿加入、成员商定参加条件、直接提供医疗';
  }
  if (t.id === 'benefits' && t.version === '只讨论自愿互助组织的救济') {
    t.moreClar = { ...t.moreClar, mutualTerms: '由互助组织和自愿出资者约定救济期限和领取条件' };
    t.comboHint = '救济期限、服务要求、由互助组织和出资者约定';
  }
  if (t.id === 'solidarity' && t.regional) t.a.extra.push('按各地缺粮的严重程度和需要口粮的人数分配');
  return t;
}
function socialStep7(t, x, y) {
  if (t.id === 'trial' && (x === 'a' && y === 'e0' || x === 'u' && y === 'e0')) {
    return question4(2, '补交条件', '一方已经尽力寻找，仍未能按时取得证据。现在补交，还要满足什么条件？', {
      challenge: '必须给另一方核实证据和提出异议的机会',
      effort: '确认先前已尽力就可以补交',
      independent: '由处理争议的人独立核实证据即可',
      consent: '须经另一方同意',
    }, 'lateEvidence');
  }
  if (t.id === 'access' && x === 'e0' && !y) return promptStep(t.a, 1, '基本通行要求', t.a.cue);

  if (t.id === 'automation' && (t.cooperative && x === 'e0' || t.inKind && x === 'e1') && !y) {
    return question4(1, '具体安排', '成员共同商量时，你更愿意优先提出哪种办法？', {
      shorter: '大家一起缩短工作时间',
      retrain: '帮助受影响的成员学新技能或转岗',
      self: '由空出时间的人自行选择其他工作',
      open: '由大家商量，我没有优先方案',
    }, 'preferredWork');
  }
  if (t.id === 'health' && t.version === '社区医疗互助' && x === 'a' && y === 'a') {
    return question4(2, '加入条件', '本人愿意加入医疗互助时，还需要满足哪些条件？', {
      everyone: '所有居民都能加入',
      mutualAgreement: '由互助成员共同商定参加条件',
      contribute: '愿意分担互助费用就能加入',
      local: '只对长期居住者开放',
    }, 'mutualEligibility');
  }
  if (t.id === 'integration' && t.regional && x === 'a' && y === 'b') {
    return question4(2, '多数决定的范围', '用水规则按约定的多数通过后，对各社区有什么约束？', {
      basic: '先保障各社区的基本用水，其余按多数通过的规则分配，各方都须遵守',
      binding: '全部用水按多数通过的规则分配，各方都须遵守',
      members: '只约束同意这项规则的社区',
      advice: '只供参考，仍由各社区自行决定',
    }, 'waterMinimum');
  }
}
Object.assign(cues4, {
  lateEvidence: '另一方核实和提出异议的机会',
  preferredWork: '共同决定时优先考虑的办法',
  mutualEligibility: '谁能加入医疗互助',
  waterMinimum: '基本用水保障和多数决定的范围',
});

function form7(t, h) {
  return supportForm7(socialForm7(application7(economy7(polity7(t, h), h), h)));
}
function step7(t, records, h) {
  if (!records.length || records.length > 2 || Object.hasOwn(general, records.at(-1).value)) return;
  const [x, y] = records.map((r) => r.value);
  const choice = agreementStep7(t, x, y) || crossBorderStep7(t, x, y) || socialStep7(t, x, y);
  if (choice) return choice;
  if (t.inKind) return goodsStep7(t, records);
  const help = supportStep7(t, x, y);
  if (help) return help;
  if (t.id === 'labour' && x === 'b' && inList(y, 'a', 'e0')) {
    return question4(2, '共同经营的收益', '共同经营时，成员之间怎样分配收益，应由谁决定？', {
      members: '由全体成员共同决定分配方案',
      delegates: '由成员选出的代表决定',
      agreement: '按加入时自愿签订的协议执行',
      teams: '各小组自行决定',
    }, 'shareEarnings');
  }
  if (t.landIncome || t.cooperative) return stop84(briefEnd);
  if (t.id === 'ownership' && x === 'directedPrivate') {
    if (y) return stop84(briefEnd);
    return question4(1, '接管条件', '什么情况下，可以直接接管私营企业？', {
      strategic: '只限事先划定的关键行业',
      goals: '国家可以接管关键行业或未完成规定任务的企业',
      crisis: '只在供应中断等紧急情况临时接管',
      order: '由主管机构按需要决定',
      mutual: '须遵守业主事先同意的共同约定',
    }, 'takeover');
  }
  return policyStep7(t, records, h);
}
Object.assign(cues4, {
  takeover: '哪些情况下可以接管企业',
  assignedShifts: '统一安排后，必要岗位能否轮流承担',
  shareEarnings: '共同经营时由谁决定收入分配',
});

function phase(t, records, h, inspect = false) {
  if (t.id === 'participation' && inList(records[1]?.value, 'remoteVoluntary', 'remoteDuty')) {
    return stop84(briefEnd);
  }
  if (t.irrelevant) return stop84(t.irrelevant);
  let s = respondentStep8(t, records) || step7(t, records, h) || step6(t, records, h) ||
    alternative5(t, records, h) || step4(t, records, h);
  if (!s) {
    if (grouped4(t) && records.length >= 2 && records[0].value === 'u') s = specific3(t, records, h);
    else s = phaseOld(t, records, h, true);
  }
  if (s.id === 'u' && records[0]?.symbol === 'M') return { ...s, signal: '' };
  if (!inspect && !s.end && s.signal && !records.at(-1)?.more) {
    return { ...stop84('保留已选的回答。'), offered: s };
  }
  return s;
}
function choices4(s) {
  const out = {};
  s.options.forEach(([value, text], i) => out[letters84[i]] = { value, text });
  for (const [symbol, value] of Object.entries(consoleCodes)) {
    if (s.group && inList(symbol, 'W', 'N')) continue;
    out[symbol] = { value, text: general[value] };
  }
  return out;
}
function alternatives8(c, items) {
  for (const [key, label] of Object.entries(items)) {
    if (Array.isArray(label)) {
      if (c.choices[key]) throw Error(c.ix + ' 选项重复 ' + key);
      c.choices[key] = { value: label[0], text: label[1] };
    } else {
      if (!c.choices[key]) throw Error(c.ix + ' ' + key);
      c.choices[key] = { ...c.choices[key], text: label };
    }
  }
}
function group8(c, keys, mode, notice) {
  c.combo = { keys, mode, notice };
  delete c.choices.N;
  delete c.choices.W;
}
function government8(c, records, h) {
  if (c.ix === 4 && c.q.startsWith('愿意竞选的人少于')) {
    alternatives8(c, { A: '先留空，继续征集候选人并安排补选', C: '空缺到下次正常改选，不另行补选' });
  }
  if (c.ix === 5 && c.q.includes('按现行宪法')) c.q = '法院认为一部法律违宪，议会不同意。你认为谁应有最终决定权？';
  if (c.ix === 5 && c.q === '议会通过的法律与共同认可的基本规则冲突时，谁有最终决定权？') {
    alternatives8(c, { A: '由法院以外的独立审查机构决定', E: ['finalCourt', '由独立的法院裁决'] });
  }
  if (c.ix === 7 && c.q === '中央什么时候可以不经当地同意直接决定？') {
    c.q = '哪些情况允许中央不经当地同意直接决定？';
    alternatives8(c, { A: '出现紧急情况时可暂时接手，事后须交回地方', B: '事情影响其他地区，且各地协商不成' });
    group8(c, 'AB', 'any', '可多选。所选情况中，任何一种单独出现就可以介入。');
  }
  if (c.ix === 7 && c.q === '在你认为中央可以收回决定权的事务上，地方原本能自己立法吗？') {
    c.q = '在这些事务上，地方原本可以自己定基本规则，还是只能制定执行细则？';
    alternatives8(c, {
      A: '地方可以自行制定基本规则',
      B: '地方只能在共同规则内制定执行细则',
      C: '只有一部分事务可以由地方制定基本规则',
    });
  }
  if (c.ix === 9) {
    const body = selectingBody7[answer(h, 'power', 1)];
    if (c.q === '公开招聘市长时，谁应从合格者中作最后选择？') {
      const labels = [];
      if (rep(h) === 'board') labels.push(['selectionCouncil', '由有决定权的市级代表机构表决']);
      if (body && system(h) === 'central') labels.push(['selectionAppointer', '由' + body + '任命']);
      labels.forEach((item, index) => alternatives8(c, { [letters84[3 + index]]: item }));
    }
    if (c.q === '当地居民反对上级提出的市长人选，应当怎样处理？') {
      const appoint = records[1]?.value === 'directAppointer' && body ? body : '上级政府';
      c.q = '按当地约定的程序确认，多数居民反对' + appoint + '提出的市长人选。应当怎样处理？';
      alternatives8(c, {
        A: appoint + '必须另提人选',
        B: appoint + '可按原程序任命，无须另作说明',
        C: appoint + '必须说明理由，可以维持原决定',
        D: '先听证并复核异议，再由' + appoint + '作最终决定',
      });
      if (rep(h) === 'board') {
        alternatives8(c, { E: ['localConsent', '须经市级代表机构同意，未获同意就另提人选'] });
      }
    }
    if (c.q.startsWith('由市民投票选管理小组时，')) {
      alternatives8(c, {
        A: '每区至少一席，其余席位可按人口或得票分配',
        C: '只给部分地区预留席位，不能保证每区都有',
      });
    }
  }
  if (c.ix === 10 && c.q.startsWith('已经连续十年没有新成员')) {
    alternatives8(c, { C: ['openReplacement', '要看其他人是否有实际机会参选，市民能否换人'] });
  }
  if (c.ix === 11 && c.q.includes('系统故障导致选票未送达')) {
    c.q = '选民按时投票，系统故障导致选票未送达。系统恢复后，选民还有义务补投吗？';
    alternatives8(c, {
      A: '已经履行义务，可以自愿补投',
      B: '仍有义务补投',
      C: ['noSecondBallot', '已经履行义务，也不再安排补投'],
    });
  }
  if (c.ix === 13 && c.q.startsWith('无须另行审查时，')) {
    c.q = '无须另行审查时，怎样确定临时措施何时结束？';
    alternatives8(c, {
      A: '预先确定终止日期，到期结束',
      C: '引起紧急情况的原因消失时自动结束',
      D: ['firstExpiry', '预先规定最迟结束日期，紧急情况提前解除时立即结束'],
    });
  }
  if (c.ix === 13 && c.q.startsWith('紧急措施要先获批准')) {
    alternatives8(c, {
      [c.choices.G ? 'H' : 'G']: [
        'imminent',
        '通常要先获批。只有等待会延误紧急救援时，才可先采取必要措施并立即交独立机构审查',
      ],
    });
  }
  if (c.ix === 13 && c.q.startsWith('紧急措施应先经议会批准')) {
    alternatives8(c, {
      F: ['approvedException', '议会事先授权的事项可先执行，但限制人身自由的措施仍须逐次获批'],
      G: ['emergencyException', '通常先经议会批准。只有等待会延误救援时，才可先采取必要措施并立即交议会审查'],
    });
  }
}
function society8(c, records, _h) {
  if (c.ix === 21 && c.q.startsWith('在车站使用人脸识别时') && c.choices.E?.text === '不另设以上限制') {
    alternatives8(c, { E: '无须事先批准，也不限定案件、地点、时段或要求立即删除记录' });
  }
  if (c.ix === 31 && c.q === '同一条公交线路应当怎样经营？') {
    c.q = '只看其中一条公交线路，你希望怎样安排这条线路的经营？';
  }
  if (c.ix === 33 && c.q.includes('这一周能规定最高售价吗')) {
    c.q = c.q.replace('在这一周能规定最高售价吗', '还应当有权规定这一周的最高售价吗');
    alternatives8(c, {
      A: '仍应有权限价，是否实际限价另行决定',
      B: '这时不应有权限价',
      C: '这时只允许提供临时补贴，不允许限价',
    });
  }
  if (c.ix === 34 && c.q.includes('仍须取得所有者同意吗')) {
    alternatives8(c, { C: '没有其他合适地块', D: '经独立审查确认确有公共需要' });
    group8(c, 'CD', 'all', '允许强制征用时，除了足额补偿，还须满足哪些条件？可多选，勾选的条件须同时满足。');
  }
  if (c.ix === 34 && c.q.includes('要求使用者腾地') && records[1]?.text.includes('约定的短期')) {
    c.q = c.q.replace('要求使用者腾地', '要求使用者在约定期限届满前腾地');
  }
  if (c.ix === 41 && c.q.includes('只对超出的部分提高税率')) {
    alternatives8(c, { A: '设一道门槛，仅超出部分用较高税率', C: '设多档税率，各档税率只适用于该档的收入' });
  }
  if (c.ix === 45 && c.q.startsWith('如果亏损只由自愿出资')) {
    c.q = '如果亏损只由自愿出资和放贷的人承担，借款上限应怎样决定？';
    alternatives8(c, { A: '仍由外部规定上限', D: ['lenderPact', '由出资人和放贷人知情后共同约定'] });
  }
  if (c.ix === 49 && c.q.startsWith('不论费用由谁承担')) {
    c.q = '不论费用由谁承担，你希望为老人提供哪些日常照护选择？';
    alternatives8(c, {
      E: '由老人和家人共同选择，不指定照护来源',
      G: ['selfDirection', '由老人本人决定使用哪些服务，必要时可请人协助'],
    });
    group8(c, 'ABCDFG', 'terms', '可以选择多种照护来源，也可同时说明由老人本人决定如何选用。');
  }
  if (c.ix === 55 && c.q === '安排带薪育儿假时，你主张哪些规定？') {
    alternatives8(c, {
      A: '有两名照护者时，各保留一部分假期，其余自行分配',
      D: '只有一名照护者时，由其享有全部假期',
    });
    group8(c, 'ABD', 'terms', '可多选。分别考虑有两名或一名照护者时的安排，以及休假期间的收入。');
  }
  if (c.ix === 71 && c.q === '在你允许删帖的情形下，独立复核应当怎样安排？') {
    c.q = '在你允许删帖的情形下，是否需要由未参与最初决定的人复核？';
  }
  if (c.ix === 73 && c.q.startsWith('安置中心已满，但申请人可以住在亲友家')) {
    alternatives8(c, { A: '无须核实住处，不能以中心已满为由拒绝', C: '核实有住处后，不能再以中心已满为由拒绝' });
  }
  if (c.ix === 74 && c.q.startsWith('父母没有达到居留要求。如果不自动取得')) {
    c.q = '父母没有达到居留要求。孩子在本国出生，可能无法取得任何其他国籍。应当怎样处理？';
    alternatives8(c, { A: '有无国籍的风险就自动入籍，无须等核实结果' });
  }
  if (c.ix === 74 && c.q.startsWith('如果不让孩子自动入籍，他就会没有任何国籍')) {
    c.q = '在本国出生的孩子可能无法取得其他国籍。孩子何时应取得本国国籍？';
    alternatives8(c, { A: '出生时自动入籍，无须等核实结果', C: '确认无法取得其他国籍后自动入籍' });
  }
  if (c.ix === 75 && c.q.startsWith('新迁入的居民可以立即和原有居民一样使用')) {
    c.q = '新迁入的居民应当立即获得和原有居民同等的服务申请资格吗？';
    alternatives8(c, { A: '迁入即有资格，排队和分配规则与原居民相同' });
  }
  if (c.ix === 75 && c.q.startsWith('迁入并告知当地后，可以立即使用')) {
    c.q = '迁入并告知当地后，新居民应当立即取得申请社区服务的资格吗？';
    alternatives8(c, { A: '立即取得资格，按同样的规则等候和使用服务' });
  }
  if (c.ix === 80 && c.q.startsWith('邻国因洪灾断粮，本国有余粮可以调出')) {
    alternatives8(c, { F: ['jointRelief', '先直接调拨一批余粮，再协调多国共同救灾'] });
  }
  if (c.ix === 83 && c.q.startsWith('如果盟国遭到攻击，本国应当事先承诺提供军事援助')) {
    alternatives8(c, { E: ['equipmentRelief', '事先承诺提供装备和非军事救援，是否派兵届时决定'] });
  }
}
function refine8(c, h) {
  if (c.ix === 8 && c.stage === 2 && answer(h, c.id, 1) === 'eitherTrigger') {
    c.scope = '本项目既未达到联署人数，也不属于规定的项目类别，不交居民投票。';
  }
  if (c.ix === 12 && c.stage === 2 && answer(h, c.id, 1) === 'equalQuestions') {
    c.scope = c.scope.replace(/。仅限允许竞选的时间段$/, '');
    c.q = '统一发布资料和组织公开答问的费用，主要应由谁承担？';
    alternatives8(c, { A: '由公共资金承担', B: '由参选各方承担', C: '由公共资金与参选各方共同承担' });
  }
  if (c.ix === 8 && c.q === '重大项目交给居民投票，需要满足哪些条件？') {
    alternatives8(c, { D: ['eitherTrigger', '联署人数达标或项目属于指定类别，满足一项就投票'] });
  }
  if (c.ix === 9 && c.q === '共同管理城市的人应当怎样产生？') {
    const appoint = selectingBody7[answer(h, 'power', 1)];
    if (rep(h) === 'board') alternatives8(c, { F: ['managementCouncil', '由有决定权的市级代表机构选任'] });
    if (appoint && system(h) === 'central') {
      alternatives8(c, {
        [c.choices.F ? 'G' : 'F']: ['managementAppointed', '先考核任职资格，再由' + appoint + '任命'],
      });
    }
  }
  if (c.ix === 11 && c.q === '关于参加这项投票，你希望怎样安排？') {
    alternatives8(c, {
      D: ['remoteVoluntary', '可以到场或远程投票，也可自愿不参加，无须说明理由'],
      E: ['remoteDuty', '有参加义务，可以到场或远程投票，也可以投空白票'],
    });
  }
  if (c.ix === 12 && c.choices.A?.text.startsWith('只允许统一发布')) {
    alternatives8(c, { D: ['equalQuestions', '统一发布资料，给各方同样的公开答问时间，不许付费宣传'] });
  }
  if (c.ix === 80 && c.choices.A?.text.startsWith('只按事先约定的互助办法') && c.stage === 1) {
    alternatives8(c, { C: ['sharedReserve', '即使事先没有约定，也可经社区协商动用部分共同储备'] });
  }
  if (c.ix === 80 && c.choices.A?.text.startsWith('先留足本国近期口粮') && c.stage === 1) {
    alternatives8(c, { C: ['severity', '留足本国近期基本口粮，再综合断粮时间、人数和缺口分配'] });
  }
  if (c.ix === 9 && c.q.includes('代表机构可以在任期内直接撤换市长吗')) {
    alternatives8(c, {
      A: '代表机构可自行决定，无须限定撤换事由',
      C: '代表机构可作最终决定，但须符合事先规定的撤换条件',
    });
  }
  if (c.ix === 9 && c.q.startsWith('由市民投票选管理小组时')) {
    alternatives8(c, { B: '不给任何区保底，可按人口或得票分配' });
  }
  if (c.ix === 10 && c.scope === '沿用刚才选择的负责人产生办法' && c.version === '一人负责') {
    c.scope = '负责人如何产生尚未确定，先只讨论任职时间。';
  }
  if (c.ix === 10 && /定期考核/.test(c.choices.C?.text || '') && !c.stage) {
    alternatives8(c, { B: '不设上限，也不要求定期考核', C: '不设固定上限，但定期考核合格才能留任' });
  }
  if (c.ix === 12 && c.q.startsWith('用于竞选的公共资金有限，给每')) {
    alternatives8(c, { D: ['accessAllowance', '基本额度相同，手语翻译、字幕等无障碍费用按需要另付'] });
  }
  if (c.ix === 13 && c.q.startsWith('紧急措施要先获批准') && c.choices.D?.text.includes('事先授权')) {
    alternatives8(c, {
      [c.choices.H ? 'J' : 'H']: [
        'authorizedAfter',
        '在事先授权范围内可先执行，随后须独立审查。限制人身自由仍须逐次获批',
      ],
    });
  }
  if (c.ix === 40 && c.q === '企业无须保证新岗位时，还应尽哪些责任？') {
    alternatives8(c, { G: ['seekPositions', '事先寻找合适的内部岗位，有空缺就向受影响的员工提出转岗方案'] });
    group8(c, 'ABCG', 'terms', '可同时选择多项责任。');
  }
  if (c.ix === 16 && c.choices.C?.text === '编辑部先决定，事后必须交独立机构复核') {
    alternatives8(c, { D: ['reviewComplaint', '编辑部先决定，收到投诉或有侵权线索时再由独立机构复核'] });
  }
  if (c.ix === 43 && c.scope?.includes('不用货币计量')) {
    if (!c.stage) c.comboHint = '继承范围、财产数量上限、没有私人遗产';
    if (c.q === '后代可以继承哪些财产？') {
      alternatives8(c, { B: '可以继承，但要限制可继承的财产数量', C: '不限制可继承的财产数量' });
    }
  }
  if (c.ix === 43 && c.q.startsWith('允许继承大额财产时，遗产税') && c.choices.G?.text.includes('先谈')) {
    c.q = '关于大额财产继承，你希望怎样处理遗产税或继承范围？';
  }
  if (c.ix === 47 && c.q.startsWith('亲友和互助团体都无力帮助时') && !c.choices.F) {
    alternatives8(c, { F: ['renewEligibility', '定期复核，困难仍在就续发，不要求参加社区服务'] });
  }
  if (c.ix === 55 && c.q === '照护者为照顾新生儿暂时停工，应当享有基本生活保障吗？') {
    c.q = '照护者为照顾新生儿暂时停工，应当专门保障其基本生活吗？';
    alternatives8(c, { A: '应为停工照护的人提供专门保障', B: '按一般生活保障规则处理，不另设专项' });
  }
  if (c.ix === 55 && c.q.startsWith('新生儿只有一名照护者') && c.choices.C?.text === '纳入一般生活救助') {
    alternatives8(c, { B: '不提供专门保障，也无须纳入一般救助', C: '不另设专项，但应纳入一般生活救助' });
  }
  if (c.scope) c.scope = c.scope.replace(/。{2,}/g, '。');
  if (c.ix === 4 && c.q.startsWith('愿意竞选的人少于') && c.scope.includes('这次讨论')) {
    alternatives8(c, { A: '在本次讨论结束前继续征集候选人，另行补选', C: '本次讨论保留空缺，不再补选' });
  }
  if (c.ix === 55 && c.q.startsWith('父母两人的带薪育儿假总天数固定')) {
    c.scope = c.scope.replace(/休假期间只保留部分收入$/, '');
    c.q = '假如由两人照护，新生儿的两名照护者共有固定天数的带薪假，假期应该怎样分配？';
    alternatives8(c, { B: '由两名照护者自行分配' });
  }
  if (c.ix === 29 && c.q.includes('如果两种所有制下的经济效益相同，大型企业应当归谁所有')) {
    c.q = '假如两种所有制下的经济效益相同，大规模生产用的厂房和设备应当归谁所有？';
  }
  if (c.ix === 7 && c.q === '哪些情况允许中央不经当地同意直接决定？') {
    c.q = '中央不经当地同意介入，哪些情况可以作为理由？还要遵守什么程序？';
    alternatives8(c, {
      A: '出现紧急情况，等待会造成严重损害，可暂时接手，事后须交回地方',
      B: '其他地区的基本生活受到严重影响，且各地协商不成，可临时介入',
      C: '不另设条件，按平时的程序即可',
      D: '每次介入都须经过比平时更严格的程序',
      E: ['reviewGrounds', '介入时须说明理由，并接受独立审查'],
    });
    group8(
      c,
      'ABDE',
      'terms',
      'A、B 是介入理由，选两项表示任一理由成立即可。D、E 是程序要求，适用于每次介入。两类都可以多选。',
    );
  }
  if (c.ix === 55 && c.q === '安排带薪育儿假时，你主张哪些规定？') {
    alternatives8(c, {
      B: '按休假前工资的一定比例发放收入',
      E: ['lowIncomeFloor', '设置最低保障，低收入者最多可保留全部工资'],
    });
    group8(c, 'ABDE', 'terms', '可以同时选择假期分配办法和收入保障办法。');
  }
  if (c.ix === 7 && c.q === '在这些事务上，地方原本可以自己定基本规则，还是只能制定执行细则？') {
    c.q = '只看你同意中央收回权限的那些事项，地方原本能自行确定基本规则吗？';
  }
  if (c.ix === 80 && c.q.startsWith('邻国因洪灾断粮，本国有余粮可以调出')) {
    c.q = '另有一批完全归本国支配的余粮。邻国因洪灾断粮，本国应当怎样做？';
  }
  if (c.ix === 76 && c.q === '共同机构按多数票决定跨境河流的用水规则。你赞成怎样分配用水？') {
    c.q = '共同机构准备按多数票分配各国的取水量。你主张怎样决定各国的取水份额？';
    alternatives8(c, { B: '各国自行确定取水量，不共同分配', C: '各国一致同意后才确定份额，各国内部自行分配' });
  }
  if (c.ix === 76 && c.q === '几个国家共同管理一条跨境河流，用水规则应该由谁制定？') {
    c.q = '几个国家共用一条河流。各国能从河里取多少水，应当由谁决定？';
    alternatives8(c, { A: '由各国共同决定取水规则', B: '各国自行决定本国的取水量' });
  }
  if (c.ix === 76 && c.q === '上游取水直接影响下游供水，用水规则应由谁制定？') {
    c.q = '上游取水直接影响下游供水，怎样决定各国可以取多少水？';
    alternatives8(c, {
      A: '由共同机构分配各国的取水量',
      B: '仍由各国分别决定本国的取水量',
      C: '共同约定各国的取水上限，具体用量各国自行决定',
    });
  }
  if (c.q === '这次的选择对你原来的主张有什么影响？') {
    alternatives8(c, {
      B: '我想补充一个通用条件，符合时都按这次的做法处理',
      E: ['sameRule', '两个回答依据同一条原则，只是具体情况不同'],
    });
  }
  return c;
}

meanings3.intervention = ['可多选介入理由和程序要求。', '所选理由有一项成立即可，所选程序都要遵守'];
function finalCard8(c, h) {
  if (c.ix === 13 && c.stage === 2 && c.scope === '限于会限制人身自由的措施') {
    c.q = '紧急措施会限制人身自由。你主张怎样审查？';
    alternatives8(c, {
      A: '每次须事先由另一人批准，可以是同一机构的负责人',
      B: '可先执行，再由其他人审查，无须另找独立机构',
      C: '执行前先听取意见，不要求批准',
      D: '只要事先已获明确授权，就无须逐次报批或复核',
      E: '每次都须事先获得独立于决策者的一方批准',
    });
    const last = Object.keys(c.choices).find((k) => c.choices[k].value === 'authorizedAfter');
    if (last) alternatives8(c, { [last]: '仅在事先明确授权的范围内可以先执行，随后须逐次独立复核' });
  }
  if (c.ix === 55 && c.q === '如果有两名照护者，两人享受保障的总天数固定，应该怎样分配？') {
    c.q = '照顾新生儿期间，保障天数应当怎样安排？';
    alternatives8(c, {
      A: '总天数固定，两名照护者各用一半，不能转让',
      B: '总天数固定，由两名照护者自行分配',
      C: '总天数固定，两人各保留一部分，其余自行分配',
      D: '不设固定的总天数',
      E: '只涉及一名照护者，无须分配',
    });
  }
  if (c.ix === 76 && c.q === '共同制定用水规则时，你主张哪些安排？' && c.choices.B?.text.includes('基本规则')) {
    alternatives8(c, { B: '共同确定各国的取水额度或上限，各国自行制定内部用水细则' });
  }
  if (c.ix === 7 && c.combo?.keys === 'ABDE') {
    c.combo = {
      ...c.combo,
      mode: 'intervention',
      notice: 'A、B 是介入理由，任一项成立即可。D、E 是程序要求，选中的每项都须遵守。可以只回答其中一类。',
    };
  }
  if (c.ix === 7 && waterRule7(h) && c.q.startsWith('只看你同意中央收回权限')) {
    c.q = '只谈事先划定可以收回的节水权限。中央最多可以收回哪一部分？';
    if (answer(h, 'local', 1) === 'e0') {
      alternatives8(c, {
        A: '制定全部地方细则的权力',
        B: '只收回与其他地区用水直接相关的部分',
        C: '可以收回哪些细则的制定权，须由中央和当地逐项约定',
      });
    } else {
      alternatives8(c, {
        A: '制定节水基本规则和执行细则的权力',
        B: '只能收回制定基本规则的权力，具体办法仍由当地规定',
        C: '可以收回哪些权限，须由中央和当地逐项约定',
      });
    }
  }
  if (c.ix === 11 && c.stage && h[c.id]?.[0]?.symbol === 'A' && c.scope.includes('这一次投票')) {
    c.scope = c.scope.replace('这一次投票', '这类投票。上次和下次指相邻的两次投票。');
  }
  if (c.ix === 30 && c.scope === '这里单独判断社区可以怎样做') {
    c.scope = '只讨论社区与生产单位如何确定产量，不预设哪一方有最终决定权。';
  }
  if (c.ix === 43 && c.q === '对于每个人可以继承的财产总额，还应当规定上限吗？') {
    c.q = '先不考虑税款，你主张限制每个人可以继承的财产总额吗？';
  }
  if (c.ix === 55 && c.q.startsWith('假如由两人照护，新生儿的两名照护者')) {
    c.q = '两人共同照顾新生儿，带薪假的总天数固定。两人应当怎样分配假期？';
  }
  if (c.ix === 55 && c.q.startsWith('父母商定把所有假期')) {
    c.q = '两名照护者商定把全部假期给其中一人，可以这样安排吗？';
  }
  if (c.ix === 75 && c.q === '外籍永久居民应当可以申请公共福利吗？') {
    c.q = '外籍永久居民应当可以申请一般公共福利吗？';
    alternatives8(c, { B: '一般公共福利只允许本国公民申请' });
  }
  if (c.ix === 75 && c.q.startsWith('一般福利只向公民开放。')) {
    c.q = '一般公共福利只向本国公民开放。遇到紧急情况，外籍永久居民可以申请救助吗？';
    alternatives8(c, { A: '可以申请，无须等到危及生命', B: '紧急救助也只允许本国公民申请' });
  }
  return c;
}

function settledCard8(c, h) {
  if (c.ix === 75 && c.q === '这项福利只剩一个名额，两人的需要和其他资格相同。应当怎样分配？') {
    c.q = '这项福利只剩一个名额，两人的需要和其他资格相同。这时你会怎样分配？';
    alternatives8(c, { B: '这时破例，让本国公民优先' });
  }
  if (c.ix === 7 && c.q === '中央不经当地同意收回权限，需要满足哪些条件？') {
    c.q = '中央和地方对收回权限有分歧时，你主张怎样处理？';
    alternatives8(c, {
      A: '中央可以不经当地同意收回，但须' + c.choices.A.text,
      B: '中央可以不经当地同意收回，但仅限事先划定的部分事务',
      E: ['consentOnly', '收回权限须经当地同意，影响邻近地区的具体规则可以另行协调'],
    });
    c.combo = { ...c.combo, notice: 'A、B 都允许中央不经当地同意收回权限。同时选择表示两项条件都须满足。' };
  }
  if (c.ix === 7 && answer(h, 'local') === 'b' && answer(h, 'local', 1) === 'e0') {
    if (c.q.startsWith('在节水这件事上，地方可以自己立法')) {
      c.q = '在统一要求下，地方可以通过地方立法来制定节水细则吗？';
      alternatives8(c, { A: '可以就全部细则立法', B: '只能制定执行办法，无权立法', C: '只能就部分细则立法' });
    }
    if (c.stage === 2 && h[c.id]?.[0]?.symbol === 'B') {
      c.q = c.q.replace('收回立法权', '收回制定节水细则的立法权').replace(
        '收回地方的立法权',
        '收回地方制定节水细则的立法权',
      );
      c.scope = c.scope.replace('只问有地方立法权的那些事务。', '只问地方有权立法的那部分细则。');
    }
  }
  if (c.ix === 7 && c.combo?.mode === 'intervention') {
    c.scope = '全国政府常设，各地自行约定地方规则。' + (waterRule7(h) ? c.scope : '') +
      '这里讨论中央是否需要事先授权，以及介入时要遵守的条件。';
    c.q = '中央不必每次都征得当地同意。你希望对中央介入作哪些限制？';
    alternatives8(c, { F: ['checkGrant', '介入前须确认各地已事先授予中央这项权力'] });
    group8(
      c,
      'ABDEF',
      'intervention',
      'A、B 是介入理由，任一项成立即可。D、E、F 是程序和授权要求，选中的每项都须遵守。可以只回答其中一类。',
    );
  }
  if (c.ix === 29 && c.q === '什么情况下，可以直接接管私营企业？') {
    alternatives8(c, {
      B: '关键行业可以接管，其他企业未完成规定任务时也可以接管',
      D: '由事先授权的管理机构按需要决定',
    });
  }
  if (c.ix === 30 && c.q.startsWith('生活必需品短缺时，生产这些商品')) {
    const community = c.q.includes('生产单位');
    const org = community ? '社区' : '政府', unit = community ? '生产单位' : '企业';
    c.q = '生活必需品短缺时，生产这些商品的' + unit + '应当怎样确定产量？';
    alternatives8(c, {
      A: '由' + org + '临时统一安排',
      C: org + '只规定最低产量，超过的部分由' + unit + '自行决定',
      D: ['negotiatedFloor', org + '和' + unit + '共同商定最低产量，超过的部分由' + unit + '自行决定'],
    });
  }
  if (c.ix === 75 && c.q === '一名公民和一名外籍永久居民申请同一项福利。其他条件相同，谁应优先？') {
    c.q = '公民和外籍永久居民都符合申请条件，需求程度相同，居住年限可能不同。你主张怎样排定福利的先后顺序？';
    alternatives8(c, { A: '不按国籍或居住年限排先后', D: '在本国实际居住时间较长的人优先，不区分国籍' });
  }
  return c;
}

function respondentStep8(t, records) {
  if (records.length !== 2 || records[0].value !== 'u') return;
  const option = records[1].value;
  if (t.id === 'press' && inList(option, 'rightToRespond', 'afterPublication')) return stop84(briefEnd);
  if (t.id === 'income' && inList(option, 'accessGoal', 'originGoal')) return stop84(briefEnd);
  if (t.id === 'emergency' && option === 'reviewByOffice') {
    return question4(2, '紧急决定的复核', '同一项紧急措施，由谁决定时可以不再交给其他人审查？', {
      finalAuthority: '由负最终责任的人或机构亲自决定时',
      delegatedAuthority: '由经办人在事先明确的授权范围内决定时',
      communityDecides: '由受影响的人共同决定时',
      publicPanel: '由各方共同选出的临时小组决定时',
    });
  }
}
function respondentCard8(c, h) {
  if (c.ix === 42 && c.stage === 2 && answer(h, c.id, 1) === 'barrierGoal') {
    c.scope = c.scope.split('。')[0] + '。收入差距已经影响居民受教育或就业的机会';
  }
  if (c.stage !== 1 || answer(h, c.id) !== 'u') return c;
  if (c.ix === 13) {
    c.q = '你主张怎样审查紧急措施？';
    const key = c.choices.D ? 'E' : 'D';
    alternatives8(c, { [key]: ['reviewByOffice', '是否另交他人审查，取决于谁有权作出这项决定'] });
  }
  if (c.ix === 14) {
    const text = c.choices.A.text.includes('部门')
      ? '保留部门名称，公开意见要点，删去可能暴露个人身份的细节'
      : '一般具名公开意见要点。公开身份会危及当事人安全时，隐去能识别其身份的细节';
    alternatives8(c, { C: ['protectedSummary', text] });
  }
  if (c.ix === 16) {
    alternatives8(c, {
      D: ['rightToRespond', '涉及严重指控时，须先给当事人回应机会，无须征得同意'],
      E: ['afterPublication', '刊登前无须外部同意。发生争议时，交独立机构事后处理'],
    });
  }
  if (c.ix === 23) {
    const key = c.choices.C ? 'D' : 'C';
    alternatives8(c, {
      [key]: ['safetyRedaction', '原则上公开姓名。有具体人身安全风险时可对外隐去，保留原记录供核查'],
    });
  }
  if (c.ix === 38) {
    alternatives8(c, { D: ['bargainedFloor', '法律规定普遍适用的最低工资，工会和雇主可再商定更高的下限'] });
  }
  if (c.ix === 42) {
    alternatives8(c, {
      D: ['accessGoal', '优先改善教育、医疗等方面的机会，不把收入差距本身当作目标'],
      E: ['barrierGoal', '差距影响居民受教育、就业等机会时，应主动缩小差距'],
      F: ['originGoal', '只缩小因受到不公平待遇而产生的收入差距'],
    });
  }
  if (c.ix === 46) {
    const key = c.choices.C ? 'D' : 'C';
    alternatives8(c, { [key]: ['meansTest', '按实际生活困难提供保障，定期复核，有劳动能力也可申请'] });
  }
  if (c.ix === 65) {
    const fund = c.version === '共同减排' ? '共同基金' : '公共资金';
    alternatives8(c, {
      C: ['additionalCuts', '达到现有标准的费用由企业承担，超出标准的额外减排可由' + fund + '补助'],
    });
  }
  return c;
}

function card84(t, s, records, h) {
  return respondentCard8(settledCard8(finalCard8(refine8(trialCard8(t, s, records, h), h), h), h), h);
}
function trialCard8(t, s, records, h) {
  const c = priorCard8(t, s, records, h);
  if (!c.stage) return c;
  c.choices = { ...c.choices };
  if (c.q === '这次的选择和原来的回答是什么关系？') {
    c.q = '这次的选择对你原来的主张有什么影响？';
    alternatives8(c, {
      A: '这次破例，以后遇到类似情况还要逐次判断',
      B: '今后只要符合这项条件，我都会这样选',
      C: '两题问的是不同的事，我分别判断',
      D: '我想重新考虑原来的主张',
    });
    return c;
  }
  if (c.ix <= 13) government8(c, records, h);
  else society8(c, records, h);
  return c;
}

function priorCard8(t, s, records, h) {
  const c = cardOld(t, s, records, h);
  c.title = topicTitle4(byID[t.id], h);
  if (!c.stage) {
    c.comboHint = choiceHint5(t);
    initial6(t, c);
    actionHints7(t, c);
    if (c.id === 'power') {
      const { A, B, M, U, S } = c.choices;
      c.choices = { A, B, C: { value: 'noCentral', text: '不设常设全国政府' }, M, U, S };
    }
    c.choices.X = { value: 'unsuitable', text: c.id === 'power' ? '前提不适用，可补充' : '前提不适用' };
    return c;
  }
  if (t.specialKey && c.stage === 1 && records[0]?.value === 'a') {
    c.choices[t.specialKey].value = 'directAppointer';
  }
  if (c.stage === 1 && records[0]?.symbol === 'M') c.kind = '其他主张';
  if (c.id === 'power' && records[0]?.value === 'unsuitable') c.kind = '可略过';
  if (s.options) {
    c.choices = choices4(s);
    c.combo = s.group;
    if (s.group) c.kind = s.group.mode === 'topics' ? '选择后续议题' : '补充条件';
    return c;
  }
  if (c.id === 'power' && s.id === 'u') {
    c.choices.B.value = 'splitInstitutions';
    c.choices.C.value = 'unspecifiedMandate';
    delete c.choices.W;
    delete c.choices.N;
  }
  if (c.stage === 2 && s.item.voteKeys) {
    for (const [k, value] of Object.entries(s.item.voteKeys)) c.choices[k].value = value;
  }
  if (t.id === 'court' && s.item.publicVote) c.choices[s.item.publicVote].value = 'publicReview';
  if (t.id === 'referendum' && t.hasAuthority) {
    const authority = c.choices[s.item.decider];
    if (authority) {
      authority.value = 'projectAuthority';
      alternatives8(c, { F: ['executiveProject', '由市长或市政管理小组作最终决定，审批部门只提意见'] });
    }
  }
  if (s.id !== 'u' || !grouped4(t)) return c;
  const [q, keys, changes, mode = 'all'] = sets3[c.id];
  const nextChoices = {};
  for (const key of letters84) {
    const val = c.choices[key];
    let text = changes[key] || val?.text;
    if (c.id === 'federal' && key === 'A' && !hadLaw(h)) text = '经过比中央平时作决定更严格的程序';
    if (c.id === 'service' && key === 'C') text = t.initial.extra[0];
    if (c.id === 'tuition' && t.version === '共同办学' && key === 'A') text = '由社区和学生分担';
    if (!text) continue;
    nextChoices[key] = { text, value: valueMap3[c.id]?.[key] || val?.value || 'option' + key };
  }
  c.q = q;
  if (c.id === 'tuition' && t.version === '共同办学') c.q = '社区共同举办大学时，应当怎样分担学费？';
  c.kind = '补充条件';
  c.combo = { keys, mode };
  for (const key of Object.keys(consoleCodes)) if (!inList(key, 'W', 'N')) nextChoices[key] = c.choices[key];
  c.choices = nextChoices;
  return c;
}
function partial6(c, token) {
  if (!c.combo?.minimum || !token) return false;
  return token.length < c.combo.minimum && [...token].every((k) => c.combo.keys.includes(k));
}
function complete6(c, token) {
  return !!token && !partial6(c, token);
}
function addChoice(h, c, symbol, more) {
  if (partial6(c, symbol)) throw Error(c.combo.notice);
  if (!c.combo || symbol.length === 1 && !c.combo.keys.includes(symbol)) return addOld(h, c, symbol, more);
  if (!symbol || [...symbol].some((x) => !c.combo.keys.includes(x)) || new Set(symbol).size !== symbol.length) {
    throw Error('只能合并可同时勾选的不同条件');
  }
  if (c.stage !== (h[c.id] || []).length) throw Error('重复或跳过了前题 ' + c.id);
  const parts = [...symbol].sort();
  const k = parts.join(''), op = c.combo.mode;
  const value = parts.length === 1 ? c.choices[k].value : valueMap3[c.id]?.[k] || 'conditions';
  const terms = parts.map((p) => c.choices[p].text), values = parts.map((p) => c.choices[p].value);
  const text = parts.length === 1 ? terms[0] : meanings3[op][1] + '（' + terms.join('，') + '）';
  return {
    ...h,
    [c.id]: [...(h[c.id] || []), {
      value,
      text,
      more: !!more && c.canExpand,
      symbol: k,
      operator: op,
      parts,
      terms,
      values,
    }],
  };
}
function peek3(h, c, k) {
  if (!complete6(c, k) || c.stage === 2 || k === 'S') return null;
  const next = addChoice(h, c, k, false), t = resolve(byID[c.id], next), records = next[c.id];
  const s = phase(t, records, next, true);
  if (s.end) return null;
  const preview = card84(t, s, records, next).q;
  if (c.id === 'court' && c.stage === 0 && k === 'A' && !t.temp) {
    const alt = addChoice(h, c, k, true), form = phase(t, alt[c.id], alt, true);
    return {
      type: 'optional',
      name: '议员的产生与法律审查',
      q: card84(t, form, alt[c.id], alt).q,
      plainQuestion: preview,
    };
  }
  if (s.id === 'u') {
    return { type: 'required', name: c.comboHint || '其他主张', q: preview };
  }
  if (!s.signal) return { type: 'required', name: preview, q: preview };
  if (c.id === 'referendum' && c.stage === 1 && records[0].value === 'u') {
    return { type: 'optional', name: '未达到投票条件的项目由谁决定', q: preview };
  }
  const topic = cues4[s.signal] || cue3[s.signal] || topics3[s.signal];
  if (!topic) throw Error('缺少追问标题 ' + s.signal);
  return { type: 'optional', name: topic, q: preview };
}

function possibleKeys3(c) {
  const all = Object.keys(c.choices).filter((k) => complete6(c, k));
  if (!c.combo) return all;
  const keys = [...c.combo.keys];
  for (let n = 1; n < 1 << keys.length; n++) {
    const k = keys.filter((_x, i) => n & 1 << i).join('');
    if (k.length > 1 && complete6(c, k)) all.push(k);
  }
  return all;
}
function answerTo3(h, c, k, more) {
  const p = peek3(h, c, k);
  return [k, !!more && !!p && p.type !== 'required'];
}

const details3 = (h, id, i) => {
  const prev = { ...h, [id]: (h[id] || []).slice(0, i) };
  const t = resolve(byID[id], prev), s = phase(t, prev[id], prev);
  if (s.end) return { why: s.why };
  return { card: card84(t, s, prev[id], prev), prev };
};
export {
  addChoice,
  adjust as revise,
  answerTo3 as selection,
  details3 as questionAt,
  meanings3 as instructions,
  peek3 as preview,
  possibleKeys3 as allowed,
  round84 as submitBatch,
  signature,
  survey as schedule,
  topicTitle4 as titleFor,
  up as topics,
};
