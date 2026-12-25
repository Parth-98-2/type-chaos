import type { FontId } from './types';

export interface FontDef {
  id: FontId;
  name: string;
  family: string;
  fallback: string;
  min: number;
  max: number;
}

export const FONTS: FontDef[] = [
  { id: 'inter', name: 'Inter Tight', family: 'Inter Tight Variable', fallback: 'Helvetica, Arial, sans-serif', min: 100, max: 900 },
  { id: 'anton', name: 'Anton', family: 'Anton', fallback: 'Impact, sans-serif', min: 400, max: 400 },
  { id: 'shoulders', name: 'Big Shoulders', family: 'Big Shoulders Variable', fallback: 'Impact, sans-serif', min: 100, max: 900 },
  { id: 'unbounded', name: 'Unbounded', family: 'Unbounded Variable', fallback: 'Arial Black, sans-serif', min: 200, max: 900 },
  { id: 'syne', name: 'Syne', family: 'Syne Variable', fallback: 'Arial, sans-serif', min: 400, max: 800 },
  { id: 'fraunces', name: 'Fraunces', family: 'Fraunces Variable', fallback: 'Georgia, serif', min: 100, max: 900 },
  { id: 'instrument', name: 'Instrument Serif', family: 'Instrument Serif', fallback: 'Georgia, serif', min: 400, max: 400 },
  { id: 'mono', name: 'JetBrains Mono', family: 'JetBrains Mono Variable', fallback: 'Consolas, monospace', min: 100, max: 800 },
];

const byId = new Map(FONTS.map((f) => [f.id, f]));

export const fontDef = (id: FontId): FontDef => byId.get(id) ?? FONTS[0];

export function clampWeight(id: FontId, weight: number): number {
  const f = fontDef(id);
  return Math.min(f.max, Math.max(f.min, weight));
}

export function fontCss(id: FontId, weight: number, px: number): string {
  const f = fontDef(id);
  return `${clampWeight(id, weight)} ${px}px "${f.family}", ${f.fallback}`;
}

/** True when canvas can draw `text` in this font right now. */
export function fontReady(id: FontId, weight: number, text: string): boolean {
  return document.fonts.check(fontCss(id, weight, 100), text || 'A');
}

/** Loads the character subsets `text` needs. Never rejects: a missing font falls back. */
export async function loadFont(id: FontId, weight: number, text: string): Promise<void> {
  try {
    await document.fonts.load(fontCss(id, weight, 100), text || 'A');
  } catch {
    // The CSS fallback stack takes over.
  }
}
