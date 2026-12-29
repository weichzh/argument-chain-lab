export const surveyAreas = [
  {
    base: 'power', paired: 'court', next: { a: 'local', b: 'speech', unsure: 'income' },
    branches: { aa: 'term', ab: 'executive', ba: 'service', bb: 'emergency', open: 'sortition' },
  },
  {
    base: 'speech', paired: 'assembly', next: { a: 'privacy', b: 'justice', unsure: 'culture' },
    branches: { aa: 'press', ab: 'platform', ba: 'disobedience', bb: 'transparency', open: 'conscience' },
  },
  {
    base: 'income', paired: 'welfare', next: { a: 'market', b: 'labour', unsure: 'migration' },
    branches: { aa: 'universal', ab: 'tax', ba: 'benefits', bb: 'inheritance', open: 'pension' },
  },
  {
    base: 'privacy', paired: 'trial', next: { a: 'justice', b: 'power', unsure: 'market' },
    branches: { aa: 'records', ab: 'information', ba: 'algorithm', bb: 'precaution', open: 'patents' },
  },
  {
    base: 'market', paired: 'planning', next: { a: 'local', b: 'world', unsure: 'labour' },
    branches: { aa: 'prices', ab: 'competition', ba: 'budget', bb: 'property', open: 'finance' },
  },
  {
    base: 'justice', paired: 'punishment', next: { a: 'culture', b: 'speech', unsure: 'climate' },
    branches: { aa: 'reparations', ab: 'autonomy', ba: 'education', bb: 'affirmative', open: 'access' },
  },
  {
    base: 'labour', paired: 'workplace', next: { a: 'climate', b: 'income', unsure: 'power' },
    branches: { aa: 'ownership', ab: 'strike', ba: 'wage', bb: 'automation', open: 'health' },
  },
  {
    base: 'culture', paired: 'religion', next: { a: 'migration', b: 'local', unsure: 'privacy' },
    branches: { aa: 'pluralism', ab: 'parental', ba: 'care', bb: 'school', open: 'tuition' },
  },
  {
    base: 'climate', paired: 'ecosystem', next: { a: 'world', b: 'labour', unsure: 'income' },
    branches: { aa: 'growth', ab: 'carbon', ba: 'transport', bb: 'energy', open: 'future' },
  },
  {
    base: 'migration', paired: 'borders', next: { a: 'world', b: 'income', unsure: 'speech' },
    branches: { aa: 'citizenship', ab: 'asylum', ba: 'solidarity', bb: 'aid', open: 'housing' },
  },
  {
    base: 'world', paired: 'trade', next: { a: 'migration', b: 'market', unsure: 'climate' },
    branches: { aa: 'alliance', ab: 'intervention', ba: 'peace', bb: 'conscription', open: 'integration' },
  },
  {
    base: 'local', paired: 'referendum', next: { a: 'culture', b: 'power', unsure: 'privacy' },
    branches: { aa: 'federal', ab: 'election', ba: 'participation', bb: 'lobby', open: 'land' },
  },
];
