import { byCase, byTopic, isDirect } from './surveyBank.js';

export const clarificationKey = id => id + '/clarify';
export const clarificationKinds = {
  clarify: '初答的含义', leaning: '倾向的做法', factor: '考虑的条件',
  specific: '具体情况下的选择', specificView: '这种情况下的其他主张', relation: '两次选择的关系',
};

export function startClarification(survey, topic) {
  if (!isDirect(survey) || !survey.answers[topic.main.id]) return null;
  return { topic: topic.id, start: 'clarify', refs: [topic.main.id], trail: [] };
}

function otherViews(item) {
  return Object.fromEntries(item.alternatives.map((text, i) => ['alternative' + (i + 1), text]));
}

const neitherSide = { indifferent: '两种都可以，我没有偏好', neither: '两种都不赞成' };

function clarify(item) {
  return {
    kind: 'clarify', question: '哪种说法更接近你的想法？',
    options: {
      ...otherViews(item),
      depends: '要分情况决定', leaning: '偏向其中一种，但有保留',
      ...neitherSide,
      missing: '还缺少判断所需的信息', undecided: '我还没想好',
    },
  };
}

function factor(item, missing) {
  const conditions = item.conditions.map(({ factor }, i) => ['factor' + (i + 1), factor]);
  return {
    kind: 'factor', question: missing ? '你想先了解哪一点？' : '你主要看哪一点？',
    options: { ...Object.fromEntries(conditions), open: '暂时说不清' },
  };
}

function specific(item, index) {
  const { unsure, ...choices } = item.options;
  return {
    kind: 'specific', question: item.conditions[index].question,
    options: { ...choices, different: '我有其他想法', unsure },
  };
}

export function clarificationPrompt(round, survey) {
  const item = survey.adaptiveItems?.get(round.topic) || byTopic.get(round.topic).main;
  const { choice } = survey.answers[item.id];
  const last = round.trail.at(-1);
  if (!last) return choice === 'unsure' ? clarify(item) : specific(item, 0);
  if (last.kind === 'clarify') {
    if (last.choice === 'leaning') return { kind: 'leaning', question: '你比较倾向哪一种？', options: item.options };
    if (['depends', 'missing'].includes(last.choice)) return factor(item, last.choice === 'missing');
  }
  if (last.kind === 'factor' && ['factor1', 'factor2'].includes(last.choice)) {
    return specific(item, last.choice === 'factor1' ? 0 : 1);
  }
  if (last.kind === 'specific' && last.choice === 'different') {
    return {
      kind: 'specificView', question: '在这种情况下，哪种说法更接近你的想法？',
      options: { ...otherViews(item), ...neitherSide },
    };
  }
  const changed = last.kind === 'specific' && ['a', 'b'].includes(last.choice) && last.choice !== choice;
  const other = last.kind === 'specificView' && !['own', 'skip'].includes(last.choice);
  if (choice !== 'unsure' && (changed || other)) {
    return {
      kind: 'relation', question: '你怎么看这次选择和初答的关系？',
      options: {
        exception: '通常按初答，这次是例外', depends: '我的选择随条件而定',
        separate: '两道题应分开判断', revise: '我想重新考虑初答', open: '还说不清',
      },
    };
  }
  return null;
}

export function pendingClarifications(survey) {
  if (!isDirect(survey)) return [];
  const unsure = [];
  const others = [];
  for (const id of survey.initialIds) {
    const key = clarificationKey(byCase.get(id).topic);
    const round = survey.rounds[key];
    if (round && !clarificationPrompt(round, survey)) continue;
    const keys = survey.answers[id].choice === 'unsure' ? unsure : others;
    keys.push(key);
  }
  return [...unsure, ...others];
}

const labels = {
  depends: '分情况', leaning: '有所倾向', indifferent: '没有偏好', neither: '都不赞成',
  missing: '缺少信息', undecided: '还没想好', own: '本人说明',
  exception: '保留例外', separate: '分别判断', revise: '考虑修改', open: '还说不清',
};

export function clarificationFinding(main, trail) {
  const first = trail[0];
  if (!first) return null;
  const last = trail.at(-1);
  const confirmed = first.kind === 'specific' && first.choice === main.choice && !first.note;
  const conditional = first.kind === 'specific' && ['a', 'b', 'different'].includes(first.choice) && first.choice !== main.choice;
  const alternative = first.choice.startsWith('alternative');
  const leaning = last.kind === 'leaning' && ['a', 'b'].includes(last.choice);
  const relation = last.kind === 'relation' && labels[last.choice];
  const short = first.kind === 'clarify' ? labels[first.choice] || '另有主张'
    : conditional ? relation || '两次选择不同' : null;
  const label = alternative ? first.options[first.choice] : leaning ? '偏向「' + last.options[last.choice] + '」' : short;
  return { label, short, confirmed, conditional, revised: last.choice === 'revise' };
}
