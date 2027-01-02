import { reportDomains } from '../../data/reportDomains.js';
import { byTopic } from '../surveyBank.js';
import { replies } from './ballot.js';

const topics = new Map(reportDomains.flatMap(domain => domain.sections.flatMap(section =>
  Object.entries(section.topics).map(([id, label]) => [id, { label, field: domain.title, section: section.title }]))));

const stages = {
  gate: '初答', position: '初答', alternative: '初答',
  institution: '追问', detail: '追问', special: '追问', check: '核对',
};

const subjects = {
  central: ['政府', '是否设立常设全国政府'],
  authority: ['授权', '谁来决定政府去留'],
  recall: ['罢免', '罢免与留任复核'],
  employment: ['雇佣', '雇佣关系'],
  parliament: ['议会', '全国性法律由谁制定'],
  city: ['市政', '城市公共事务由谁决定'],
  mayor: ['市长', '城市日常管理'],
  landOwnership: ['土地', '土地所有权'],
  landSale: ['买卖', '土地买卖'],
  communityService: ['服务', '社区公共服务义务'],
  allowance: ['补贴', '幼儿照护补贴'],
  paidLeave: ['育儿', '带薪育儿假'],
  insurance: ['医保', '医疗费用怎样分担'],
  inheritance: ['继承', '大额财产的继承'],
  borders: ['边界', '国家之间的边界'],
  permit: ['许可', '外国人工作许可'],
  arbitration: ['仲裁', '国际争端仲裁'],
  peacetime: ['服役', '和平时期的兵役'],
  transit: ['公交', '城市公交由谁经营'],
  selfRule: ['自治', '自愿结社与共同决策'],
  'power.3': ['市长', '专家委员会与市长留任'],
  cooperative: ['合作', '职工合作社与企业所有权'],
};

function subjectFor(row, topic, title) {
  if (row.type === 'production') return ['产权', '生产资料与分配方式'];
  if (row.type === 'ownership') return ['控股', '职工合作社控股'];
  if (row.type === 'rate') return ['税率', '遗产税率'];
  if (row.key.startsWith('power/authority/local/')) return ['地方', '地方公共事务由谁处理'];
  return subjects[row.group] || [topic.label, title];
}

export function answerIndex(rows) {
  return rows.map((row, index) => {
    const topic = topics.get(row.type === 'production' ? 'ownership' : row.id);
    const original = byTopic.get(row.id).title;
    const [label, title] = subjectFor(row, topic, original);
    const stage = stages[row.kind];
    const answer = replies[row.reply];
    const search = [title, label, original, topic.field, topic.section, stage, row.scene, row.statement, answer, row.note].join(' ').toLowerCase();
    return { number: index + 1, title, label, stage, answer, search, row };
  });
}

export function searchIndex(entries, input) {
  const term = input.trim().toLowerCase();
  if (!term) return entries;
  const number = term.match(/^(?:第\s*)?(\d+)\s*题?$/);
  const entry = number && entries[Number(number[1]) - 1];
  if (entry) return [entry];
  return entries.filter(entry => entry.search.includes(term));
}
