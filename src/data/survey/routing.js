export const additionalCoverage = [
  { topic: 'ownership', when: { workplace: 'a', labour: 'a', market: 'b', planning: 'b' } },
  { topic: 'ownership', when: { power: 'a', labour: 'a', income: 'a', workplace: 'a' } },
  { topic: 'transport', when: { ecosystem: 'a', climate: 'b' } },
  { topic: 'wage', when: { market: 'b', planning: 'b', labour: 'b' } },
  { topic: 'ownership', when: { ecosystem: 'a', climate: 'a', workplace: 'a' } },
  { topic: 'federal', when: { local: 'a' } },
  { topic: 'pluralism', when: { culture: 'a', migration: 'a' } },
  { topic: 'peace', when: {} },
  { topic: 'conscription', when: {} },
  { topic: 'disobedience', when: { assembly: 'a', justice: 'a' } },
  { topic: 'aid', when: { migration: 'a', world: 'a' } },
  { topic: 'alliance', when: { world: 'a' } },
  { topic: 'ownership', when: { workplace: 'a' } },
];

export const reasonPriority = ['referendum', 'climate', 'justice'];
export const roleFirstTopics = new Set(['speech', 'labour', 'privacy', 'migration', 'culture']);
export const consentTopics = new Set(['power', 'court', 'referendum', 'local']);
export const authorityTopics = new Set([...consentTopics, 'federal', 'term', 'election', 'executive', 'sortition']);
