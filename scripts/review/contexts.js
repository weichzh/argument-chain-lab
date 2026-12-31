import contexts from '../../tests/fixtures/adaptive-contexts.json' with { type: 'json' };
import { addChoice, allowed, questionAt } from '../../src/lib/adaptive/engine.js';

export const examples = new Map();
for (const [prior, ids] of contexts) {
  let history = {};
  for (const [id, answers] of Object.entries(prior)) {
    for (const [stage, token] of answers.entries()) {
      const { card } = questionAt(history, id, stage);
      const key = token.replace(/\+$/, '');
      if (!allowed(card).includes(key)) throw Error('无效的前置选择 ' + id + ' ' + token);
      history = addChoice(history, card, key, token.endsWith('+'));
    }
  }
  for (const id of ids) {
    if (!examples.has(id)) examples.set(id, []);
    examples.get(id).push(history);
  }
}
