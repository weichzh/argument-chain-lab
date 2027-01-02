import qrcode from 'qrcode-generator';
import { dialogueContours, dialoguePaths } from './dialogueMark.js';
import { markers } from './reportArt.js';
import { directionNames } from '../data/reportDirections.js';
import { reportDomains } from '../data/reportDomains.js';
import { drawSharedChart } from './reportChart.js';
import { agreementLabel, headlineParts, validPublicReport } from './reportSnapshot.js';

const width = 1200;
const height = 1500;
const center = width / 2;
const margin = 64;
const sans = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei UI", sans-serif';
const serif = '"Survey Title", "Noto Serif CJK SC", "Songti SC", serif';
const blue = '#173eca';
const accent = '#ed623e';
const paper = '#fbfaf6';
const ink = '#18202d';
const muted = '#525e70';

function type(ctx, size, weight, color, align) {
  ctx.font = weight + ' ' + size + 'px ' + (weight === 900 ? serif : sans);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
}

function lines(ctx, text, available) {
  const rows = [];
  const chars = Array.from(text);
  while (chars.length) {
    let cut = 1;
    while (cut < chars.length && ctx.measureText(chars.slice(0, cut + 1).join('')).width <= available) cut++;
    if (cut < chars.length) {
      const pause = chars.slice(0, cut).findLastIndex(char => '，。；！？'.includes(char)) + 1;
      if (pause > cut * 0.53 && chars.length - pause <= cut) cut = pause;
      else if (chars.length - cut < cut * 0.65) cut = Math.floor(chars.length / 2);
      if ('「（《'.includes(chars[cut - 1]) && cut > 1) cut--;
      while (cut < chars.length && '，。、；：！？）」》'.includes(chars[cut])) cut++;
    }
    rows.push(chars.splice(0, cut).join(''));
  }
  return rows;
}

function rule(ctx, x1, x2, y) {
  ctx.fillStyle = '#c5ccd4';
  ctx.fillRect(x1, y, x2 - x1, 2);
}

function shareMark(ctx, x, y, size) {
  const face = new Path2D(dialoguePaths[0]);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 220, size / 220);
  for (const color of [blue, accent]) {
    ctx.fillStyle = ctx.strokeStyle = color;
    for (const matrix of dialogueContours) {
      ctx.save();
      ctx.transform(...matrix);
      ctx.lineWidth = 0.8 / matrix[0];
      ctx.stroke(face);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(-62, -45);
    ctx.fill(face);
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.arc(37, 39, 3.4, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
    ctx.rotate(Math.PI);
  }
  ctx.restore();
}

function qrCode(ctx, site, y) {
  const qr = qrcode(0, 'M');
  qr.addData(site);
  qr.make();
  const count = qr.getModuleCount();
  const unit = Math.floor(286 / (count + 8));
  const size = unit * (count + 8);
  const left = width - 62 - size;
  const top = y - Math.floor(size / 2);
  type(ctx, 36, 500, muted, 'right');
  ctx.fillText('扫码开始测试', left - 24, y);
  ctx.fillStyle = 'white';
  ctx.fillRect(left, top, size, size);
  ctx.fillStyle = ink;
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) ctx.fillRect(left + (col + 4) * unit, top + (row + 4) * unit, unit, unit);
    }
  }
}

function agreementBlock(ctx, text, available) {
  let size = 56;
  let rows;
  let spacing;
  do {
    type(ctx, size, 500, ink, 'center');
    spacing = Math.ceil(size * 1.5);
    rows = lines(ctx, text, available - 80);
    if (spacing * rows.length <= 316) break;
    size -= 2;
  } while (size >= 24);
  const top = 932 - (rows.length - 1) * spacing / 2;
  rows.forEach((line, index) => ctx.fillText(line, center, top + index * spacing, available));
}

function legacyHeading(ctx, card, title, name) {
  const available = width - margin * 2;
  shareMark(ctx, center, card.agreement ? 220 : 387, 600);
  if (title) {
    type(ctx, 42, 600, muted, 'center');
    ctx.fillText(title, center, 432);
  }
  type(ctx, Math.min(164, Math.floor(available / Array.from(name).length)), 900, blue, 'center');
  ctx.fillText(name, center, card.agreement ? title ? 572 : 534 : 772, available);
  if (card.agreement) {
    type(ctx, 40, 600, blue, 'center');
    ctx.fillText(agreementLabel(title), center, 744);
    rule(ctx, center - 254, center - 86, 744);
    rule(ctx, center + 86, center + 254, 744);
    agreementBlock(ctx, card.agreement, available);
  }
}

function symbol(ctx, tone, x, y, size) {
  const marker = markers[tone];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 12, size / 12);
  ctx.fillStyle = marker.ink;
  ctx.fill(new Path2D(marker.path));
  ctx.restore();
}

function legend(ctx, y) {
  const entries = Object.entries(directionNames).map(([tone, name]) => [tone, tone === 'open' ? '其他或未定' : name]);
  type(ctx, 32, 500, muted, 'left');
  const length = entries.reduce((w, [, label]) => w + 42 + ctx.measureText(label).width, 0);
  let x = margin;
  for (const [tone, label] of entries) {
    symbol(ctx, tone, x + 15, y, 30);
    ctx.fillText(label, x + 42, y);
    x += 42 + ctx.measureText(label).width + (width - margin * 2 - length) / (entries.length - 1);
  }
}

function fieldTable(ctx, fields, top, bottom) {
  const step = (bottom - top) / fields.length;
  const start = margin + 254;
  const available = width - margin - start;
  fields.forEach((row, index) => {
    const y = top + (index + 0.5) * step;
    rule(ctx, margin, width - margin, top + step * index);
    type(ctx, 39, 700, ink, 'left');
    ctx.fillText(reportDomains[index].title, margin, y);
    const characters = row.reduce((sum, cell) => sum + cell.text.length, 0);
    const spacing = 65 * row.length - 28;
    const size = Math.min(39, Math.floor((available - spacing) / characters));
    type(ctx, size, 400, row[0].tone ? ink : muted, 'left');
    let x = start;
    for (const { text, tone } of row) {
      if (tone) {
        symbol(ctx, tone, x + 13, y, 28);
        x += 37;
      }
      ctx.fillText(text, x, y, width - margin - x);
      x += ctx.measureText(text).width + 28;
    }
  });
}

function overview(ctx, card, title, name, bottom) {
  const available = 495;
  const titleSize = Math.min(102, Math.floor(available / Array.from(name).length));
  let rows;
  let spacing;
  for (let size = 42; size >= 26; size -= 2) {
    type(ctx, size, 400, ink, 'left');
    rows = lines(ctx, card.idea, available);
    spacing = Math.ceil(size * 1.55);
    if (rows.length * spacing <= 290) break;
  }
  const top = (610 - 124 - titleSize - rows.length * spacing) / 2;
  rows.forEach((line, i) => ctx.fillText(line, margin, top + 124 + titleSize + (i + 0.5) * spacing, available));
  type(ctx, 36, 500, muted, 'left');
  ctx.fillText(title || '跨领域参照', margin, top + 18);
  type(ctx, titleSize, 900, blue, 'left');
  ctx.fillText(name, margin - 4, top + 74 + titleSize / 2, available);
  ctx.save();
  ctx.translate(566, 6);
  drawSharedChart(ctx, card.chart, 604);
  ctx.restore();
  legend(ctx, 642);
  fieldTable(ctx, card.fields, 704, bottom);
}

function paint(ctx, card, site) {
  const withCode = Boolean(site) && site.length <= 320;
  const bottom = withCode ? 1200 : 1290;
  const { title, name } = headlineParts(card.headline);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  if (card.chart) overview(ctx, card, title, name, bottom);
  else legacyHeading(ctx, card, title, name);
  rule(ctx, margin, width - margin, bottom);
  const footerY = (bottom + height) / 2;
  const brand = withCode ? margin : center - 204;
  shareMark(ctx, brand + 88, footerY, 188);
  type(ctx, 50, 900, ink, 'left');
  ctx.fillText('政见图谱', brand + 202, footerY - 21);
  type(ctx, 30, 500, muted, 'left');
  ctx.fillText('政治立场测试', brand + 204, footerY + 34);
  if (withCode) qrCode(ctx, site, footerY);
}

export async function reportPoster(card, site) {
  if (!validPublicReport(card)) throw Error('报告摘要不完整。');
  await document.fonts.load('900 164px "Survey Title"', '政见图谱' + headlineParts(card.headline).name);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    paint(canvas.getContext('2d'), card, site);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw Error('无法生成图片。');
    return new File([png], '政见图谱.png', { type: png.type });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
