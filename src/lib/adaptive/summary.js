export function resultSummary(plan, score, position) {
  const { power } = plan.positions;
  const institution = score.authority;
  const main = position.overall || position.match;
  if (main) {
    const field = position.fields.find(item => item.match?.name === main.name);
    const type = position.overall ? '跨领域参照' : field ? field.title + '参照' : '初步参照';
    return { title: main.name, idea: main.idea || main.agreement[0]?.text, type };
  }
  if (institution) return { title: institution, idea: score.arrangement, type: '你支持的安排' };
  if (power === 'none' && plan.gates.central === 'no') {
    return { title: '所列方案都不支持', idea: '你没有赞成常设全国政府、各地自行协商或临时组建全国政府。', type: '全国治理' };
  }
  if (power === 'none') {
    return { title: '保留常设全国政府', idea: '你对两种留任安排都表示反对。', type: '全国治理' };
  }
  if (power === 'temporary') return { title: '临时组建全国政府', idea: '遇到全国性事务时组建政府，处理完就解散。', type: '全国治理' };
  if (power === 'local') return { title: '各地自行协商', idea: '你支持各地处理自己的事务，不设常设全国政府。', type: '全国治理' };
  if (score.verified.length) return { title: '有多项相符的主张', idea: '各领域的判断可以分别查看。', type: '当前结果' };
  return { title: '暂时无法判断流派', idea: '现有回答还不足以确定流派。你可以保留这份答卷。', type: '当前结果' };
}
