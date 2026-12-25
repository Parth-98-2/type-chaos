import type { Palette } from './types';

export type RGB = [number, number, number];

export function toRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Whichever candidate reads best on `surface`. */
export function readable(surface: string, ...candidates: string[]): string {
  return candidates.reduce((best, c) => (contrast(surface, c) > contrast(surface, best) ? c : best));
}

/** Accepts "#abc", "abc", "#aabbcc". Returns null for anything else. */
export function parseHex(value: string): string | null {
  const v = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(v)) return `#${v}`;
  if (/^[0-9a-f]{3}$/.test(v)) return `#${[...v].map((c) => c + c).join('')}`;
  return null;
}

/** Every pair keeps at least 4.5:1 between background and primary. */
export const PALETTES: Palette[] = [
  { bg: '#e8e6df', fg: '#111111', accent: '#e0301e' },
  { bg: '#e0301e', fg: '#fff6ea', accent: '#111111' },
  { bg: '#1238d6', fg: '#f3f1ea', accent: '#ff7a59' },
  { bg: '#f6c700', fg: '#14120d', accent: '#e23b1c' },
  { bg: '#0f0f10', fg: '#f4f2ec', accent: '#ff4a1c' },
  { bg: '#f3c6d3', fg: '#7a0f1f', accent: '#1d5b3f' },
  { bg: '#123c2b', fg: '#f2d7e0', accent: '#ff6b3d' },
  { bg: '#ffffff', fg: '#0a0a0a', accent: '#0047ff' },
  { bg: '#c9d3dc', fg: '#101c3a', accent: '#f04e23' },
  { bg: '#3a1030', fg: '#ffb8a1', accent: '#f0e14a' },
  { bg: '#ff8fb8', fg: '#1a1208', accent: '#0b46c9' },
  { bg: '#0b1f4b', fg: '#e9f0ff', accent: '#f5b700' },
  { bg: '#9ed8c6', fg: '#1c1430', accent: '#e5381f' },
  { bg: '#5a2a16', fg: '#f7d9b0', accent: '#8fb8ff' },
  { bg: '#d7e021', fg: '#16161a', accent: '#6a2bd9' },
  { bg: '#16161a', fg: '#d9c7ff', accent: '#e8ff52' },
  { bg: '#ff5a2b', fg: '#1a0d08', accent: '#f7e7d2' },
  { bg: '#ddd3ec', fg: '#2a1463', accent: '#ef5a24' },
];
