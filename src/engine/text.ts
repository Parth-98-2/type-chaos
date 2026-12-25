import { fontCss } from './fonts';
import type { StyleDoc, TextCase } from './types';

type Ctx = CanvasRenderingContext2D;

/** Ink bounds and advance for a run, all per 1px of font size. */
export interface Metrics {
  adv: number;
  left: number;
  right: number;
  asc: number;
  desc: number;
}

/** The one font size used for measuring, and for drawing text that is sized by transform. */
export const REF = 200;
const EPS = 1e-3;
const probe = document.createElement('canvas').getContext('2d')!;
const nativeTracking = 'letterSpacing' in probe;
const cache = new Map<string, Metrics>();
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** Call after a font finishes loading: earlier measurements used the fallback. */
export const clearMetrics = () => cache.clear();

export function graphemes(text: string): string[] {
  return segmenter ? Array.from(segmenter.segment(text), (g) => g.segment) : Array.from(text);
}

export function applyCase(text: string, mode: TextCase): string {
  if (mode === 'upper') return text.toUpperCase();
  return mode === 'lower' ? text.toLowerCase() : text;
}

const MAX_WORD = 20;

/** Splits into words, cutting any single word too long to set at poster scale. */
export function toWords(text: string): string[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => {
      const g = graphemes(word);
      if (g.length <= MAX_WORD) return [word];
      const parts = Math.ceil(g.length / 12);
      const size = Math.ceil(g.length / parts);
      return Array.from({ length: parts }, (_, i) => g.slice(i * size, (i + 1) * size).join('')).filter(Boolean);
    });
}

export function applyFont(ctx: Ctx, s: StyleDoc, px: number) {
  ctx.font = fontCss(s.font, s.weight, px);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (nativeTracking) ctx.letterSpacing = `${(s.tracking / 1000) * px}px`;
}

export function measure(s: StyleDoc, text: string): Metrics {
  const key = `${s.font}|${s.weight}|${s.tracking}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  applyFont(probe, s, REF);
  const m = probe.measureText(text);
  const extra = nativeTracking ? 0 : (s.tracking / 1000) * graphemes(text).length;
  const result: Metrics = {
    adv: Math.max(EPS, m.width / REF + extra),
    left: m.actualBoundingBoxLeft / REF,
    right: m.actualBoundingBoxRight / REF + extra,
    asc: m.actualBoundingBoxAscent / REF,
    desc: m.actualBoundingBoxDescent / REF,
  };
  if (result.left + result.right < EPS) result.right = result.adv - result.left;
  if (result.asc + result.desc < EPS) result.asc = 0.7;
  if (cache.size > 6000) cache.clear();
  cache.set(key, result);
  return result;
}

export const inkWidth = (m: Metrics) => Math.max(EPS, m.left + m.right);
export const inkHeight = (m: Metrics) => Math.max(EPS, m.asc + m.desc);

export type Paint = { color: string; outline?: number };

/** Draws one run with its baseline origin at x, y. The font must already be applied. */
function run(ctx: Ctx, s: StyleDoc, text: string, x: number, y: number, px: number, outline: boolean) {
  const put = (t: string, tx: number) => (outline ? ctx.strokeText(t, tx, y) : ctx.fillText(t, tx, y));
  if (nativeTracking || s.tracking === 0) return put(text, x);
  let pen = x;
  for (const g of graphemes(text)) {
    put(g, pen);
    pen += measure(s, g).adv * px;
  }
}

function setPaint(ctx: Ctx, paint: Paint) {
  if (paint.outline) {
    ctx.strokeStyle = paint.color;
    ctx.lineWidth = paint.outline;
    ctx.lineJoin = 'round';
  } else {
    ctx.fillStyle = paint.color;
  }
}

/** Draws a run so that its ink, not its advance box, starts exactly at x. */
export function drawRun(ctx: Ctx, s: StyleDoc, text: string, x: number, baseline: number, px: number, paint: Paint) {
  if (px < 0.2) return;
  applyFont(ctx, s, px);
  setPaint(ctx, paint);
  run(ctx, s, text, x + measure(s, text).left * px, baseline, px, !!paint.outline);
}

/**
 * Fits a run's ink into a box. stretch 1 distorts it to fill both axes, 0 keeps its proportions.
 */
export function drawInBox(
  ctx: Ctx, s: StyleDoc, text: string,
  x: number, y: number, w: number, h: number,
  paint: Paint, stretch = 1, zoom = 1,
) {
  if (w <= 0.5 || h <= 0.5) return;
  const m = measure(s, text);
  const fx = w / inkWidth(m);
  const fy = h / inkHeight(m);
  const fit = Math.min(fx, fy);
  const px = (fit + (fy - fit) * stretch) * zoom;
  const sx = ((fit + (fx - fit) * stretch) * zoom) / px;
  if (px < 0.2) return;
  const tw = inkWidth(m) * px * sx;
  const th = inkHeight(m) * px;
  ctx.save();
  ctx.translate(x + (w - tw) / 2, y + (h - th) / 2);
  // One font size for every box, scaled by the transform. Browsers then reuse the glyph
  // outlines, which keeps motion smooth when box sizes change on every frame.
  const k = px / REF;
  ctx.scale(sx * k, k);
  applyFont(ctx, s, REF);
  // Widened letters would widen their outline too, until it filled the counters.
  setPaint(ctx, paint.outline ? { ...paint, outline: paint.outline / (k * Math.max(1, sx)) } : paint);
  run(ctx, s, text, m.left * REF, m.asc * REF, REF, !!paint.outline);
  ctx.restore();
}

/** Splits words into n lines while keeping the widest line as narrow as possible. */
export function partition(s: StyleDoc, words: string[], n: number): string[] {
  const count = words.length;
  if (n >= count) return words.slice();
  const space = Math.max(0.1, measure(s, 'n n').adv - 2 * measure(s, 'n').adv);
  const sum = [0];
  words.forEach((w, i) => sum.push(sum[i] + measure(s, w).adv + space));
  const best: number[][] = Array.from({ length: n + 1 }, () => new Array(count + 1).fill(Infinity));
  const cut: number[][] = Array.from({ length: n + 1 }, () => new Array(count + 1).fill(0));
  best[0][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = k; i <= count; i++) {
      for (let j = k - 1; j < i; j++) {
        const cost = Math.max(best[k - 1][j], sum[i] - sum[j]);
        if (cost < best[k][i]) {
          best[k][i] = cost;
          cut[k][i] = j;
        }
      }
    }
  }
  const lines: string[] = [];
  for (let k = n, i = count; k > 0; k--) {
    const j = cut[k][i];
    lines.unshift(words.slice(j, i).join(' '));
    i = j;
  }
  return lines;
}

/** Cuts a long phrase into lines no wider than about maxEm, for layouts that repeat a single line. */
export function verses(s: StyleDoc, words: string[], maxEm: number): string[] {
  const width = measure(s, words.join(' ')).adv;
  return partition(s, words, Math.min(words.length, Math.max(1, Math.ceil(width / maxEm))));
}

export interface Block {
  lines: string[];
  px: number;
  /** Baseline to baseline, in logical units. */
  lead: number;
  asc: number;
  desc: number;
  w: number;
  h: number;
}

/** Turns fixed lines into a measured block at the largest size that fits the box. */
export function fitLines(s: StyleDoc, lines: string[], boxW: number, boxH: number, leading: number): Block {
  const ms = lines.map((l) => measure(s, l));
  const asc = Math.max(...ms.map((m) => m.asc));
  const desc = Math.max(0, ms[ms.length - 1].desc);
  // Lines with descenders need air that all-caps settings do not.
  const drop = ms.length > 1 ? Math.max(...ms.slice(0, -1).map((m) => m.desc)) : 0;
  const pitch = Math.max(asc * leading, asc + drop * 1.06);
  const width = Math.max(...ms.map(inkWidth));
  const height = (lines.length - 1) * pitch + asc + desc;
  const px = Math.min(boxW / width, boxH / Math.max(EPS, height));
  return { lines, px, lead: pitch * px, asc: asc * px, desc: desc * px, w: width * px, h: height * px };
}

/** Tries every sensible line count and keeps the one that sets largest. */
export function fitBlock(
  s: StyleDoc, words: string[], forced: string[] | null,
  boxW: number, boxH: number, leading = 1.12, maxLines = 12,
): Block {
  if (forced) return fitLines(s, forced, boxW, boxH, leading);
  let best: Block | null = null;
  for (let n = 1; n <= Math.min(words.length, maxLines); n++) {
    const block = fitLines(s, partition(s, words, n), boxW, boxH, leading);
    if (!best || block.px > best.px) best = block;
  }
  return best!;
}

/** Draws a block whose top-left ink corner is x, y. */
export function drawBlock(
  ctx: Ctx, s: StyleDoc, b: Block, x: number, y: number,
  paint: Paint | ((line: number) => Paint), align: 0 | 0.5 | 1 = 0,
) {
  b.lines.forEach((line, i) => {
    const lw = inkWidth(measure(s, line)) * b.px;
    drawRun(ctx, s, line, x + (b.w - lw) * align, y + b.asc + i * b.lead, b.px, typeof paint === 'function' ? paint(i) : paint);
  });
}

export function scaleBlock(b: Block, k: number): Block {
  return { lines: b.lines, px: b.px * k, lead: b.lead * k, asc: b.asc * k, desc: b.desc * k, w: b.w * k, h: b.h * k };
}

/** Pen positions (per 1px) before each grapheme, kerning included. Last entry is the full advance. */
export function advances(s: StyleDoc, text: string): { glyphs: string[]; pos: number[] } {
  const glyphs = graphemes(text);
  const pos = [0];
  let prefix = '';
  for (const g of glyphs) {
    prefix += g;
    pos.push(measure(s, prefix).adv);
  }
  return { glyphs, pos };
}
