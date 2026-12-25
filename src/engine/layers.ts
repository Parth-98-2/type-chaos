import type { Frame } from './types';

const pool = new Map<string, HTMLCanvasElement>();
/** Keeps offscreen work inside what browsers will allocate, even for a rotated 3x export. */
const MAX_AREA = 48e6;

export interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Device pixels per logical unit. */
  k: number;
}

/** A cleared offscreen canvas of w by h logical units, reused between frames by name. */
export function getLayer(name: string, w: number, h: number, scale: number): Layer {
  let canvas = pool.get(name);
  if (!canvas) pool.set(name, (canvas = document.createElement('canvas')));
  const k = Math.min(scale, Math.sqrt(MAX_AREA / (w * h)));
  const pw = Math.max(1, Math.ceil(w * k));
  const ph = Math.max(1, Math.ceil(h * k));
  const ctx = canvas.getContext('2d')!;
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  } else {
    ctx.reset();
  }
  ctx.setTransform(k, 0, 0, k, 0, 0);
  return { canvas, ctx, k };
}

/** Frees the pool. Used after an export, whose layers are many times preview size. */
export function releaseLayers() {
  for (const c of pool.values()) c.width = c.height = 0;
  pool.clear();
}

/** Bounding size of the artwork once rotated: the field a pattern must cover to leave no gaps. */
export function coverField(f: Frame): { fw: number; fh: number } {
  const a = (f.s.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return { fw: f.w * c + f.h * s, fh: f.w * s + f.h * c };
}

/** Runs `draw` with the origin at the artwork centre and the user's rotation applied. */
export function rotated(f: Frame, draw: () => void) {
  f.ctx.save();
  f.ctx.translate(f.w / 2, f.h / 2);
  f.ctx.rotate((f.s.rotation * Math.PI) / 180);
  draw();
  f.ctx.restore();
}
