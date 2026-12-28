const sides = new Set(['a', 'b']);

function compileTopic({ contexts, ...topic }) {
  const names = new Set();
  const items = new Map();
  for (const { title, cases } of contexts) {
    if (!title?.trim() || names.has(title) || !cases.length) throw Error(topic.id + ' 的情境为空或重复 ' + title);
    names.add(title);
    for (const item of cases) {
      const [id, number] = String(item.id).split('.');
      const index = Number(number) - 1;
      if (id !== topic.id || !Number.isSafeInteger(index) || index < 0 || item.id !== id + '.' + (index + 1)) {
        throw Error(topic.id + ' 的题号无效 ' + item.id);
      }
      if (items.has(index)) throw Error('题号重复 ' + item.id);
      if (!sides.has(item.side)) throw Error(item.id + ' 的方向无效');
      items.set(index, { ...item, context: title, topic: topic.id, index });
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
  return { ...topic, fact, cases: [...items.values()].sort((a, b) => a.index - b.index) };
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
