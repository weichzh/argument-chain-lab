const sides = new Set(['a', 'b']);

function compileTopic({ contexts, openingOrder, ...topic }) {
  const names = new Set();
  const items = new Map();
  for (const { title, cases, legacyTitle, detail } of contexts) {
    if (!title?.trim() || names.has(title) || !cases.length) throw Error(topic.id + ' 的情境为空或重复 ' + title);
    if (legacyTitle !== undefined && !legacyTitle?.trim()) throw Error(topic.id + ' 的原情境名称为空');
    if (detail !== undefined && (detail !== true || cases.length !== 1)) throw Error(topic.id + ' 的细节题须单独列出');
    names.add(title);
    for (const item of cases) {
      const [id, number] = String(item.id).split('.');
      const index = Number(number) - 1;
      if (id !== topic.id || !Number.isSafeInteger(index) || index < 0 || item.id !== id + '.' + (index + 1)) {
        throw Error(topic.id + ' 的题号无效 ' + item.id);
      }
      if (items.has(index)) throw Error('题号重复 ' + item.id);
      if (!sides.has(item.side)) throw Error(item.id + ' 的方向无效');
      if (detail && index < 2) throw Error(item.id + ' 的初答起始题须能表达议题倾向');
      items.set(index, { ...item, context: title, legacyContext: legacyTitle || title, detail: Boolean(detail), topic: topic.id, index });
    }
  }
  for (const first of [0, 2, 4]) {
    const left = items.get(first);
    const right = items.get(first + 1);
    if (!left || !right || left.side === right.side) {
      throw Error(topic.id + ' 的初答题 ' + (first + 1) + '、' + (first + 2) + ' 应成对且方向相反');
    }
  }
  const fact = topic.fact ?? topic.missing?.fact1?.[1];
  const cases = [...items.values()].sort((a, b) => a.index - b.index);
  const previousOpening = cases.slice(0, 6).map(item => {
    if (!item.detail) return item;
    const alternate = cases.find(row => row.index >= 6 && !row.since && !row.detail && row.side === item.side);
    if (!alternate) throw Error(item.id + ' 缺少可供初答使用的同方向主张');
    return alternate;
  });
  if (openingOrder !== undefined && !Array.isArray(openingOrder)) throw Error(topic.id + ' 的初答顺序必须为题号列表');
  const openingCases = openingOrder ? openingOrder.map(id => cases.find(item => item.id === id)) : previousOpening;
  if (openingOrder && (openingCases.length !== 6 || new Set(openingCases).size !== 6
    || openingCases[0] !== cases[0] || openingCases.some((item, i) => !item || item.detail || item.side !== cases[i].side))) {
    throw Error(topic.id + ' 的初答顺序须列出六道不同的同方向主张并保留起始题');
  }
  return { ...topic, fact, cases, openingCases, previousOpening };
}

export function compileSurveyCatalog(definitions) {
  const topics = definitions.map(compileTopic);
  const byTopic = new Map();
  const byCase = new Map();
  for (const topic of topics) {
    if (byTopic.has(topic.id)) throw Error('议题重复 ' + topic.id);
    byTopic.set(topic.id, topic);
    for (const item of topic.cases) byCase.set(item.id, item);
  }
  const indices = [...new Set([...byCase.values()].map(item => item.index))].sort((a, b) => a - b);
  const cases = indices.flatMap(index => {
    const offset = (index * 5) % topics.length;
    return topics.map((_, i) => byCase.get(topics[(i + offset) % topics.length].id + '.' + (index + 1))).filter(Boolean);
  });
  return { topics, byTopic, cases, byCase };
}
