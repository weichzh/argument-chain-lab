import { reportDomains } from '../data/reportDomains.js';
import { directionNames } from '../data/reportDirections.js';
import { subjectTone } from './reportSubjects.js';
import { drawMedallion, labelPosition } from './reportArt.js';

const tones = ['left', 'right', 'liberty', 'authority', 'open'];
const sections = reportDomains.flatMap(domain => domain.sections.map(section => ({
  label: section.label, topics: Object.keys(section.topics),
})));
const total = sections.reduce((sum, section) => sum + section.topics.length, 0);
const sum = counts => counts.reduce((n, count) => n + count, 0);

export function chartSummary(groups) {
  const byTopic = new Map(groups.map(group => [group.topic.id, subjectTone(group)]));
  return sections.map(({ topics }) => {
    const counts = tones.map(() => 0);
    for (const id of topics) {
      const tone = byTopic.get(id);
      if (tone !== 'empty') counts[tones.indexOf(tone)]++;
    }
    return counts;
  });
}

export function validChart(chart) {
  return Array.isArray(chart) && chart.length === sections.length && chart.every((counts, i) =>
    Array.isArray(counts) && counts.length === tones.length && counts.every(n => Number.isInteger(n) && n >= 0)
    && sum(counts) <= sections[i].topics.length);
}

function coverage(chart) {
  return chart.reduce((n, counts) => n + sum(counts), 0) + ' / ' + total;
}

export function chartDescription(chart) {
  const labels = chart.map((counts, index) => {
    const values = counts.map((n, i) => n ? (tones[i] === 'open' ? '其他或未定' : directionNames[tones[i]]) + ' ' + n : '').filter(Boolean);
    return sections[index].label + '，' + (values.join('，') || '未答');
  });
  return '议题覆盖 ' + coverage(chart) + '。' + labels.join('。');
}

export function drawSharedChart(ctx, chart, size) {
  const petals = chart.map((counts, index) => {
    const items = counts.flatMap((n, i) => Array(n).fill({ tone: tones[i] }));
    while (items.length < sections[index].topics.length) items.push({ kind: 'empty', tone: 'empty' });
    return { items };
  });
  ctx.save();
  ctx.scale(size / 600, size / 600);
  ctx.translate(20, 20);
  drawMedallion(ctx, 560, petals, null);
  ctx.translate(280, 280);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3d495d';
  const fonts = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei UI", sans-serif';
  ctx.font = '500 30px ' + fonts;
  sections.forEach(({ label }, index) => ctx.fillText(label, ...labelPosition(index, sections.length, 260)));
  ctx.font = '500 24px ' + fonts;
  ctx.fillText('议题覆盖', 0, 19);
  ctx.font = '700 31px ' + fonts;
  ctx.fillStyle = '#18202d';
  ctx.fillText(coverage(chart), 0, -18, 112);
  ctx.restore();
}
