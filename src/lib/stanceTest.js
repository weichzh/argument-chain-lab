import { dilemmas, originalCases, stanceCases } from '../data/stanceCases.js';
import { planRounds } from './stanceAgenda.js';
import { legacyFollowUp, legacyPlan } from './stanceLegacy.js';
import { choicesFor, followUp } from './stancePrompts.js';

export { planRounds };
export const STANCE_VERSION = 2;
export const NOTE_LIMIT = 1000;
export const openingCount = Object.keys(stanceCases).length;
export const newStanceTest = () => ({ version: STANCE_VERSION, answers: [], cursor: 0 });

const openingQuestion = (policyId, version) => {
  const item = version === 1 ? originalCases[policyId] : stanceCases[policyId];
  return {
    key: `opening/${policyId}`, kind: 'opening', policyIds: [policyId], version,
    topic: item.topic, situation: item.situation, question: item.question, options: choicesFor(item),
  };
};

const roundsFor = (entries, test) => test.version === 1 ? legacyPlan(entries) : planRounds(entries, test.extra);

const nextOpening = entries => {
  const seen = new Set(entries.map(entry => entry.policyIds[0]));
  const last = entries.at(-1);
  const pair = dilemmas.find(item => item.policies.includes(last?.policyIds[0]));
  if (pair && last.choice === pair.tension[pair.policies.indexOf(last.policyIds[0])]) {
    const next = pair.policies.find(id => !seen.has(id));
    if (next) return next;
  }
  return [0, 1].flatMap(index => dilemmas.map(item => item.policies[index])).find(id => !seen.has(id));
};

const roundQuestion = (round, trail, number, roundCount) => {
  const version = round.sources[0].version;
  const next = version === 1 ? legacyFollowUp(round, trail) : followUp(round, trail);
  if (!next) return null;
  const { type, item, policyIds, contrast } = round;
  return {
    ...next, version, key: [type, ...policyIds, next.kind].join('/'),
    topic: item.topic, policyIds, type, round: number, roundCount, values: item.values,
    ...(contrast && { target: contrast.testId }),
  };
};

const answerLabel = (question, answer) => {
  if (answer.choice === 'skip') return question.kind === 'opening' ? '跳过' : '这件事先到这里';
  if (answer.choice === 'own' && answer.note.trim()) return '用自己的话回答';
  return question.options.find(option => option.id === answer.choice)?.label;
};

const record = (question, answer) => {
  if (!question || question.key !== answer?.key || typeof answer.note !== 'string' || answer.note.length > NOTE_LIMIT) return null;
  const label = answerLabel(question, answer);
  if (!label || answer.choice === 'skip' && answer.note) return null;
  return { ...question, choice: answer.choice, note: answer.note, label };
};

function readOpenings(answers, version) {
  const entries = [];
  for (const answer of answers.slice(0, openingCount)) {
    const policyId = typeof answer?.key === 'string' && answer.key.split('/')[1];
    if (!Object.hasOwn(stanceCases, policyId) || entries.some(entry => entry.key === answer.key)) break;
    const entry = record(openingQuestion(policyId, version), answer);
    if (!entry) break;
    entries.push(entry);
  }
  return entries;
}

export function readStanceTest(test) {
  const { answers, cursor, version } = test;
  const entries = readOpenings(answers, version);
  const rounds = entries.length === openingCount ? roundsFor(entries, test) : [];
  let next = entries.length < openingCount ? openingQuestion(nextOpening(entries), version) : null;
  for (const [index, round] of rounds.entries()) {
    const trail = [];
    let question = roundQuestion(round, trail, index + 1, rounds.length);
    while (question) {
      const entry = record(question, answers[entries.length]);
      if (!entry) {
        next ??= question;
        break;
      }
      entries.push(entry);
      trail.push(entry);
      question = roundQuestion(round, trail, index + 1, rounds.length);
    }
  }
  const current = entries[cursor] || next;
  const sources = current?.round ? entries.slice(0, cursor).filter(entry =>
    (entry.kind === 'opening' && current.policyIds.includes(entry.policyIds[0])) || entry.round === current.round
  ) : [];
  const previousCursor = current?.round && cursor === entries.length
    ? entries.findLastIndex(entry => !entry.round || entry.round <= current.round) : cursor - 1;
  return { entries, current, next, sources, previousCursor };
}

const savedAnswer = ({ key, choice, note }) => ({ key, choice, note });

export function restoreStanceTest(value) {
  if (![1, STANCE_VERSION].includes(value?.version) || !Array.isArray(value.answers)) return null;
  const extra = value.version === STANCE_VERSION && Array.isArray(value.extra)
    ? [...new Set(value.extra.filter(id => typeof id === 'string' && Object.hasOwn(stanceCases, id)))] : [];
  const { entries } = readStanceTest({ ...value, extra });
  const cursor = Number.isInteger(value.cursor) ? Math.max(0, Math.min(entries.length, value.cursor)) : entries.length;
  return { version: value.version, answers: entries.map(savedAnswer), cursor, ...(extra.length && { extra }) };
}

function replaceOpening(entries, cursor, replacement, test) {
  const openings = entries.slice(0, openingCount);
  openings[cursor] = replacement;
  if (openings.length < openingCount) return openings;
  const remaining = entries.slice(openingCount).filter(entry => !entry.policyIds.includes(replacement.policyIds[0]));
  return openings.concat(roundsFor(openings, test).flatMap(round =>
    remaining.filter(entry => entry.type === round.type && entry.policyIds[0] === round.policyIds[0])
  ));
}

export function answerStance(test, answer) {
  const { current, entries, next } = readStanceTest(test);
  const replacement = record(current, answer);
  if (!replacement) return test;
  const { cursor } = test;
  const existing = entries[cursor];
  const noteControlsBranch = answer.choice === 'own' || (test.version !== 1 && (
    ['opening', 'cost', 'distribution'].includes(current.kind) || ['neither', 'qualify'].includes(answer.choice)
  ));
  if (existing?.choice === answer.choice && (!noteControlsBranch || existing.note === answer.note)) {
    const answers = test.answers.with(cursor, savedAnswer(replacement));
    const pendingBeforeSaved = next?.round < entries[cursor + 1]?.round;
    return { ...test, answers, cursor: pendingBeforeSaved || existing.note !== answer.note ? answers.length : cursor + 1 };
  }
  let revised;
  if (current.kind === 'opening') {
    revised = replaceOpening(entries, cursor, replacement, test);
  } else {
    const before = entries.filter((entry, index) => index < cursor && (!entry.round || entry.round <= current.round));
    const after = entries.filter(entry => entry.round > current.round);
    revised = [...before, replacement, ...after];
  }
  const answers = revised.map(savedAnswer);
  return { ...test, answers, cursor: answers.length };
}

export function extendStance(test, id) {
  if (test?.version !== STANCE_VERSION) return test;
  const { entries, next } = readStanceTest(test);
  if (next || !entries.some(e => e.kind === 'opening' && e.policyIds[0] === id && e.choice !== 'skip')) return test;
  if (entries.some(e => e.round && e.policyIds.includes(id))) return test;
  return { ...test, cursor: entries.length, extra: [...new Set([...(test.extra || []), id])] };
}
