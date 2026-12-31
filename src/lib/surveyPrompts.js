import { probes } from './surveyProbes.js';
import { consentTopics } from '../data/survey/routing.js';
import { previousPrompts } from '../data/survey/previousPrompts.js';
import { isLegacySurvey, usesInquiries } from './surveyBank.js';
import { inquiryPrompt } from './inquiryPrompts.js';
import { startInquiry } from './surveyInquiries.js';
import { clarificationPrompt, startClarification } from './surveyClarification.js';
import { comparesAnswers } from './surveyRelations.js';
import { byCase, byTopic, contextEvidence, currentSubjectRows, decided, evidence, linkedCase, pressureBasis, responses, sideFor } from './surveyEvidence.js';

const prompt = (kind, question, options, scene = '') => ({ kind, question, scene, options });
const uncertainty = { unsure: '我拿不准' };
const open = { open: '我还说不清' };
const changedKinds = new Set(['role', 'effect', 'cost', 'fact']);
const reject = { reject: '我不接受这个前提' };

export function casePrompt(item) {
  if (item.main) return { ...prompt('opening', item.statement, item.options), id: item.id, topic: item.topic, main: true };
  return { ...prompt('opening', '你支持吗？', responses, item.statement), id: item.id, topic: item.topic };
}

export function startRound(survey, topic, challenge) {
  const group = challenge ? evidence(survey, topic, survey.phase === 'initial') : contextEvidence(survey, topic);
  if (!group.rows.length) return null;
  const basis = challenge ? { start: 'critique', refs: group.rows.map(row => row.item.id) } : pressureBasis(survey, group);
  return { topic: topic.id, ...basis, trail: [] };
}

export function roundForKey(survey, key) {
  const [id, kind] = key.split('/');
  const topic = byTopic.get(id);
  if (kind === 'clarify') return startClarification(survey, topic);
  return kind === 'inquiry' ? startInquiry(survey, topic) : startRound(survey, topic, kind === 'critique');
}

function critique(round, survey, topic) {
  const answers = Object.fromEntries(round.refs.map(id => [id, survey.answers[id]]));
  const { direction } = evidence({ answers, version: survey.version, format: survey.format }, topic, false);
  const single = round.refs.length === 1;
  const main = single && byCase.get(round.refs[0]).main;
  const scene = main ? `「${topic.main.statement}」你的初答是「${topic.main.options[answers[round.refs[0]].choice]}」。`
    : direction ? `测试将这些回答概括为「${direction}」。`
    : `测试将${single ? '这个回答' : '这些回答'}归入「${topic.title}」。`;
  return prompt('critique', '你对这项概括有什么意见？', {
    qualify: '漏掉了影响我选择的条件',
    concept: `我对「${direction || topic.title}」的理解不同`,
    inference: main ? '这项选择不能概括我的一般立场' : single ? '这一个例子不能说明我的一般立场' : '这些例子不能说明我的一般立场',
    ...(!single && { different: '这些题谈的是不同的问题' }),
    ...open,
  }, scene);
}

function tradeoff(link, swap) {
  const { scene, question } = swap ? link.swap : link;
  return prompt(swap ? 'swap' : 'conflict', question, {
    a: link.a, b: link.b, ...uncertainty,
    ...(link.authority && !swap && { consent: '双方都无权替当事人决定' }),
    reject: '我不接受这两个选项',
  }, scene);
}

function firstPrompt(round, survey, topic, item, source) {
  const kind = round.start;
  if (kind === 'selfRule') return prompt(kind, '两个社区共用一片牧场，放牧时间发生冲突。谁有权决定使用办法？', {
    consent: '由使用牧场的各方自愿协商，任何一方都不能替其他人决定',
    authority: '交给有约束力的公共机构裁决',
    ...open,
  });
  if (kind === 'critique') return critique(round, survey, topic);
  if (Object.hasOwn(probes, kind)) {
    const probe = probes[kind];
    const { scene, question } = usesInquiries(survey.version) ? probe : probe.previous || probe;
    const context = survey.adaptive && kind === 'mandate'
      ? scene.replace('议会正在修订政府的任期规定。', '当地正在修订政府的任期规定。') : scene;
    return prompt(kind, question, { ...responses, ...reject }, context);
  }
  if (kind === 'parallel' || (kind === 'difference' && !isLegacySurvey(survey.version))) {
    const neither = round.refs.every(id => survey.answers[id].choice === 'no');
    const declined = usesInquiries(survey.version) && neither;
    const consent = consentTopics.has(topic.id) && neither;
    return prompt(kind, declined ? '这两项你都不支持，理由有什么关系？' : '你怎么看这两项判断的关系？', {
      independent: declined ? '各有各的理由，不必归为一条' : '两项可以同时成立，无须统一解释',
      relevant: '我会根据具体条件分别判断',
      explore: '我想看看能否用同一条原则解释',
      exception: '我愿意保留这里的例外',
      incomparable: '这两种考虑对我来说无法比较',
      revise: '重新考虑后，我改变了原来的看法',
      reject: '我不同意这样比较',
      ...(consent && { consent: '我认为应由当事人自己决定' }),
      ...open,
    });
  }
  if (kind === 'difference' || kind === 'unclear') {
    const next = kind === 'difference' ? difference() : uncertaintyPrompt();
    if (kind === 'unclear' && item === topic.cases[0] && !round.legacyFact) {
      next.options.facts = '还缺少关键信息，我想补充条件后再判断';
    }
    if (consentTopics.has(topic.id)) {
      next.options.consent = '我质疑的是政府有权替当事人决定这件事';
    }
    return next;
  }
  if (kind === 'conflict') return tradeoff(linkedCase(round), false);
  if (kind === 'scope') return scope();
  if (kind === 'role') return changedCase('role', topic.role, topic.action);
  const stress = topic.stress[sideFor(item, source)];
  return prompt('reason', '你当时更看重哪一点？', {
    outcome: stress.effect, principle: stress.principle, both: '这两个理由都重要',
    ...(stress.alternative && { alternative: stress.alternative.reason }),
    ...(stress.technical && { technical: stress.technical.reason }),
    neither: '我有别的理由', ...open,
  });
}

function difference(condition) {
  return prompt('difference', condition ? '这次的选择和原来不同，主要是为什么？' : '你怎么看这两次选择？', {
    ...(condition ? { condition } : { relevant: '具体情况有别，我用的是同一条原则' }),
    explore: '我想试着找一条共同的准则',
    exception: '我愿意分别判断，保留这里的例外',
    ...(!condition && { incomparable: '这两种考虑对我来说无法比较' }),
    revise: '重新考虑后，我改变了原来的看法',
    reject: condition ? '我认为这两次选择不能直接比较' : '我不同意这样比较',
    ...open,
  });
}

const uncertaintyPrompt = () => prompt('unclear', '哪一点让你犹豫？', {
  facts: '还缺少会影响选择的事实',
  plural: '两边的理由我都不愿放弃',
  reject: '题目没有给我合适的选项，先到这里',
  undecided: '我现有的原则还不足以判断这件事',
  ...open,
});

const scope = () => prompt('scope', '你认为刚才的判断适用于哪些情况？', {
  personal: '只代表我对这件事的看法',
  permission: '条件相同时，我也能接受其他做法',
  required: '只要条件相同，就应按同一原则处理',
  ...open,
});

const comparison = chosen => prompt('comparison', chosen ? '刚才做选择时，你怎样权衡这两种考虑？' : '这两种考虑可以比较吗？', {
  stronger: chosen ? '在这个情境里，有一方更重要' : '我可以判断哪一方更重要',
  equal: chosen ? '两者同样重要，这次我只好选一个' : '可以比较，两者同样重要',
  incomparable: '对我来说，两者无法比较',
  explore: '我想试着找一条共同的准则',
  ...open,
});

const authorityComparison = () => prompt('comparison', '决定权和具体做法，哪一点对你的选择影响更大？', {
  decision: '谁有权决定更重要',
  policy: '这次的具体做法更重要',
  equal: '谁有权决定和具体怎么做，对我同样重要',
  incomparable: '我无法比较两者的重要性',
  explore: '我想试着找一条共同的准则',
  ...open,
});

const shared = (context, revisit) => prompt('shared', revisit ? '换了身份后，这条准则还能解释你的取舍吗？' : '这条准则能解释你的取舍吗？', {
  guides: '能，我也愿意用它判断其他情形',
  explains: '只能解释这一次的选择',
  independent: '两种理由各自成立，无须统一',
  reject: '这条准则不足以解释我的取舍',
  ...open,
}, context.common);

const criteriaKeys = ['first', 'second', 'factor', 'additional'];
function boundary(context) {
  const criteria = context.criteria.map((criterion, i) => [criteriaKeys[i], criterion]);
  return prompt('boundary', '哪一点最影响你的判断？', {
    ...Object.fromEntries(criteria),
    different: '还有其他条件，我暂时说不清',
    keep: '保留原来的回答，先到这里',
  });
}

function comparisonConditions(topic, refs, version) {
  if (!topic.caseCriteria || isLegacySurvey(version)) return boundary(topic);
  const extra = topic.caseCriteria.filter(rule => refs.some(id => rule.anyOf.includes(id)));
  return boundary({ criteria: [...topic.criteria, ...extra.map(rule => rule.text)] });
}

function missingCondition(topic, item, source, previous, context) {
  if (previous?.kind !== 'cost' || !decided(source)) return boundary(context);
  const stress = topic.stress[sideFor(item, source)];
  const [impact, avoid] = stress.costCriteria || ['这种后果有多严重', '能否用其他办法减轻这种后果'];
  return prompt('boundary', '你还需要了解什么？', { impact, avoid, ...boundary(context).options }, stress.cost);
}

const changedCase = (kind, scene, action) => prompt(kind, `现在，你支持「${action}」吗？`, {
  ...responses, ...(kind === 'fact' && { different: '我还需要别的信息' }), ...reject,
}, scene);

function missingFact(topic) {
  const options = Object.fromEntries(Object.entries(topic.missing).map(([key, [label]]) => [key, label]));
  return prompt('missing', '你最想先弄清哪件事？', { ...options, different: '我想了解其他情况', ...open });
}

const authority = () => prompt('authority', '你更看重谁有决定权，还是这次的具体做法？', {
  right: '即使结果不合我意，我也认可这一方的决定权',
  outcome: '我只赞成这次的具体做法',
  plural: '两方面都影响了我的选择',
  ...open,
});

const waterUse = {
  criteria: ['下游还有没有其他饮用水源', '上游愿不愿在缺水时减少取水'],
  common: '各村可以自行协商用水，但要先保证上下游居民都有足够的饮用水。',
};

function promptTopic(version, id) {
  const topic = byTopic.get(id);
  const previous = isLegacySurvey(version) && previousPrompts[id];
  if (!previous) return topic;
  if (!previous.cost) return { ...topic, ...previous };
  return { ...topic, stress: { ...topic.stress, a: { ...topic.stress.a, ...previous } } };
}

export function statedCondition(version, row) {
  return !isLegacySurvey(version) && comparesAnswers(row.kind) && row.choice === 'relevant' && Boolean(row.note);
}

function nextPrompt(round, survey) {
  const { trail, refs } = round;
  const topic = promptTopic(survey.version, round.topic);
  const item = byCase.get(refs[0]);
  const source = item && survey.answers[item.id];
  const last = trail.at(-1);
  if (!last) return firstPrompt(round, survey, topic, item, source);
  const { kind, choice } = last;
  if (choice === 'skip' || choice === 'own' || statedCondition(survey.version, last)) return null;
  const link = linkedCase(round);
  const probe = probes[round.start];
  const context = trail.some(row => row.kind === 'cooperation') ? waterUse : link || probe || topic;
  if (kind === 'critique') return choice === 'qualify' ? boundary(topic) : null;
  if (choice === 'consent') {
    return prompt('association', '其他公共事务也遇到分歧时，你倾向哪种安排？', {
      voluntary: '用自愿加入、可以退出的自治组织取代政府',
      limited: '保留政府，但限制它能决定的事项',
      delegates: '由当事人选出代表共同决定，当事人可以随时撤换代表',
      specific: '只是这件事应由当事人协商',
      ...open,
    });
  }
  if (kind === 'association' && choice === 'voluntary') {
    return prompt('cooperation', '你仍主张只靠自愿协商来解决吗？', { ...responses, ...reject },
      '几个村庄共用一条河。上游村庄拒绝加入用水协议，继续取水会让下游村庄的饮用水不足。');
  }
  if (round.start === 'selfRule' && kind === 'cooperation' && choice === 'no') {
    return prompt('waterAuthority', '解决这次饮水危机之后，你希望怎样安排村庄之间的公共事务？', {
      temporary: '只在紧急时采取必要措施，平时仍由各村自愿合作，不设常设政府',
      permanent: '保留有权作出约束性决定的常设政府',
      different: '另有安排',
      ...open,
    });
  }
  if ((kind === 'cooperation' && choice === 'yes') || (kind === 'waterAuthority' && choice === 'temporary')) {
    return prompt('production', '你更愿意长期采用哪种安排？', {
      commons: '生产资料共有，生活物资按需要分配，取消工资制',
      private: '以私人产权和自愿雇佣为基础，通过市场交易分配物资',
      diverse: '各个组织自行决定，我没有统一的偏好',
      reject: '我主张另一种安排',
      ...open,
    }, '几个村庄自愿联合起来，共同安排生产和分配。');
  }
  if (kind === 'resistance' && choice === 'yes') {
    return prompt('motive', '你为什么仍然选择非暴力抵抗？', {
      nonviolence: '即使用武力更可能阻止强迁，我也认为抵抗必须坚持非暴力',
      risk: '我担心使用武力会招致更严重的报复',
      personal: '我只对这次的情形作判断',
      neitherMotive: '我有其他理由',
      ...open,
    });
  }
  if (Object.hasOwn(probes, kind) && decided(last)) {
    const previous = survey.answers[refs[probe.compare || 0]];
    if (probe.condition && choice !== previous.choice) return difference(probe.condition);
    return scope();
  }
  if (choice === 'explore') return shared(context, trail.some(row => row.kind === 'shared'));
  if (choice === 'neither') return { ...boundary(context), question: '你考虑的是哪一点？也可以写下自己的理由。' };
  if (choice === 'relevant') return comparisonConditions(context, refs, survey.version);
  if (choice === 'plural') return kind === 'authority' ? authorityComparison() : comparison(false);
  if (choice === 'facts') {
    if (context === waterUse) return boundary(waterUse);
    if (round.start !== 'unclear' || item !== topic.cases[0]) return missingCondition(topic, item, source, trail.at(-2), context);
    if (round.legacyFact) return changedCase('fact', topic.fact, topic.action);
    return missingFact(topic);
  }
  if (kind === 'missing' && Object.hasOwn(topic.missing, choice)) {
    return changedCase('fact', topic.missing[choice][1], topic.action);
  }
  if (kind === 'reason' && ['alternative', 'technical'].includes(choice)) {
    return changedCase('effect', topic.stress[sideFor(item, source)][choice].change, topic.action);
  }
  if (kind === 'reason' && ['outcome', 'principle', 'both'].includes(choice)) {
    const stress = topic.stress[sideFor(item, source)];
    if (choice === 'outcome') return changedCase('effect', stress.change, topic.action);
    return { ...changedCase('cost', stress.cost, topic.action), condition: stress.costCondition };
  }
  if (['conflict', 'swap'].includes(kind) && ['a', 'b'].includes(choice)) {
    if (link.swap && kind === 'conflict') return tradeoff(link, true);
    if (kind === 'swap' && choice !== trail[0].choice) return difference(link.swap.condition);
    return link.authority ? authority() : comparison(true);
  }
  if (changedKinds.has(kind) && decided(last)) {
    if (!decided(source)) return scope();
    if (choice !== source.choice) return difference(choice === 'yes'
      ? '判断的原则没变，在新情况下我愿意支持' : '判断的原则没变，但在新情况下我不支持');
    if (kind === 'effect') return prompt('remaining', '即使没有预期的好处，你还看重什么？', {
      rule: topic.stress[sideFor(item, source)].principle, other: '还有别的实际好处', otherRule: '我还有其他原则上的考虑', ...open,
    });
    return scope();
  }
  if (choice === 'unsure' && kind !== 'fact') return uncertaintyPrompt();
  if (choice === 'guides' && round.start === 'difference' && trail[0].choice === 'explore' && item === topic.cases[0] && !trail.some(row => row.kind === 'role')) {
    return changedCase('role', topic.role, topic.action);
  }
  return null;
}

export function promptAt(round, survey) {
  if (round.start === 'clarify') {
    const next = clarificationPrompt(round, survey);
    if (!next) return null;
    const choices = [survey.answers[round.refs[0]].choice, ...round.trail.map(row => row.choice)];
    const id = [round.topic, round.start, next.kind, ...choices].join(':');
    return { ...next, topic: round.topic, id, scene: '' };
  }
  const next = round.start === 'inquiry' ? inquiryPrompt(round, survey) : nextPrompt(round, survey);
  if (!next) return null;
  const last = round.trail.at(-1);
  if (last?.note && next.kind === 'shared') {
    next.stopLabel = '保留我的说法，先到这里';
    next.question = '除了你刚才写的理由，这条准则也能解释你的取舍吗？';
  }
  if (last?.note && ['unclear', 'missing', 'comparison'].includes(next.kind)) {
    next.stopLabel = '保留说明，先到这里';
    if (next.kind === 'unclear') next.question = '还想补充哪一点？';
  }
  if (next.kind === 'boundary' && currentSubjectRows(round.trail).some(row => row.note)) {
    next.question = '可以直接保留原话，也可以选一项标明重点或补充条件。';
    delete next.options.keep;
    next.options = { keep: '保留刚才写的理由，先到这里', ...next.options };
  }
  const id = `${round.topic}:${round.start}:${round.trail.length}:${next.kind}`;
  if (round.start !== 'inquiry') return { ...next, topic: round.topic, id };
  const source = round.refs.map(ref => ref + '=' + survey.answers[ref].choice);
  const path = [...source, ...round.trail.map(row => row.choice)].join('/');
  return { ...next, topic: round.topic, id: id + ':' + path };
}

export function roundPrompt(round, survey) {
  const next = promptAt(round, survey);
  if (next?.kind === 'association' && Object.values(survey.rounds).some(other =>
    other.topic !== round.topic && other.trail.some(row => row.kind === 'association'))) return null;
  return next;
}
