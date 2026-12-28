import { primaryTopics } from './surveyBank.js';
import { resolutions, tendency } from './surveyReport.js';

const labels = {
  power: '执政', speech: '表达', income: '分配', privacy: '隐私',
  market: '市场', justice: '刑罚', labour: '劳资', culture: '家庭',
  climate: '环境', migration: '公民', world: '国际', local: '地方',
};

function subjectView(group) {
  if (!group.rows.length) return { kind: 'empty', direction: '未答' };
  if (group.status === 'disputed' || group.status === 'revised') return { kind: 'uncertain', direction: tendency(group) };
  const resolution = resolutions[group.trail.at(-1)?.choice];
  if (resolution) return { kind: 'qualified', direction: resolution };
  if (group.side) return {
    kind: group.status === 'aligned' ? 'clear' : 'qualified',
    direction: group.direction,
    side: group.side,
  };
  const qualified = group.status === 'varied' || group.status === 'conditional';
  return { kind: qualified ? 'qualified' : 'uncertain', direction: tendency(group) };
}

export function describeSubjects(groups) {
  const byId = new Map(groups.map(group => [group.topic.id, group]));
  return primaryTopics.map(({ id, title }) => ({ id, title, label: labels[id], ...subjectView(byId.get(id)) }));
}
