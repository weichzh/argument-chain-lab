import { byTopic } from '../surveyBank.js';
import { download } from '../reportDownload.js';
import { replies } from './ballot.js';

export function topicExport(rows, id) {
  const records = rows.filter(row => row.id === id);
  if (!records.length) return null;
  const topic = byTopic.get(id).title;
  const answers = records.map(({ scene, statement, reply, note }, index) => ({
    kind: index === 0 ? 'opening' : 'followup',
    topic, situation: scene || '', question: statement, choice: reply, label: replies[reply], note,
  }));
  return { schema: 'stance-interview-topic', version: 4, topic, answers };
}

export function downloadTopic(rows, id) {
  download('political-topic-' + id + '.json', topicExport(rows, id));
}
