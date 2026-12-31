import qrcode from 'qrcode-generator';
import { dialogueContours, dialoguePaths } from './dialogueMark.js';
import { agreementLabel, headlineParts, validPublicReport } from './reportSnapshot.js';

const width = 1200;
const height = 1500;
const center = width / 2;
const margin = 80;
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
      if (pause > cut * 0.53) cut = pause;
      else if (chars.length - cut < cut * 0.35) cut = Math.ceil(chars.length / 2);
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

function shareMark(ctx, y, size) {
  const face = new Path2D(dialoguePaths[0]);
  ctx.save();
  ctx.translate(center, y);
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
  const unit = Math.floor(328 / (count + 8));
  const size = unit * (count + 8);
  const left = width - 40 - size;
  const top = y - Math.floor(size / 2);
  type(ctx, 29, 500, muted, 'right');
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

function paint(ctx, card, site) {
  const available = width - 2 * margin;
  const withCode = Boolean(site) && site.length <= 320;
  const footer = 364;
  const { title, name } = headlineParts(card.headline);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  shareMark(ctx, card.agreement ? 220 : 387, 600);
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
  rule(ctx, margin, width - margin, height - footer);
  const footerY = height - footer / 2;
  type(ctx, 42, 700, muted, withCode ? 'left' : 'center');
  ctx.fillText('政治立场测试', withCode ? margin : center, footerY);
  if (withCode) qrCode(ctx, site, footerY);
}

export async function reportPoster(card, site) {
  if (!validPublicReport(card)) throw Error('报告摘要不完整。');
  await document.fonts.load('900 164px "Survey Title"', headlineParts(card.headline).name);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    paint(canvas.getContext('2d'), card, site);
    const png = canvas.toDataURL('image/png');
    if (!png.startsWith('data:image/png;base64,')) throw Error('无法生成图片。');
    return png;
  } finally {
    canvas.width = canvas.height = 0;
  }
}
