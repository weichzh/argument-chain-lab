const tau = 2 * Math.PI;
const pigments = {
  clear: ['#14248c', '#215ff9', '#162ec4'],
  qualified: ['#c44823', '#ff8948', '#e54521'],
  uncertain: ['#596f93', '#95a7bf', '#647995'],
  empty: ['#bdc4ca', '#d1d4d9', '#c1c6cc'],
};

function polar(radius, degree) {
  const angle = degree * tau / 360;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

function weave(ctx, subject) {
  const [deep, light, edge] = pigments[subject.kind];
  const ink = ctx.createLinearGradient(0, -62, 0, -195);
  ink.addColorStop(0, deep);
  ink.addColorStop(0.56, light);
  ink.addColorStop(1, edge);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.85;
  const reverse = subject.side === 'b';
  const count = subject.kind === 'empty' ? 6 : 32;
  for (let j = 0; j <= count; j++) {
    const t = j / count;
    const q = t * 2 - 1;
    const start = polar(68 + t * 22, -32 + 20 * t);
    const tip = polar(193 - 30 * t, 9 * q);
    const inner = (reverse ? 28 : 35) + 12 * t;
    const outer = 51 - t * 27;
    const a = polar(inner, -32 + t * 20 + 90);
    const b = polar(outer, q * 9 + 90);
    ctx.beginPath();
    ctx.moveTo(...start);
    ctx.bezierCurveTo(start[0] + a[0], start[1] + a[1], tip[0] + b[0], tip[1] + b[1], ...tip);
    ctx.bezierCurveTo(tip[0] - b[0], tip[1] - b[1], start[0] - a[0], start[1] - a[1], ...start);
    ctx.closePath();
    ctx.stroke();
  }
}

function ring(ctx, radius, ink, width) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

export const subjectKinds = {
  clear: '倾向明确', qualified: '有保留', uncertain: '未确定', empty: '未答',
};

function drawSymbol(ctx, kind, radius) {
  ctx.save();
  ctx.fillStyle = pigments[kind][0];
  if (kind === 'qualified') {
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  } else if (kind === 'empty') {
    ctx.fillRect(-radius, -1, radius * 2, 2);
  } else if (kind === 'uncertain') {
    ring(ctx, radius, ctx.fillStyle, radius * 0.55);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

export function labelPosition(index, count, radius) {
  return polar(radius, index * 360 / count);
}

export function drawMedallion(ctx, size, subjects, selected) {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 512, size / 512);
  ring(ctx, 202, '#c1cada', 0.75);
  ring(ctx, 62, '#a6b5d4', 0.75);
  subjects.forEach((subject, index) => {
    ctx.save();
    ctx.rotate(index * tau / subjects.length);
    ctx.globalAlpha = selected < 0 || selected === index ? 0.90 : 0.25;
    weave(ctx, subject);
    ctx.translate(0, -202);
    drawSymbol(ctx, subject.kind, index === selected ? 5 : 3.5);
    ctx.restore();
  });
  ctx.restore();
}
