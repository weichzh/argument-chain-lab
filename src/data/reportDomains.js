export const reportDomains = [
  {
    id: 'government', title: '政治制度',
    sections: [
      { id: 'mandate', title: '选举与授权', label: '授权', topics: {
        power: '执政', executive: '首长', term: '连任', election: '议席', referendum: '公投', sortition: '抽签', participation: '到场',
      } },
      { id: 'checks', title: '分权与制衡', label: '制衡', topics: {
        local: '地方', federal: '立法', court: '审查', emergency: '应急', transparency: '公开', lobby: '竞选', service: '任命',
      } },
    ],
  },
  {
    id: 'rights', title: '公民权利',
    sections: [
      { id: 'expression', title: '表达与隐私', label: '表达', topics: {
        speech: '言论', assembly: '集会', press: '媒体', conscience: '信念', privacy: '隐私', records: '删除', information: '数据',
      } },
      { id: 'law', title: '司法与公正', label: '司法', topics: {
        justice: '刑罚', punishment: '修复', trial: '审理', disobedience: '抗命', autonomy: '自主', reparations: '补偿', affirmative: '选拔',
      } },
    ],
  },
  {
    id: 'economy', title: '经济制度',
    sections: [
      { id: 'markets', title: '市场与产权', label: '市场', topics: {
        market: '经营', planning: '投资', ownership: '产权', prices: '定价', competition: '垄断', property: '征用', land: '地价', finance: '金融', budget: '预算',
      } },
      { id: 'distribution', title: '劳动与分配', label: '分配', separate: ['income', 'tax', 'inheritance'], topics: {
        labour: '议价', workplace: '决策', wage: '工资', strike: '罢工', automation: '岗位', income: '收入', tax: '税率', inheritance: '遗产',
      } },
    ],
  },
  {
    id: 'society', title: '社会生活',
    sections: [
      { id: 'support', title: '福利与照护', label: '福利', topics: {
        welfare: '兜底', universal: '普惠', benefits: '救济', pension: '养老', health: '医疗', housing: '租住', care: '照护', access: '无障碍',
      } },
      { id: 'education', title: '文化与教育', label: '文化', topics: {
        culture: '家庭', religion: '宗教', pluralism: '多元', parental: '分工', school: '课程', education: '校际', tuition: '学费',
      } },
    ],
  },
  {
    id: 'future', title: '环境与科技',
    sections: [
      { id: 'ecology', title: '资源与环境', label: '环境', topics: {
        climate: '生计', ecosystem: '物种', growth: '增长', carbon: '减排', energy: '供电', transport: '出行', future: '后代',
      } },
      { id: 'technology', title: '技术治理', label: '技术', topics: {
        precaution: '风险', algorithm: '算法', patents: '专利', platform: '平台',
      } },
    ],
  },
  {
    id: 'international', title: '国际与边界',
    sections: [
      { id: 'membership', title: '公民与移民', label: '移民', topics: {
        migration: '平权', borders: '入境', citizenship: '入籍', asylum: '避难',
      } },
      { id: 'foreign', title: '外交与安全', label: '外交', topics: {
        world: '主权', integration: '联合', trade: '贸易', aid: '援助', solidarity: '物资', alliance: '同盟', intervention: '干涉', peace: '防卫', conscription: '兵役',
      } },
    ],
  },
];

export const domainOf = new Map(reportDomains.flatMap(domain =>
  domain.sections.flatMap(section => Object.keys(section.topics).map(id => [id, domain.id]))));
