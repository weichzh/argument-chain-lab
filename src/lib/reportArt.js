const tau = 2 * Math.PI;
const diameter = 512;
const markerRadius = 202;
const markerSpan = 0.82;
export const markers = {
  left: { ink: '#bb302d', light: '#ff614c', deep: '#9a1e2f', path: 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0' },
  right: { ink: '#214ad5', light: '#316dff', deep: '#16278d', path: 'M-4.5 -4.5h9v9h-9z' },
  liberty: { ink: '#007263', light: '#0cb698', deep: '#075951', path: 'M0 -6L6 0L0 6L-6 0z' },
  authority: { ink: '#975600', light: '#f5b327', deep: '#aa5403', path: 'M0 -5.7L5.8 4.5H-5.8z' },
  open: { ink: '#67727f', light: '#c4ccd4', deep: '#8995a2', path: 'M-5 -1.6H5V1.6H-5Z' },
  empty: { ink: '#8995a4', path: 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0 M-3.7 0a3.7 3.7 0 1 1 7.4 0a3.7 3.7 0 1 1 -7.4 0' },
};

function polar(radius, degree) {
  const angle = degree * tau / 360;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

function thread(ctx, t, reverse) {
  const q = t * 2 - 1;
  const start = polar(68 + t * 22, -32 + 20 * t);
  const tip = polar(193 - 30 * t, 9 * q);
  const a = polar((reverse ? 28 : 35) + 12 * t, -32 + t * 20 + 90);
  const b = polar(51 - t * 27, q * 9 + 90);
  ctx.beginPath();
  ctx.moveTo(...start);
  ctx.bezierCurveTo(start[0] + a[0], start[1] + a[1], tip[0] + b[0], tip[1] + b[1], ...tip);
  ctx.bezierCurveTo(tip[0] - b[0], tip[1] - b[1], start[0] - a[0], start[1] - a[1], ...start);
  ctx.closePath();
  ctx.stroke();
}

function weave(ctx, item, index, total, focused) {
  const empty = item.kind === 'empty';
  const count = empty ? 2 : item.tone === 'open' ? 3 : 6;
  if (empty) {
    ctx.strokeStyle = '#bdc6d2';
    ctx.lineWidth = 0.64;
  } else {
    const { deep, light, ink: edge } = markers[item.tone];
    const ink = ctx.createLinearGradient(0, -62, 0, -195);
    ink.addColorStop(0, deep);
    ink.addColorStop(0.56, light);
    ink.addColorStop(1, edge);
    ctx.strokeStyle = ink;
    ctx.lineWidth = focused ? 1.45 : 0.94;
  }
  for (let i = 0; i < count; i++) {
    const t = (index + (i + 0.5) / count) / total;
    thread(ctx, t, item.kind === 'b');
  }
}

function ring(ctx, radius, ink, width) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

const symbols = new Map();

function drawSymbol(ctx, tone, scale) {
  if (!symbols.has(tone)) symbols.set(tone, new Path2D(markers[tone].path));
  ctx.scale(scale, scale);
  ctx.fillStyle = markers[tone].ink;
  ctx.fill(symbols.get(tone));
}

export function labelPosition(index, count, radius) {
  return polar(radius, index * 360 / count);
}

export function locateSubject(sections, x, y) {
  const radius = Math.hypot(x, y);
  if (radius < 0.125 || radius > 0.41) return null;
  const twist = Math.max(0, (0.34 - radius) * 0.3);
  const position = (1 + Math.atan2(x, -y) / tau + twist) * sections.length;
  const index = Math.round(position);
  const section = sections[index % sections.length];
  const offset = (position - index) / markerSpan + 0.5;
  const onRing = Math.abs(radius * diameter - markerRadius) <= 8;
  const item = onRing ? section.items[Math.floor(offset * section.items.length)] : undefined;
  return { section, item };
}

export function drawMedallion(ctx, size, sections, focus) {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / diameter, size / diameter);
  ring(ctx, 62, '#a6b5d4', 0.75);
  sections.forEach((section, index) => {
    const active = !focus || (focus.section ? section.id === focus.section : section.domain === focus.domain);
    ctx.save();
    ctx.rotate(index * tau / sections.length);
    section.items.forEach((item, j) => {
      const focused = focus?.item != null && focus.item === item.id;
      ctx.save();
      ctx.globalAlpha = !active ? 0.16 : focused ? 1 : focus?.item ? 0.38 : 0.92;
      weave(ctx, item, j, section.items.length, focused);
      const offset = (j + .5) / section.items.length - .5;
      ctx.rotate(offset * markerSpan * tau / sections.length);
      ctx.translate(0, -markerRadius);
      ctx.rotate(-index * tau / sections.length - offset * markerSpan * tau / sections.length);
      drawSymbol(ctx, item.tone, focused ? .94 : .64);
      ctx.restore();
    });
    ctx.restore();
  });
  ctx.restore();
}
