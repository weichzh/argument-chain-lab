export const additionalCoverage = [
  { topic: 'peace', when: {} },
  { topic: 'conscription', when: {} },
  { topic: 'disobedience', when: { assembly: 'a', justice: 'a' } },
  { topic: 'aid', when: { migration: 'a', world: 'a' } },
  { topic: 'alliance', when: { world: 'a' } },
  { topic: 'ownership', when: { workplace: 'a' } },
];

export const roleFirstTopics = new Set(['speech', 'labour', 'privacy', 'migration', 'culture']);
export const consentTopics = new Set(['power', 'court', 'referendum', 'local']);
export const authorityTopics = new Set([...consentTopics, 'federal', 'term', 'election', 'executive', 'sortition']);
