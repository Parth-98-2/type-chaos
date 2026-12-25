import { luminance, toRgb } from '../color';
import { getLayer, type Layer } from '../layers';
import { createRng, type Rng } from '../random';
import { drawBlock, fitBlock, scaleBlock, type Block } from '../text';
import type { Frame, StyleDef } from '../types';

type Draw = (ctx: CanvasRenderingContext2D, color: string) => void;

/** Motion advances in discrete jumps, the way a corrupted signal does. */
const JUMPS = 14;

/** Copies a band of device rows, displaced and optionally resized. */
function copy(to: Layer, from: Layer, x: number, y: number, w: number, h: number, dx: number, dy: number, dw = w, dh = h) {
  const k = from.k;
  const sy = Math.max(0, Math.round(y * k));
  const sh = Math.min(from.canvas.height - sy, Math.max(1, Math.round((y + h) * k) - sy));
  const sx = Math.max(0, Math.round(x * k));
  const sw = Math.min(from.canvas.width - sx, Math.max(1, Math.round(w * k)));
  if (sh <= 0 || sw <= 0) return;
  to.ctx.drawImage(from.canvas, sx, sy, sw, sh, Math.round(dx * k), Math.round(dy * k), Math.round(dw * k), dh === h ? sh : Math.round(dh * k));
}

const raw = (l: Layer) => l.ctx.setTransform(1, 0, 0, 1, 0, 0);

/**
 * Splits the primary colour into R, G and B plates and prints them out of register.
 * Where all three overlap, the original colour returns exactly.
 */
function separate(f: Frame, layer: Layer, split: number, draw: Draw) {
  const { s } = f;
  const [r, g, b] = toRgb(s.fg);
  const additive = luminance(s.fg) >= luminance(s.bg);
  const plates: [string, number, number, boolean][] = additive
    ? [[`rgb(${r},0,0)`, -1, -0.12, r > 8], [`rgb(0,${g},0)`, 0, 0, g > 8], [`rgb(0,0,${b})`, 1, 0.12, b > 8]]
    : [[`rgb(${r},255,255)`, -1, -0.12, r < 247], [`rgb(255,${g},255)`, 0, 0, g < 247], [`rgb(255,255,${b})`, 1, 0.12, b < 247]];
  const { ctx } = layer;
  ctx.save();
  ctx.globalCompositeOperation = additive ? 'lighter' : 'multiply';
  for (const [color, dx, dy, visible] of plates) {
    if (!visible) continue;
    ctx.save();
    ctx.translate(dx * split, dy * split);
    draw(ctx, color);
    ctx.restore();
  }
  ctx.restore();
}

/** Cuts the picture into uneven horizontal bands and knocks some of them sideways. */
function slice(f: Frame, to: Layer, from: Layer, rng: Rng, amount: number) {
  const n = f.p.slices;
  if (n === 0 || amount === 0) {
    copy(to, from, 0, 0, f.w, f.h, 0, 0);
    return;
  }
  const cuts = [0, ...Array.from({ length: n }, () => rng() * f.h).sort((a, b) => a - b), f.h];
  for (let i = 0; i < cuts.length - 1; i++) {
    const y = cuts[i];
    const h = cuts[i + 1] - y;
    const hit = rng.chance(0.55);
    // Cubed: most bands barely move, a few tear hard.
    const dx = hit ? (rng() * 2 - 1) ** 3 * amount : 0;
    copy(to, from, 0, y, f.w, h, dx, y);
  }
}

interface Scene {
  rng: Rng;
  split: number;
  shift: number;
}

function centred(f: Frame, b: Block, tall = 1): Draw {
  const a = (f.s.rotation * Math.PI) / 180;
  return (ctx, color) => {
    ctx.save();
    ctx.translate(f.w / 2, f.h / 2);
    ctx.rotate(a);
    ctx.scale(1, tall);
    drawBlock(ctx, f.s, b, -b.w / 2, -b.h / 2, { color }, 0.5);
    ctx.restore();
  };
}

const poster = (f: Frame, w = 0.88, h = 0.8) =>
  scaleBlock(fitBlock(f.s, f.words, f.lines, f.w * w, f.h * h, 1.1), f.s.size / 100);

/** A single accent plate, thrown further than the colour channels. */
function ghost(f: Frame, layer: Layer, scene: Scene, draw: Draw) {
  const { ctx } = layer;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 4; i++) ctx.rect(0, scene.rng() * f.h, f.w, scene.rng.range(0.03, 0.14) * f.h);
  ctx.clip();
  ctx.translate(scene.rng.pick([-1, 1]) * (scene.split * 2 + scene.shift * 0.2), 0);
  draw(ctx, f.s.accent);
  ctx.restore();
}

function tear(f: Frame, scene: Scene): Layer {
  const block = poster(f);
  // Wide settings are pulled upright so the signal fills the sheet.
  const tall = Math.min(1.9, Math.max(1, (f.h * 0.72 * (f.s.size / 100)) / block.h));
  const draw = centred(f, block, tall);
  const a = getLayer('glitch-a', f.w, f.h, f.scale);
  ghost(f, a, scene, draw);
  separate(f, a, scene.split, draw);
  const b = getLayer('glitch-b', f.w, f.h, f.scale);
  raw(b);
  slice(f, b, a, scene.rng, scene.shift);
  return b;
}

/** Duplicated layers: the block feeds back up and down the sheet, losing height each time. */
function feedback(f: Frame, scene: Scene): Layer {
  const { rng } = scene;
  const draw = centred(f, poster(f, 0.9, 0.42));
  const a = getLayer('glitch-a', f.w, f.h, f.scale);
  ghost(f, a, scene, draw);
  separate(f, a, scene.split, draw);
  const b = getLayer('glitch-b', f.w, f.h, f.scale);
  raw(b);
  const core = f.h * 0.46;
  const top = (f.h - core) / 2;
  for (const dir of [-1, 1]) {
    let edge = dir < 0 ? top : top + core;
    let h = core * 0.42;
    for (let i = 0; i < 7 && h > 0.6 * f.u; i++) {
      const y = dir < 0 ? edge - h : edge;
      const dx = (rng() * 2 - 1) * scene.shift * 0.28 * (i + 1) * 0.5;
      b.ctx.globalAlpha = Math.max(0.35, 1 - i * 0.1);
      copy(b, a, 0, top, f.w, core, dx, y, f.w, h);
      edge = dir < 0 ? y : y + h;
      h *= 0.68;
    }
  }
  b.ctx.globalAlpha = 1;
  copy(b, a, 0, top, f.w, core, 0, top);
  const c = getLayer('glitch-c', f.w, f.h, f.scale);
  raw(c);
  slice(f, c, b, rng, scene.shift * 0.6);
  return c;
}

/** The scan head sticks: one row of the text is dragged across the rest of the sheet. */
function smear(f: Frame, scene: Scene): Layer {
  const { rng } = scene;
  const block = poster(f, 0.88, 0.5);
  const up = rng.chance(0.35);
  const lift = ((up ? 1 : -1) * (f.h * 0.88 - block.h)) / 2;
  const body = centred(f, block);
  const draw: Draw = (ctx, color) => {
    ctx.save();
    ctx.translate(0, lift);
    body(ctx, color);
    ctx.restore();
  };
  const a = getLayer('glitch-a', f.w, f.h, f.scale);
  separate(f, a, scene.split, draw);
  const b = getLayer('glitch-b', f.w, f.h, f.scale);
  raw(b);
  const centre = f.h / 2 + lift;
  // Sample through a line of letters, not the space between two lines.
  const line = up ? 0 : block.lines.length - 1;
  const row = centre - block.h / 2 + block.asc * rng.range(0.35, 0.65) + line * block.lead;
  const start = up ? 0 : row;
  const run = up ? row : f.h - row;
  copy(b, a, 0, up ? row : 0, f.w, up ? f.h - row : row, 0, up ? row : 0);
  const cols = 90;
  const wave = rng() * 6.28;
  for (let i = 0; i < cols; i++) {
    const y0 = start + (run * i) / cols;
    const t = up ? 1 - i / cols : i / cols;
    const dx = Math.sin(t * 5 + wave) * scene.shift * 0.55 * t * t;
    copy(b, a, 0, row, f.w, 1 / a.k, dx, y0, f.w, run / cols + 1.5 / a.k);
  }
  const c = getLayer('glitch-c', f.w, f.h, f.scale);
  raw(c);
  slice(f, c, b, rng, scene.shift * 0.35);
  return c;
}

/** Macroblock errors: tiles land in the wrong place or decode at a fraction of their detail. */
function corrupt(f: Frame, scene: Scene): Layer {
  const { rng } = scene;
  const src = tear(f, { ...scene, shift: scene.shift * 0.45 });
  const out = getLayer('glitch-c', f.w, f.h, f.scale);
  raw(out);
  copy(out, src, 0, 0, f.w, f.h, 0, 0);
  const tile = 5 * f.u;
  const cols = Math.ceil(f.w / tile);
  const rows = Math.ceil(f.h / tile);
  const mosaic = getLayer('glitch-mosaic', cols * 4, rows * 4, 1);
  raw(mosaic);
  mosaic.ctx.imageSmoothingEnabled = true;
  mosaic.ctx.drawImage(src.canvas, 0, 0, f.w * src.k, f.h * src.k, 0, 0, (f.w / tile) * 4, (f.h / tile) * 4);
  out.ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < f.p.slices; i++) {
    const cw = rng.int(1, 7);
    const ch = rng.int(1, 3);
    const c = rng.int(0, Math.max(0, cols - cw));
    const r = rng.int(0, Math.max(0, rows - ch));
    const x = c * tile;
    const y = r * tile;
    const k = out.k;
    out.ctx.clearRect(Math.round(x * k), Math.round(y * k), Math.round(cw * tile * k), Math.round(ch * tile * k));
    if (rng.chance(0.5)) {
      out.ctx.drawImage(mosaic.canvas, c * 4, r * 4, cw * 4, ch * 4, Math.round(x * k), Math.round(y * k), Math.round(cw * tile * k), Math.round(ch * tile * k));
    } else {
      const jump = rng.int(-3, 3) * tile * Math.min(1, scene.shift / (12 * f.u));
      copy(out, src, Math.max(0, Math.min(f.w - cw * tile, x + jump)), y, cw * tile, ch * tile, x, y);
    }
  }
  out.ctx.imageSmoothingEnabled = true;
  return out;
}

function scanlines(f: Frame, layer: Layer) {
  const amount = f.p.scan / 100;
  if (amount === 0) return;
  const { ctx } = layer;
  ctx.setTransform(layer.k, 0, 0, layer.k, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = `rgba(0,0,0,${amount})`;
  const pitch = 0.8 * f.u;
  ctx.beginPath();
  for (let y = 0; y < f.h; y += pitch) ctx.rect(0, y, f.w, pitch * 0.42);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

/** Dropouts gather in bursts instead of spreading evenly, as they do on tape. */
function noise(f: Frame, rng: Rng) {
  const amount = f.p.noise / 100;
  if (amount === 0) return;
  const { ctx, w, h, u, s } = f;
  const bursts = Array.from({ length: 6 }, () => ({ y: rng() * h, r: rng.range(1, 7) * u }));
  for (const color of [s.fg, s.bg, s.accent]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    const n = Math.round(amount * (color === s.accent ? 160 : 620));
    for (let i = 0; i < n; i++) {
      const burst = rng.pick(bursts);
      const loose = rng.chance(0.3);
      const y = loose ? rng() * h : burst.y + (rng() + rng() - 1) * burst.r;
      const len = rng() ** 4 * 9 * u + 0.3 * u;
      ctx.rect(rng() * w - len / 2, y, len, 0.3 * u);
    }
    ctx.fill();
  }
}

export const glitch: StyleDef = {
  id: 'glitch',
  name: 'Glitch',
  layouts: ['Tear', 'Feedback', 'Smear', 'Corrupt'],
  motion: true,
  params: [
    { key: 'split', label: 'RGB split', kind: 'range', min: 0, max: 6, step: 0.1, unit: '%' },
    { key: 'slices', label: 'Fragments', kind: 'range', min: 0, max: 60, step: 1 },
    { key: 'shift', label: 'Displacement', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'scan', label: 'Scanlines', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'noise', label: 'Noise', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
  ],
  defaults: {
    layout: 0, seed: 21, font: 'inter', weight: 900, size: 100, tracking: -40, rotation: 0, textCase: 'upper',
    bg: '#0f0f10', fg: '#f4f2ec', accent: '#ff4a1c', transparent: false, phase: 0,
    params: { split: 1.4, slices: 22, shift: 55, scan: 35, noise: 35 },
  },
  render(f) {
    const jump = Math.floor(f.s.phase * JUMPS) % JUMPS;
    const rng = createRng(f.s.seed + jump * 7919);
    const scene: Scene = { rng, split: f.p.split * f.u, shift: (f.p.shift / 100) * 46 * f.u };
    const layer = [tear, feedback, smear, corrupt][f.s.layout](f, scene);
    scanlines(f, layer);
    f.ctx.drawImage(layer.canvas, 0, 0, layer.canvas.width / layer.k, layer.canvas.height / layer.k);
    noise(f, createRng(f.s.seed + 1 + jump * 104729));
  },
  randomize(rng) {
    return {
      font: rng.pick(['inter', 'anton', 'mono', 'shoulders', 'unbounded', 'syne'] as const),
      weight: rng.pick([700, 800, 900]),
      size: rng.int(92, 104),
      tracking: rng.int(-45, 0),
      rotation: rng.pick([0, 0, 0, 0, -6, 5, -12]),
      textCase: rng.chance(0.8) ? 'upper' : 'lower',
      phase: rng(),
      params: {
        split: Math.round(rng.range(0.6, 2.8) * 10) / 10,
        slices: rng.int(10, 40),
        shift: rng.int(25, 75),
        scan: rng.pick([0, 20, 35, 60]),
        noise: rng.int(10, 65),
      },
    };
  },
};
