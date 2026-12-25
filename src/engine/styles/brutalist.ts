import { readable } from '../color';
import { rotated } from '../layers';
import { createRng, type Rng } from '../random';
import { drawInBox, graphemes, partition } from '../text';
import type { Frame, StyleDef } from '../types';

interface Cell { x: number; y: number; w: number; h: number }
type Surface = [surface: string, ink: string];

const surfaces = (f: Frame): Surface[] => [
  [f.s.bg, f.s.fg],
  [f.s.fg, f.s.bg],
  [f.s.accent, readable(f.s.accent, f.s.fg, f.s.bg)],
];

/** Picks a surface different from the previous one, so neighbours always clash. */
function nextSurface(rng: Rng, all: Surface[], previous: number, accentChance: number): number {
  const options = all.map((_, i) => i).filter((i) => i !== previous);
  if (previous !== 2 && rng.chance(accentChance)) return 2;
  const plain = options.filter((i) => i !== 2);
  return rng.pick(plain.length ? plain : options);
}

/** Lets a tiled layout rotate without exposing its corners. */
function withCover(f: Frame, draw: () => void) {
  const a = Math.abs((f.s.rotation * Math.PI) / 180);
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  const k = Math.max(c + (s * f.h) / f.w, c + (s * f.w) / f.h);
  rotated(f, () => {
    f.ctx.scale(k, k);
    f.ctx.translate(-f.w / 2, -f.h / 2);
    draw();
  });
}

function textCell(f: Frame, text: string, c: Cell, ink: string, border: number) {
  const { ctx } = f;
  const pad = border / 2 + Math.min(c.w, c.h) * 0.055;
  const zoom = f.s.size / 100;
  const stretch = f.p.stretch / 100;
  const tall = c.h > c.w * 1.5 && graphemes(text).length > 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.x, c.y, c.w, c.h);
  ctx.clip();
  ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
  let w = c.w - pad * 2;
  let h = c.h - pad * 2;
  if (tall) {
    ctx.rotate(-Math.PI / 2);
    [w, h] = [h, w];
  }
  drawInBox(ctx, f.s, text, -w / 2, -h / 2, w, h, { color: ink }, stretch, zoom);
  ctx.restore();
}

function frameCell(f: Frame, c: Cell, border: number) {
  if (border <= 0) return;
  f.ctx.strokeStyle = f.s.fg;
  f.ctx.lineWidth = border;
  f.ctx.strokeRect(c.x, c.y, c.w, c.h);
}

function geometry(f: Frame, kind: number, c: Cell, ink: string) {
  const { ctx } = f;
  const r = Math.min(c.w, c.h) * 0.36;
  const cx = c.x + c.w / 2;
  const cy = c.y + c.h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.x, c.y, c.w, c.h);
  ctx.clip();
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.beginPath();
  switch (kind % 4) {
    case 0:
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 1:
      // Quarter rings fanning out of a corner.
      ctx.lineWidth = r * 0.42;
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.arc(c.x, c.y + c.h, i * r * 0.8 - r * 0.2, -Math.PI / 2, 0);
        ctx.stroke();
      }
      break;
    case 2: {
      const n = Math.max(3, Math.round(c.w / (f.u * 5)));
      for (let i = 0; i < n; i++) ctx.rect(c.x + (i * c.w) / n, c.y, c.w / n / 2, c.h);
      ctx.fill();
      break;
    }
    default:
      ctx.moveTo(c.x, c.y + c.h);
      ctx.lineTo(c.x + c.w, c.y + c.h);
      ctx.lineTo(c.x + c.w, c.y);
      ctx.fill();
  }
  ctx.restore();
}

function stack(f: Frame, rng: Rng, border: number) {
  const n = f.p.density;
  let lines = f.lines ?? partition(f.s, f.words, Math.min(f.words.length, n));
  if (lines.length < n) {
    const base = lines;
    lines = Array.from({ length: n }, (_, i) => base[i % base.length]);
  }
  const uneven = f.p.chaos / 100;
  const weights = lines.map(() => 1 + (rng() ** 2 * 4 - 0.5) * uneven);
  const total = weights.reduce((a, b) => a + b, 0);
  const all = surfaces(f);
  const cells: Cell[] = [];
  let last = -1;
  let y = 0;
  lines.forEach((line, i) => {
    const h = (weights[i] / total) * f.h;
    const cell = { x: 0, y, w: f.w, h };
    last = nextSurface(rng, all, last, 0.3);
    // Painting background cells too covers the overlap left by the cell before.
    if (last !== 0 || !f.s.transparent) {
      f.ctx.fillStyle = all[last][0];
      f.ctx.fillRect(cell.x, cell.y, cell.w, cell.h + 0.5);
    }
    textCell(f, line, cell, all[last][1], border);
    cells.push(cell);
    y += h;
  });
  cells.forEach((c) => frameCell(f, c, border));
}

function slabs(f: Frame, rng: Rng, border: number) {
  const target = f.p.density + 2;
  const uneven = 0.12 + (f.p.chaos / 100) * 0.2;
  const cells: Cell[] = [{ x: 0, y: 0, w: f.w, h: f.h }];
  while (cells.length < target) {
    let biggest = 0;
    cells.forEach((c, i) => {
      if (c.w * c.h > cells[biggest].w * cells[biggest].h) biggest = i;
    });
    const c = cells[biggest];
    const t = 0.5 + rng.range(-uneven, uneven);
    // Text reads across, so favour cutting into wide slabs.
    const across = c.h * 1.5 > c.w;
    const parts: Cell[] = across
      ? [{ ...c, h: c.h * t }, { ...c, y: c.y + c.h * t, h: c.h * (1 - t) }]
      : [{ ...c, w: c.w * t }, { ...c, x: c.x + c.w * t, w: c.w * (1 - t) }];
    cells.splice(biggest, 1, ...parts);
  }
  const units = f.lines ?? (f.words.length > target ? partition(f.s, f.words, target) : f.words);
  // Spare cells become geometry, but the phrase always appears in full.
  const spare = Math.max(0, target - units.length);
  const shapes = new Set<number>();
  const wanted = Math.min(spare, Math.ceil(target * 0.22));
  while (shapes.size < wanted) shapes.add(rng.int(1, target - 1));
  const all = surfaces(f);
  let word = 0;
  let kind = rng.int(0, 3);
  let last = -1;
  cells.forEach((c, i) => {
    last = nextSurface(rng, all, last, 0.32);
    const [surface, ink] = all[last];
    // Painting background cells too covers the overlap left by the cell before.
    if (last !== 0 || !f.s.transparent) {
      f.ctx.fillStyle = surface;
      f.ctx.fillRect(c.x, c.y, c.w + 0.5, c.h + 0.5);
    }
    if (shapes.has(i)) geometry(f, kind++, c, ink);
    else textCell(f, units[word++ % units.length], c, ink, border);
  });
  cells.forEach((c) => frameCell(f, c, border));
}

function collide(f: Frame, rng: Rng, border: number) {
  const { ctx, w, h, u, s } = f;
  const all = surfaces(f);
  const chaos = f.p.chaos / 100;

  // Backdrop: one word broken into letters too large for the sheet.
  const glyphs = graphemes(rng.pick(f.words)).slice(0, 4);
  const cols = w > h * 1.2 ? glyphs.length : Math.min(2, glyphs.length);
  const rows = Math.ceil(glyphs.length / cols);
  const bleed = 0.12 * w;
  ctx.fillStyle = s.accent;
  const barW = w * rng.range(0.28, 0.5);
  ctx.fillRect(rng.chance(0.5) ? 0 : w - barW, 0, barW, h);
  glyphs.forEach((g, i) => {
    const cw = (w + bleed * 2) / cols;
    const ch = (h + bleed * 2) / rows;
    const x = -bleed + (i % cols) * cw;
    const y = -bleed + Math.floor(i / cols) * ch;
    drawInBox(ctx, s, g, x + cw * 0.03, y + ch * 0.03, cw * 0.94, ch * 0.94, { color: s.fg }, 1);
  });

  // Foreground: the phrase on slabs with hard offset shadows.
  const count = Math.min(5, Math.max(2, Math.round(f.p.density / 2)));
  const phrase = f.lines ?? partition(s, f.words, Math.min(count, f.words.length));
  const n = Math.max(count, phrase.length);
  const lines = Array.from({ length: n }, (_, i) => phrase[i % phrase.length]);
  const band = (h * 0.8) / n;
  lines.forEach((line, i) => {
    const slabH = Math.min(band * 0.78, h * 0.3) * (s.size / 100);
    const slabW = w * rng.range(0.72, 0.92) * Math.min(1.15, s.size / 100);
    const cx = w / 2 + (rng() - 0.5) * w * 0.16 * chaos;
    const cy = h * 0.1 + band * (i + 0.5) + (rng() - 0.5) * band * 0.2 * chaos;
    const tilt = ((rng() - 0.5) * 22 * chaos + s.rotation) * (Math.PI / 180);
    const [surface, ink] = all[(i + (n > 1 ? rng.int(0, 1) * 2 : 0)) % 3];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    const cell = { x: -slabW / 2, y: -slabH / 2, w: slabW, h: slabH };
    const shadow = Math.max(1.6 * u, border * 1.4);
    ctx.fillStyle = surface === s.fg ? s.accent : s.fg;
    ctx.fillRect(cell.x + shadow, cell.y + shadow, slabW, slabH);
    ctx.fillStyle = surface;
    ctx.fillRect(cell.x, cell.y, slabW, slabH);
    const pad = border / 2 + slabH * 0.12;
    drawInBox(ctx, s, line, cell.x + pad, cell.y + pad, slabW - pad * 2, slabH - pad * 2, { color: ink }, f.p.stretch / 100);
    if (border > 0) {
      ctx.strokeStyle = surface === s.fg ? s.bg : s.fg;
      ctx.lineWidth = border;
      ctx.strokeRect(cell.x, cell.y, slabW, slabH);
    }
    ctx.restore();
  });
  frameCell(f, { x: 0, y: 0, w, h }, border * 2);
}

export const brutalist: StyleDef = {
  id: 'brutalist',
  name: 'Brutalist',
  layouts: ['Stack', 'Slabs', 'Collide'],
  motion: false,
  params: [
    { key: 'density', label: 'Blocks', kind: 'range', min: 2, max: 10, step: 1 },
    { key: 'stretch', label: 'Stretch', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'border', label: 'Border', kind: 'range', min: 0, max: 5, step: 0.1, unit: '%' },
    { key: 'chaos', label: 'Unevenness', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
  ],
  defaults: {
    layout: 0, seed: 4, font: 'anton', weight: 400, size: 100, tracking: -10, rotation: 0, textCase: 'upper',
    bg: '#f6c700', fg: '#14120d', accent: '#e23b1c', transparent: false, phase: 0,
    params: { density: 4, stretch: 100, border: 1.6, chaos: 70 },
  },
  render(f) {
    const rng = createRng(f.s.seed);
    const border = f.p.border * f.u;
    if (f.s.layout === 2) collide(f, rng, border);
    else withCover(f, () => (f.s.layout === 0 ? stack : slabs)(f, rng, border));
  },
  randomize(rng, layout) {
    return {
      font: rng.pick(['anton', 'anton', 'inter', 'shoulders', 'unbounded', 'syne', 'mono'] as const),
      weight: rng.pick([800, 900]),
      size: rng.int(95, 112),
      tracking: rng.int(-40, 0),
      rotation: layout === 2 ? rng.int(-8, 8) : rng.pick([0, 0, 0, -5, 6]),
      textCase: rng.chance(0.85) ? 'upper' : 'lower',
      params: {
        density: layout === 1 ? rng.int(4, 9) : rng.int(3, 6),
        stretch: rng.pick([100, 100, 100, 70]),
        border: rng.pick([0, 0.8, 1.6, 2.6, 3.4]),
        chaos: rng.int(35, 100),
      },
    };
  },
};
