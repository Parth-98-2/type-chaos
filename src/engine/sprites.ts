import { applyFont, inkHeight, inkWidth, measure, REF } from './text';
import type { StyleDoc } from './types';

/** Sizes to pre-draw, in device pixels per em. Steps of √2 keep the scaling of any sprite small. */
const SIZES = [8, 11, 16, 23, 32, 45, 64, 91, 128, 181];
const PAD = 2;
const WIDTH = 2048;
const MAX_HEIGHT = 8192;

interface Cell { x: number; y: number; w: number; h: number; ox: number; oy: number }

export interface GlyphSheet {
  /**
   * Draws a glyph with its baseline origin at x, y, in the units of a REF-sized font.
   * Returns false when the glyph is too large on screen for a sprite: draw it as text instead.
   */
  draw(ctx: CanvasRenderingContext2D, glyph: string, color: string, devicePx: number, x: number, y: number): boolean;
}

let cached: { key: string; sheet: GlyphSheet | null } | null = null;

/**
 * Pre-drawn glyphs for motion. When every glyph changes size and angle on every frame, the
 * browser cannot reuse its own glyph cache; copying from a sheet avoids rasterizing them again.
 * Null when the text has too many distinct glyphs to fit.
 */
export function glyphSheet(s: StyleDoc, glyphs: string[], colors: string[]): GlyphSheet | null {
  const unique = [...new Set(glyphs)].filter((g) => g !== ' ');
  const inks = [...new Set(colors)];
  const key = [s.font, s.weight, s.tracking, inks.join(), unique.join('')].join('|');
  if (cached?.key !== key) cached = { key, sheet: build(s, unique, inks) };
  return cached.sheet;
}

function build(s: StyleDoc, glyphs: string[], colors: string[]): GlyphSheet | null {
  const cells = new Map<string, Cell[]>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const color of colors) for (const g of glyphs) cells.set(color + g, []);
  for (const size of SIZES) {
    for (const color of colors) {
      for (const g of glyphs) {
        const m = measure(s, g);
        const w = Math.ceil(inkWidth(m) * size) + PAD * 2;
        const h = Math.ceil(inkHeight(m) * size) + PAD * 2;
        if (x + w > WIDTH) {
          x = 0;
          y += row;
          row = 0;
        }
        cells.get(color + g)!.push({ x, y, w, h, ox: PAD + m.left * size, oy: PAD + m.asc * size });
        x += w;
        row = Math.max(row, h);
      }
    }
  }
  if (y + row > MAX_HEIGHT) return null;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = y + row;
  const sheet = canvas.getContext('2d')!;
  SIZES.forEach((size, level) => {
    applyFont(sheet, s, size);
    for (const color of colors) {
      sheet.fillStyle = color;
      for (const g of glyphs) {
        const c = cells.get(color + g)![level];
        sheet.fillText(g, c.x + c.ox, c.y + c.oy);
      }
    }
  });

  return {
    draw(ctx, glyph, color, devicePx, gx, gy) {
      const level = SIZES.findIndex((size) => size >= devicePx);
      if (level < 0) return false;
      const c = cells.get(color + glyph)![level];
      const u = REF / SIZES[level];
      ctx.drawImage(canvas, c.x, c.y, c.w, c.h, gx - c.ox * u, gy - c.oy * u, c.w * u, c.h * u);
      return true;
    },
  };
}
