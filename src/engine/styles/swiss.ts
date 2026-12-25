import { rotated } from '../layers';
import { createRng } from '../random';
import {
  drawBlock, drawInBox, drawRun, fitBlock, fitLines, inkWidth, measure, partition, scaleBlock,
} from '../text';
import type { Frame, StyleDef } from '../types';

/** The modular grid every Swiss layout snaps to. */
function makeGrid(f: Frame) {
  const { w, h, u, p } = f;
  const m = p.margin * u;
  const gutter = 1.6 * u;
  const cols = p.columns;
  const colW = (w - 2 * m - gutter * (cols - 1)) / cols;
  const rows = Math.max(3, Math.round((h - 2 * m + gutter) / (colW + gutter)));
  const rowH = (h - 2 * m - gutter * (rows - 1)) / rows;
  return {
    m, gutter, cols, rows, colW, rowH,
    iw: w - 2 * m,
    ih: h - 2 * m,
    x: (c: number) => m + c * (colW + gutter),
    y: (r: number) => m + r * (rowH + gutter),
    spanW: (n: number) => n * colW + (n - 1) * gutter,
    spanH: (n: number) => n * rowH + (n - 1) * gutter,
  };
}
type Grid = ReturnType<typeof makeGrid>;

function drawGrid(f: Frame, g: Grid) {
  const { ctx } = f;
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = f.s.fg;
  ctx.lineWidth = 0.12 * f.u;
  ctx.beginPath();
  for (let c = 0; c < g.cols; c++) {
    for (let r = 0; r < g.rows; r++) ctx.rect(g.x(c), g.y(r), g.colW, g.rowH);
  }
  ctx.stroke();
  ctx.restore();
}

/** Accent geometry, sized and placed on grid modules. */
function drawShape(f: Frame, kind: number, x: number, y: number, size: number) {
  if (size <= 0) return;
  const { ctx } = f;
  const r = size / 2;
  ctx.fillStyle = f.s.accent;
  ctx.beginPath();
  if (kind === 0) ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  else if (kind === 1) ctx.rect(x, y, size, size);
  else if (kind === 2) {
    ctx.moveTo(x, y);
    ctx.arc(x, y, size, 0, Math.PI / 2);
  } else if (kind === 3) {
    ctx.arc(x + r, y + r, r, 0, Math.PI);
    ctx.rect(x, y, size, r);
  } else {
    for (let i = 0; i < 5; i++) ctx.rect(x + (i * size) / 5, y, (size / 5) * (0.18 + i * 0.16), size);
  }
  ctx.fill();
}

/** The phrase again at caption size: the small end of the scale contrast. */
function caption(f: Frame, x: number, y: number, maxW: number, color = f.s.fg) {
  if (!f.p.caption) return;
  const s = { ...f.s, weight: Math.min(600, f.s.weight), tracking: Math.max(0, f.s.tracking) };
  const words = f.words.slice(0, 24);
  const px = 2.3 * f.u;
  let n = 1;
  while (n < words.length && fitLines(s, partition(s, words, n), 1, 1e6, 1).px < px / maxW) n++;
  const lines = partition(s, words, n);
  const block = scaleBlock(fitLines(s, lines, maxW, 1e6, 1.62), 1);
  drawBlock(f.ctx, s, scaleBlock(block, Math.min(1, px / block.px)), x, y, { color });
}

function flush(f: Frame, g: Grid, seed: number) {
  const { ctx, s, u } = f;
  const rng = createRng(seed);
  const low = rng.chance(0.65);
  const kind = rng.int(0, 4);
  const wide = f.w > f.h * 1.2;
  const block = scaleBlock(fitBlock(s, f.words, f.lines, g.iw, g.ih * (wide ? 0.66 : 0.64), 1.12), s.size / 100);
  const y = low ? f.h - g.m - block.h : g.m;
  const free = g.ih - Math.min(block.h, g.ih * 0.8) - g.gutter * 2;
  const freeY = low ? g.m : f.h - g.m - free;

  const size = Math.min(free, g.spanW(Math.ceil(g.cols / 2))) * (f.p.shape / 100);
  const col = rng.chance(0.7) ? null : g.x(Math.floor(g.cols / 2));
  const sx = col === null || col + size > f.w - g.m ? f.w - g.m - size : col;
  drawShape(f, kind, sx, low ? freeY : freeY + free - size, size);

  // The rule marks the seam between headline and field.
  ctx.fillStyle = s.fg;
  ctx.fillRect(g.m, low ? g.m : f.h - g.m - 0.9 * u, g.spanW(Math.max(1, Math.floor(g.cols / 4))), 0.9 * u);
  caption(f, g.m, low ? g.m + 3.6 * u : freeY + g.gutter, g.spanW(Math.max(1, Math.floor(g.cols / 3))));
  rotated(f, () => drawBlock(ctx, s, block, g.m - f.w / 2, y - f.h / 2, { color: s.fg }));
}

function axis(f: Frame, g: Grid, seed: number) {
  const { ctx, s } = f;
  const rng = createRng(seed);
  const split = Math.max(1, Math.round(g.cols * rng.pick([0.33, 0.42, 0.5])));
  const flip = rng.chance(0.4);
  const panelW = g.m + g.spanW(split) + g.gutter / 2;
  const panelX = flip ? f.w - panelW : 0;
  const share = f.p.shape / 100;
  // The panel drops or rises by whole rows, leaving a stepped edge.
  const cutRows = Math.round((1 - share) * g.rows);
  const top = rng.chance(0.5) ? 0 : cutRows * (g.rowH + g.gutter);
  ctx.fillStyle = s.accent;
  if (share > 0) ctx.fillRect(panelX, top, panelW, f.h - cutRows * (g.rowH + g.gutter));

  const focus = f.words.reduce((a, b) => (inkWidth(measure(s, b)) > inkWidth(measure(s, a)) ? b : a));
  const rest = f.words.length > 1 ? f.words : [f.text];
  const textX = flip ? g.m : g.x(split) + g.gutter;
  const textW = g.spanW(g.cols - split) - g.gutter;
  const k = s.size / 100;

  rotated(f, () => {
    ctx.translate(-f.w / 2, -f.h / 2);
    ctx.save();
    ctx.translate(panelX + panelW / 2, f.h / 2);
    ctx.rotate(-Math.PI / 2);
    drawInBox(ctx, s, focus, -g.ih / 2, -(panelW - g.m) / 2, g.ih, panelW - g.m, { color: s.fg }, 0, k);
    ctx.restore();

    const block = scaleBlock(fitBlock(s, rest, f.lines, textW, g.ih * 0.6, 1.14), Math.min(1, k));
    drawBlock(ctx, s, block, textX, f.h - g.m - block.h, { color: s.fg });
  });
  ctx.fillStyle = s.fg;
  ctx.fillRect(textX, g.m, textW, 0.9 * f.u);
  caption(f, textX, g.m + 3.6 * f.u, textW * 0.7);
}

function stair(f: Frame, g: Grid, seed: number) {
  const { ctx, s, u } = f;
  const rng = createRng(seed);
  const target = Math.min(f.words.length, f.h > f.w ? 7 : 5);
  let lines = f.lines ?? partition(s, f.words, target);
  // Short phrases climb the grid by repeating.
  if (lines.length < 4) {
    const base = lines;
    lines = Array.from({ length: Math.ceil(4 / base.length) * base.length }, (_, i) => base[i % base.length]);
  }
  const n = lines.length;
  const steps = Math.max(1, Math.min(n - 1, Math.floor(g.cols / 2)));
  const pattern = rng.int(0, 2);
  const indent = (i: number) => {
    const t = pattern === 0 ? i % (steps + 1) : pattern === 1 ? steps - (i % (steps + 1)) : (i % 2) * Math.ceil(steps / 2);
    return t * (g.colW + g.gutter);
  };
  const rowH = g.ih / n;
  const ms = lines.map((l) => measure(s, l));
  const asc = Math.max(...ms.map((m) => m.asc));
  const desc = Math.max(...ms.map((m) => m.desc));
  const fitted = Math.min((rowH * 0.8) / (asc + desc), ...ms.map((m, i) => (g.iw - indent(i)) / inkWidth(m)));
  const px = (fitted * s.size) / 100;
  const hot = rng.int(0, n - 1);

  // Rules, band and words turn together: here the grid is part of the type.
  rotated(f, () => {
    ctx.translate(-f.w / 2, -f.h / 2);
    if (f.p.shape > 0) {
      ctx.fillStyle = s.accent;
      const bandH = rowH * (f.p.shape / 100);
      ctx.fillRect(g.m + indent(hot) - g.gutter, g.m + hot * rowH + (rowH - bandH), f.w * 1.5, bandH);
    }
    ctx.fillStyle = s.fg;
    for (let i = 0; i < n; i++) ctx.fillRect(g.m, g.m + i * rowH, g.iw, 0.25 * u);
    ctx.fillRect(g.m, g.m + g.ih - 0.25 * u, g.iw, 0.25 * u);
    lines.forEach((l, i) => {
      const base = g.m + i * rowH + (rowH + (asc - desc) * px) / 2;
      drawRun(ctx, s, l, g.m + indent(i), base, px, { color: s.fg });
    });
  });
}

function progression(f: Frame, g: Grid, seed: number) {
  const { ctx, s } = f;
  const rng = createRng(seed);
  const levels = 5;
  const ratio = rng.pick([0.5, 0.56, 0.62]);
  const right = rng.chance(0.4);
  const down = rng.chance(0.75);
  const gap = g.gutter * 1.4;
  const series = (1 - ratio ** levels) / (1 - ratio);
  const base = fitBlock(s, f.words, f.lines, g.iw, (g.ih - gap * (levels - 1)) / series, 1.1);
  const k = s.size / 100;
  const hot = rng.int(0, 2);

  const kind = rng.int(0, 3);
  const size = g.spanW(Math.ceil(g.cols / 3)) * (f.p.shape / 100);
  const sx = right ? g.m : f.w - g.m - size;
  drawShape(f, kind, sx, down ? f.h - g.m - size : g.m, size);

  rotated(f, () => {
    let y = down ? g.m : f.h - g.m;
    for (let i = 0; i < levels; i++) {
      const b = scaleBlock(base, ratio ** i * k);
      if (!down) y -= b.h;
      const x = right ? f.w - g.m - b.w : g.m;
      drawBlock(ctx, s, b, x - f.w / 2, y - f.h / 2, { color: i === hot && i > 0 ? s.accent : s.fg }, right ? 1 : 0);
      y += down ? b.h + gap : -gap;
    }
  });
}

export const swiss: StyleDef = {
  id: 'swiss',
  name: 'Swiss Editorial',
  layouts: ['Flush', 'Axis', 'Stair', 'Scale'],
  motion: false,
  params: [
    { key: 'columns', label: 'Columns', kind: 'range', min: 3, max: 12, step: 1 },
    { key: 'margin', label: 'Margin', kind: 'range', min: 2, max: 14, step: 0.5, unit: '%' },
    { key: 'shape', label: 'Accent', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'caption', label: 'Caption', kind: 'toggle', min: 0, max: 1, step: 1, layouts: [0, 1] },
    { key: 'grid', label: 'Show grid', kind: 'toggle', min: 0, max: 1, step: 1 },
  ],
  defaults: {
    layout: 0, seed: 11, font: 'inter', weight: 800, size: 100, tracking: -45, rotation: 0, textCase: 'typed',
    bg: '#e8e6df', fg: '#111111', accent: '#e0301e', transparent: false, phase: 0,
    params: { columns: 6, margin: 6, shape: 100, caption: 1, grid: 0 },
  },
  render(f) {
    const g = makeGrid(f);
    [flush, axis, stair, progression][f.s.layout](f, g, f.s.seed);
    if (f.p.grid) drawGrid(f, g);
  },
  randomize(rng, layout) {
    const font = rng.pick(['inter', 'inter', 'inter', 'shoulders', 'syne', 'instrument'] as const);
    return {
      font,
      weight: rng.pick([500, 700, 800, 900]),
      size: rng.int(92, 100),
      tracking: font === 'inter' ? rng.int(-55, -25) : rng.int(-20, 0),
      rotation: layout !== 1 && rng.chance(0.2) ? rng.pick([-8, 8, -14]) : 0,
      textCase: font === 'shoulders' ? 'upper' : rng.pick(['typed', 'typed', 'upper', 'lower'] as const),
      params: {
        columns: rng.pick([4, 5, 6, 8, 12]),
        margin: rng.pick([4, 5, 6, 8]),
        shape: layout === 2 ? rng.pick([0, 20, 100]) : rng.int(55, 100),
        caption: rng.chance(0.75) ? 1 : 0,
        grid: rng.chance(0.15) ? 1 : 0,
      },
    };
  },
};
