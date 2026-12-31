function selectedCheck(topic, kind, prompt) {
  if (!prompt || !Object.hasOwn(prompt.options, prompt.choice)) return [];
  return [{ kind, topic, situation: '', question: prompt.question, choice: prompt.choice,
    label: prompt.options[prompt.choice], note: '' }];
}

export function topicExport(rows, score, id) {
  const records = rows.filter(({ card }) => card.id === id);
  if (!records.length) return null;
  const topic = records[0].card.title;
  const answers = records.map(({ card, answer, note }) => ({
    kind: card.stage === 0 ? 'opening' : 'followup',
    topic,
    situation: [card.scope.replace('已选择不接受任何强制征税', '假设不征收任何强制性税款'), card.caption]
      .filter(Boolean).join('\n'),
    question: card.q,
    choice: answer.symbol,
    label: answer.text,
    note,
  }));
  const source = score.sources.find(item => item.id === id);
  const endorsement = source?.endorsement;
  answers.push(...selectedCheck(topic, 'position', source?.position));
  if (endorsement?.accepted) {
    answers.push({ kind: 'endorsement', topic, situation: '', question: endorsement.question,
      choice: 'accepted', label: endorsement.text, note: '' });
  }
  answers.push(...selectedCheck(topic, 'check', source?.check));
  return { schema: 'stance-interview-topic', version: 3, topic, answers };
}
