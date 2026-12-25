import { coverField, getLayer, rotated, type Layer } from '../layers';
import { createRng } from '../random';
import { glyphSheet } from '../sprites';
import { advances, applyFont, drawInBox, inkHeight, measure, partition, REF, verses } from '../text';
import type { Frame, StyleDef } from '../types';

const TAU = Math.PI * 2;

/** Paints a finished device-pixel layer, centred on the artwork and rotated with it. */
function stamp(f: Frame, layer: Layer, fw: number, fh: number) {
  rotated(f, () => f.ctx.drawImage(layer.canvas, -fw / 2, -fh / 2, layer.canvas.width / layer.k, layer.canvas.height / layer.k));
}

/** Rows poured between shared wavy boundaries, so every letter bends to fit its neighbours. */
function swell(f: Frame) {
  const { s, p, u } = f;
  const rng = createRng(s.seed);
  const { fw, fh } = coverField(f);
  const margin = (1 - s.size / 100) * 0.5;
  const n = p.density;
  let lines = f.lines ?? partition(s, f.words, Math.min(n, f.words.length));
  if (lines.length < n) {
    const base = lines;
    lines = Array.from({ length: n }, (_, i) => base[i % base.length]);
  }
  const count = lines.length;
  const rowH = (fh * (1 - margin * 2)) / count;
  const freq = p.frequency;
  const step = rng.pick([0.5, 0.36, 0.22]);
  const skew = rng();
  const amp = (p.amplitude / 100) * rowH * 0.62;
  const bound = (j: number, x: number) => {
    const t = x / fw;
    const edge = j === 0 || j === count ? 0.22 : 1;
    const a = Math.sin(TAU * (t * freq + s.phase + j * step + skew));
    const b = Math.sin(TAU * (t * freq * 0.5 - s.phase + j * step * 1.7 + skew * 3));
    return fh * margin + j * rowH + amp * edge * (a * 0.75 + b * 0.25);
  };
  const out = getLayer('liquid-out', fw, fh, f.scale);
  const k = out.k;
  const gap = 0.9 * u;
  out.ctx.setTransform(1, 0, 0, 1, 0, 0);
  lines.forEach((line, j) => {
    const src = getLayer('liquid-src', fw, rowH * 1.4, f.scale);
    const inset = fw * margin + 1.2 * u;
    const color = (j + (s.seed % 2)) % Math.max(2, Math.min(3, count)) === 1 ? s.accent : s.fg;
    drawInBox(src.ctx, s, line, inset, 0, fw - inset * 2, rowH * 1.4, { color });
    const strip = Math.max(1, Math.round(k)) * (f.draft ? 2 : 1);
    for (let px = 0; px < out.canvas.width; px += strip) {
      const x = px / k;
      const top = bound(j, x) + gap / 2;
      const height = Math.max(rowH * 0.1, bound(j + 1, x) - gap / 2 - top);
      out.ctx.drawImage(src.canvas, px, 0, strip, src.canvas.height, px, top * k, strip, height * k);
    }
  });
  stamp(f, out, fw, fh);
}

/** A page of running text pushed sideways and up by two interfering waves. */
function current(f: Frame) {
  const { s, p, u } = f;
  const rng = createRng(s.seed);
  const cover = coverField(f);
  const ampY = (p.amplitude / 100) * 9 * u;
  const ampX = (p.amplitude / 100) * 7 * u;
  const fw = cover.fw + ampX * 2.6;
  const fh = cover.fh + ampY * 2.6;
  const rows = Math.max(3, Math.round(p.density * 1.6));
  const rowH = fh / rows;
  const m = measure(s, f.text);
  const px = ((rowH * 0.86) / inkHeight(m)) * (s.size / 100);
  const unit = (m.adv + 0.3) * px;
  const src = getLayer('liquid-src', fw, fh, f.scale);
  const offset = rng.range(0.15, 0.5);
  for (let i = 0; i < rows; i++) {
    applyFont(src.ctx, s, px);
    src.ctx.fillStyle = (i + s.seed) % 4 === 0 ? s.accent : s.fg;
    const base = i * rowH + (rowH + (m.asc - m.desc) * px) / 2;
    const shift = (((i * offset) % 1) + (i % 2 ? s.phase : -s.phase)) % 1;
    for (let x = (shift - 1) * unit; x < fw; x += unit) {
      drawInBox(src.ctx, s, f.text, x + m.left * px, base - m.asc * px, (m.left + m.right) * px, inkHeight(m) * px, {
        color: src.ctx.fillStyle as string,
      });
    }
  }
  const phase = [rng(), rng(), rng()];
  const freq = p.frequency;
  const k = src.k;
  const strip = Math.max(1, Math.round(k)) * (f.draft ? 2 : 1);
  const mid = getLayer('liquid-mid', fw, fh, f.scale);
  mid.ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let x = 0; x < src.canvas.width; x += strip) {
    const t = x / k / f.w;
    const dy = ampY * (0.72 * Math.sin(TAU * (t * freq + s.phase + phase[0])) + 0.28 * Math.sin(TAU * (t * freq * 2.3 - s.phase + phase[1])));
    mid.ctx.drawImage(src.canvas, x, 0, strip, src.canvas.height, x, dy * k, strip, src.canvas.height);
  }
  const out = getLayer('liquid-out', fw, fh, f.scale);
  out.ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = 0; y < src.canvas.height; y += strip) {
    const t = y / k / f.h;
    const dx = ampX * Math.sin(TAU * (t * freq * 0.8 + s.phase + phase[2]));
    out.ctx.drawImage(mid.canvas, 0, y, src.canvas.width, strip, dx * k, y, src.canvas.width, strip);
  }
  stamp(f, out, fw, fh);
}

interface Track {
  glyphs: string[];
  pos: number[];
  /** Pen distance between the starts of two repeats, per 1px. */
  loop: number;
}

function track(f: Frame, text: string): Track {
  const a = advances(f.s, text);
  return { ...a, loop: a.pos[a.pos.length - 1] + 0.4 };
}

/** Concentric lines of text with radii that ripple outward. */
function rings(f: Frame) {
  const { s, p, ctx, u } = f;
  const rng = createRng(s.seed);
  const off = rng.pick([[0, 0], [0, 0], [-0.28, -0.3], [0.3, 0.28], [0, 0.42]]);
  const cx = off[0] * f.w;
  const cy = off[1] * f.h;
  const reach = Math.hypot(f.w / 2 + Math.abs(cx), f.h / 2 + Math.abs(cy)) * 1.1;
  const n = p.density + 2;
  const grow = rng.range(1, 1.18);
  const lobes = Math.max(1, Math.round(p.frequency * 2));
  const amp = (p.amplitude / 100) * 0.13;
  const lag = rng.range(0.03, 0.12);
  const lines = verses(s, f.words, 14);
  const tracks = lines.map((l) => track(f, l));
  const m = measure(s, f.text);
  const mid = (m.asc - m.desc) / 2;
  let ringH = (Math.min(f.w, f.h) / 2 / n) * 1.35;
  let r = ringH * 0.9;
  ctx.save();
  ctx.translate(f.w / 2 + cx, f.h / 2 + cy);
  ctx.rotate((s.rotation * Math.PI) / 180);
  for (let i = 0; r < reach && i < 90; i++) {
    const tr = tracks[i % tracks.length];
    const mean = r + ringH / 2;
    // Neighbouring rings ripple out of step, so cap the ripple before they collide.
    const swing = Math.min(amp, (0.24 * ringH) / (mean * 2 * Math.sin(Math.PI * lag)));
    const wobble = (a: number) => mean * (1 + swing * Math.sin(lobes * a + i * lag * TAU + TAU * s.phase));
    const px = ((ringH * 0.8) / inkHeight(m)) * (s.size / 100);
    const repeats = Math.max(1, Math.ceil((TAU * mean) / (tr.loop * px) - 0.3));
    // Whole repeats only: the ring closes without a seam.
    const perEm = TAU / (repeats * tr.loop);
    // Innermost rings may be too short for the phrase, so shrink rather than overlap.
    const size = Math.min(px, perEm * mean * 1.12);
    const spin = (i % 2 ? -1 : 1) * TAU * s.phase + i * 0.7;
    applyFont(ctx, s, size);
    for (let c = 0; c < repeats; c++) {
      ctx.fillStyle = (i + s.seed) % 3 === 0 ? s.accent : s.fg;
      tr.glyphs.forEach((g, j) => {
        if (g === ' ') return;
        const half = (tr.pos[j + 1] - tr.pos[j]) / 2;
        const a = (c * tr.loop + tr.pos[j] + half) * perEm + spin;
        const rad = wobble(a);
        const slope = (wobble(a + 0.01) - wobble(a - 0.01)) / 0.02 / rad;
        ctx.save();
        ctx.translate(Math.cos(a) * rad, Math.sin(a) * rad);
        ctx.rotate(a + Math.PI / 2 - Math.atan(slope));
        ctx.fillText(g, -half * size, mid * size);
        ctx.restore();
      });
    }
    r += ringH;
    ringH = Math.max(0.8 * u, ringH * grow);
  }
  ctx.restore();
}

/** One unbroken line spiralling out of a point, growing as it goes. */
function spiral(f: Frame) {
  const { s, p, ctx, u } = f;
  const rng = createRng(s.seed);
  const tr = track(f, f.text);
  const m = measure(s, f.text);
  const mid = (m.asc - m.desc) / 2;
  const turn = 1 + 2.6 / (p.density + 1);
  const b = Math.log(turn) / TAU;
  const dir = rng.chance(0.75) ? 1 : -1;
  const lobes = Math.max(1, Math.round(p.frequency * 2));
  const amp = (p.amplitude / 100) * 0.11;
  const ox = rng.pick([0, 0, -0.18, 0.18]) * f.w;
  const oy = rng.pick([0, 0, -0.16, 0.16]) * f.h;
  const reach = Math.hypot(f.w / 2 + Math.abs(ox), f.h / 2 + Math.abs(oy)) * 1.25;
  // Glyph height tracks the gap to the next turn of the spiral.
  const fill = ((turn - 1) / Math.sqrt(turn)) * 0.76 * (s.size / 100) / inkHeight(m);
  ctx.save();
  ctx.translate(f.w / 2 + ox, f.h / 2 + oy);
  ctx.rotate((s.rotation * Math.PI) / 180 + TAU * s.phase);
  // Every glyph has its own size. Setting that as a font size makes the browser build a new
  // font instance per glyph, so the font is set once and the transform does the sizing.
  applyFont(ctx, s, REF);
  const base = ctx.getTransform();
  const colors = [s.accent, s.fg, s.fg];
  const sheet = f.draft ? glyphSheet(s, tr.glyphs, colors) : null;
  let theta = 0;
  let pen = 0;
  let repeat = 0;
  for (let guard = 0; guard < 9000; guard++) {
    const r0 = 2.2 * u * Math.exp(b * theta);
    if (r0 > reach) break;
    const j = pen % tr.glyphs.length;
    const px = r0 * fill;
    const adv = (tr.pos[j + 1] - tr.pos[j] + (j === tr.glyphs.length - 1 ? 0.4 : 0)) * px;
    const dTheta = adv / r0;
    const a = theta + ((tr.pos[j + 1] - tr.pos[j]) * px) / 2 / r0;
    const rad = 2.2 * u * Math.exp(b * a) * (1 + amp * Math.sin(lobes * a + TAU * s.phase));
    if (tr.glyphs[j] !== ' ') {
      const slope = b + (amp * lobes * Math.cos(lobes * a + TAU * s.phase)) / (1 + amp * Math.sin(lobes * a + TAU * s.phase));
      // Mirrored spirals set text on the inside of the curve so it still reads left to right.
      const turned = dir * (a + Math.PI / 2 - Math.atan(slope));
      const k = px / REF;
      const cos = Math.cos(turned) * k;
      const sin = Math.sin(turned) * k;
      ctx.setTransform(base);
      ctx.transform(cos, sin, -sin, cos, Math.cos(a * dir) * rad, Math.sin(a * dir) * rad);
      const color = colors[(repeat + s.seed) % 3];
      const x = (-(tr.pos[j + 1] - tr.pos[j]) / 2) * REF;
      if (!sheet?.draw(ctx, tr.glyphs[j], color, px * f.scale, x, mid * REF)) {
        ctx.fillStyle = color;
        ctx.fillText(tr.glyphs[j], x, mid * REF);
      }
    }
    theta += dTheta;
    pen++;
    if (pen % tr.glyphs.length === 0) repeat++;
  }
  ctx.restore();
}

export const liquid: StyleDef = {
  id: 'liquid',
  name: 'Liquid',
  layouts: ['Swell', 'Current', 'Rings', 'Spiral'],
  motion: true,
  params: [
    { key: 'amplitude', label: 'Distortion', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'frequency', label: 'Frequency', kind: 'range', min: 0.5, max: 4, step: 0.1 },
    { key: 'density', label: 'Density', kind: 'range', min: 2, max: 14, step: 1 },
  ],
  defaults: {
    layout: 0, seed: 8, font: 'syne', weight: 800, size: 100, tracking: -10, rotation: 0, textCase: 'upper',
    bg: '#f3c6d3', fg: '#7a0f1f', accent: '#1d5b3f', transparent: false, phase: 0.18,
    params: { amplitude: 80, frequency: 1, density: 5 },
  },
  render(f) {
    [swell, current, rings, spiral][f.s.layout](f);
  },
  randomize(rng, layout) {
    const density = [rng.int(3, 7), rng.int(4, 9), rng.int(4, 9), rng.int(3, 8)][layout];
    return {
      font: rng.pick(['syne', 'fraunces', 'unbounded', 'inter', 'anton', 'instrument', 'shoulders'] as const),
      weight: rng.pick([600, 700, 800, 900]),
      size: layout === 0 ? 100 : rng.int(92, 106),
      tracking: rng.int(-20, 20),
      rotation: layout < 2 ? rng.pick([0, 0, 0, -10, 14, -20]) : rng.int(-180, 180),
      textCase: rng.chance(0.6) ? 'upper' : 'lower',
      phase: rng(),
      params: {
        amplitude: rng.int(40, 95),
        frequency: Math.round(rng.range(0.6, layout === 1 ? 1.8 : 2.2) * 10) / 10,
        density,
      },
    };
  },
};
