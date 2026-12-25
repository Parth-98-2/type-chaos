import { coverField, rotated } from '../layers';
import { createRng } from '../random';
import { drawBlock, drawInBox, fitBlock, inkHeight, inkWidth, measure, scaleBlock, verses, type Paint } from '../text';
import type { Frame, StyleDef } from '../types';

const TAU = Math.PI * 2;

/** Colour for the i-th repeat. Repeats every 3, so motion that shifts by 3 loops cleanly. */
const cycle = (f: Frame, i: number) => ((((i + f.s.seed) % 3) + 3) % 3 === 0 ? f.s.accent : f.s.fg);

/** A stable share of repeats is drawn as outline instead of fill. */
function paintFor(f: Frame, i: number, key: number): Paint {
  const j = ((key % 3) + 3) % 3;
  const outlined = [0.85, 0.2, 0.5][(j + f.s.seed) % 3] <= f.p.outline / 100;
  return { color: cycle(f, i), outline: outlined ? 0.28 * f.u : undefined };
}

/** Full-bleed rows whose heights breathe along a travelling wave. */
function cascade(f: Frame) {
  const { s, p, ctx } = f;
  const rng = createRng(s.seed);
  const { fw, fh } = coverField(f);
  const n = p.repeats;
  const amp = p.amplitude / 100;
  const waves = rng.pick([1, 1, 2]);
  const opposite = rng.chance(0.6);
  const slide = rng.range(0.1, 0.5);
  const heights = Array.from({ length: n }, (_, i) => 1 + 0.92 * amp * Math.sin(TAU * ((i / n) * waves + s.phase)));
  const total = heights.reduce((a, b) => a + b, 0);
  const m = measure(s, f.text);
  const px = ((fh / n) * 0.9 * (s.size / 100)) / inkHeight(m);
  const inkW = inkWidth(m) * px;
  const unit = inkW + px * 0.32;
  const angle = Math.tan((p.twist * Math.PI) / 180) * 0.5;

  rotated(f, () => {
    ctx.transform(1, 0, -angle, 1, 0, 0);
    let y = -fh / 2;
    const reach = fw / 2 + Math.abs(angle) * fh;
    for (let i = 0; i < n; i++) {
      const rowH = (heights[i] / total) * fh;
      const dir = opposite && i % 2 ? -1 : 1;
      const drift = Math.sin(TAU * ((i / n) * waves + s.phase)) * slide * amp + dir * s.phase;
      let x = -inkW / 2 + ((drift % 1) - 1) * unit;
      while (x > -reach) x -= unit;
      for (; x < reach; x += unit) {
        if (x + unit < -reach) continue;
        drawInBox(ctx, s, f.text, x, y + rowH * 0.05, inkW, rowH * 0.9, paintFor(f, i, i));
      }
      y += rowH;
    }
  });
}

/** Repeats swung around a pivot like a long exposure of a rotating line. */
function orbit(f: Frame) {
  const { s, p, ctx } = f;
  const rng = createRng(s.seed);
  const n = p.repeats;
  const amp = p.amplitude / 100;
  const lines = verses(s, f.words, 9);
  const widest = Math.max(...lines.map((l) => inkWidth(measure(s, l))));
  const tallest = Math.max(...lines.map((l) => inkHeight(measure(s, l))));
  const outer = (Math.hypot(f.w, f.h) + Math.min(f.w, f.h)) * 0.27;
  const inner = Math.min(f.w, f.h) * rng.range(0.06, 0.14);
  const px = Math.min((outer * 0.86 - inner) / widest, (Math.min(f.w, f.h) * 0.3) / tallest) * (s.size / 100);
  const lobes = rng.int(2, 4);
  rotated(f, () => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const line = lines[i % lines.length];
      const m = measure(s, line);
      const pulse = 1 + amp * 0.42 * Math.sin(TAU * (lobes * t + s.phase));
      ctx.save();
      ctx.rotate(TAU * (t + s.phase));
      ctx.translate(inner * pulse, 0);
      ctx.rotate((p.twist * Math.PI) / 180);
      const w = inkWidth(m) * px * pulse;
      const h = Math.min(inkHeight(m) * px, ((TAU * (inner + w * 0.6)) / n) * 1.25);
      drawInBox(ctx, s, line, 0, -h / 2, w, h, paintFor(f, i, i));
      ctx.restore();
    }
  });
}

/** Concentric frames of running text that zoom toward the viewer. */
function tunnel(f: Frame) {
  const { s, p, ctx } = f;
  const { fw, fh } = coverField(f);
  const n = Math.max(5, Math.round(p.repeats * 0.7));
  const ratio = 0.035 ** (1 / n);
  const twist = (p.twist * Math.PI) / 180;
  const sway = (p.amplitude / 100) * 0.05;
  const lines = verses(s, f.words, 11);
  const start = 1.02 * (1 + Math.min(1, Math.abs(twist) * n * 0.2) * 0.5);
  rotated(f, () => {
    for (let k = -3; k <= n + 3; k++) {
      const t = k - s.phase * 3;
      const scale = start * ratio ** t;
      const w = fw * scale;
      const h = fh * scale;
      const band = (Math.min(w, h) * (1 - ratio)) / 2;
      const th = band * 0.84 * Math.min(1.15, s.size / 100);
      if (th < 0.35 * f.u) break;
      ctx.save();
      ctx.translate(Math.sin(t * 0.55) * sway * f.w, Math.cos(t * 0.55) * sway * f.h);
      ctx.rotate(twist * t);
      const paint = paintFor(f, k, k);
      for (let side = 0; side < 4; side++) {
        const line = lines[side % lines.length];
        const m = measure(s, line);
        const px = th / inkHeight(m);
        const unit = (inkWidth(m) + 0.35) * px;
        const len = side % 2 ? h : w;
        const off = side % 2 ? w : h;
        const run = len - band;
        const count = Math.max(1, Math.round(run / unit));
        const step = run / count;
        ctx.save();
        ctx.rotate((side * Math.PI) / 2);
        for (let i = 0; i < count; i++) {
          drawInBox(ctx, s, line, -len / 2 + i * step, -off / 2, step - 0.3 * px, th, paint);
        }
        ctx.restore();
      }
      ctx.restore();
    }
  });
}

/** One block dragged along an arc, each step occluding the last. */
function echo(f: Frame) {
  const { s, p, ctx, w, h, u } = f;
  const rng = createRng(s.seed);
  const n = p.repeats;
  const amp = p.amplitude / 100;
  const heading = rng() * TAU + s.phase * TAU;
  const bend = rng.pick([-1, 1]) * rng.range(0.4, 1.3);
  const travel = Math.min(w, h) * 0.55 * amp;
  const block = scaleBlock(fitBlock(s, f.words, f.lines, w * 0.74, h * 0.6), s.size / 100);
  const point = (t: number): [number, number] => {
    const a = heading + bend * (t - 0.5);
    return [Math.cos(a) * travel * (t - 0.32), Math.sin(a) * travel * (t - 0.32)];
  };
  rotated(f, () => {
    for (let i = n - 1; i >= 0; i--) {
      const t = i / Math.max(1, n - 1);
      const [x, y] = point(t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(((p.twist * Math.PI) / 180) * t * 2);
      const k = 1 - 0.25 * t * amp;
      ctx.scale(k, k);
      const at = [-block.w / 2, -block.h / 2] as const;
      if (i === 0) {
        drawBlock(ctx, s, block, ...at, { color: s.bg, outline: 1.1 * u }, 0.5);
        drawBlock(ctx, s, block, ...at, { color: s.fg }, 0.5);
      } else if (paintFor(f, i, i).outline) {
        drawBlock(ctx, s, block, ...at, { color: s.bg }, 0.5);
        drawBlock(ctx, s, block, ...at, { color: cycle(f, i), outline: 0.3 * u }, 0.5);
      } else {
        drawBlock(ctx, s, block, ...at, { color: s.bg, outline: 0.7 * u }, 0.5);
        drawBlock(ctx, s, block, ...at, { color: i % 2 ? s.accent : s.fg }, 0.5);
      }
      ctx.restore();
    }
  });
}

export const kinetic: StyleDef = {
  id: 'kinetic',
  name: 'Kinetic',
  layouts: ['Cascade', 'Orbit', 'Tunnel', 'Echo'],
  motion: true,
  params: [
    { key: 'repeats', label: 'Repeats', kind: 'range', min: 4, max: 40, step: 1 },
    { key: 'amplitude', label: 'Amplitude', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
    { key: 'twist', label: 'Twist', kind: 'range', min: -30, max: 30, step: 1, unit: '°' },
    { key: 'outline', label: 'Outlines', kind: 'range', min: 0, max: 100, step: 1, unit: '%' },
  ],
  defaults: {
    layout: 0, seed: 3, font: 'inter', weight: 900, size: 100, tracking: -30, rotation: -8, textCase: 'upper',
    bg: '#1238d6', fg: '#f3f1ea', accent: '#ff7a59', transparent: false, phase: 0.1,
    params: { repeats: 11, amplitude: 80, twist: 0, outline: 0 },
  },
  render(f) {
    [cascade, orbit, tunnel, echo][f.s.layout](f);
  },
  randomize(rng, layout) {
    const ranges = [[7, 18], [10, 26], [12, 26], [8, 26]] as const;
    const twist = [rng.int(-20, 20), rng.int(-24, 24), rng.pick([0, 0, 2, 4, -3, -6]), rng.int(-12, 12)][layout];
    return {
      font: rng.pick(['inter', 'anton', 'shoulders', 'unbounded', 'syne', 'fraunces', 'mono'] as const),
      weight: rng.pick([700, 800, 900]),
      size: rng.int(90, 112),
      tracking: rng.int(-40, 0),
      rotation: layout === 3 ? rng.int(-14, 14) : rng.pick([0, 0, -8, 12, -24, 45, 90, -45]),
      textCase: rng.chance(0.75) ? 'upper' : 'lower',
      phase: rng(),
      params: {
        repeats: rng.int(ranges[layout][0], ranges[layout][1]),
        amplitude: rng.int(45, 100),
        twist,
        outline: rng.pick([0, 0, 25, 55]),
      },
    };
  },
};
