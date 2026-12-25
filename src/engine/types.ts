import type { Rng } from './random';

export type StyleId = 'swiss' | 'brutalist' | 'kinetic' | 'liquid' | 'glitch';
export type FontId = 'inter' | 'anton' | 'shoulders' | 'unbounded' | 'syne' | 'fraunces' | 'instrument' | 'mono';
export type FormatId = 'poster' | 'square' | 'story' | 'wide';
export type TextCase = 'typed' | 'upper' | 'lower';

export interface Palette {
  bg: string;
  fg: string;
  accent: string;
}

/** Everything that defines one composition, except the words and the format. */
export interface StyleDoc extends Palette {
  layout: number;
  seed: number;
  font: FontId;
  weight: number;
  /** Percent of the size the layout would choose by itself. */
  size: number;
  /** Thousandths of an em. */
  tracking: number;
  /** Degrees. */
  rotation: number;
  textCase: TextCase;
  transparent: boolean;
  /** Position in the motion loop, 0 to 1. */
  phase: number;
  params: Record<string, number>;
}

export interface ParamDef {
  key: string;
  label: string;
  kind: 'range' | 'toggle';
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Layout indexes that use this parameter. Omitted means all of them. */
  layouts?: number[];
}

/** What a style's renderer receives. Coordinates are logical units, never device pixels. */
export interface Frame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** 1% of the short side. */
  u: number;
  /** Device pixels per logical unit. */
  scale: number;
  /** Set while motion plays: trade a little edge detail for frame rate. */
  draft: boolean;
  s: StyleDoc;
  p: Record<string, number>;
  /** Phrase on one line, with case applied. */
  text: string;
  words: string[];
  /** Line breaks the user typed. Null when there are none. */
  lines: string[] | null;
}

export interface StyleDef {
  id: StyleId;
  name: string;
  layouts: string[];
  params: ParamDef[];
  /** Whether `phase` changes the picture. */
  motion: boolean;
  defaults: StyleDoc;
  render(frame: Frame): void;
  /** New layout, type and parameters within ranges that stay legible. */
  randomize(rng: Rng, layout: number): Partial<StyleDoc>;
}

export interface Format {
  id: FormatId;
  label: string;
  w: number;
  h: number;
}

export const FORMATS: Format[] = [
  { id: 'poster', label: '4:5', w: 1200, h: 1500 },
  { id: 'square', label: '1:1', w: 1200, h: 1200 },
  { id: 'story', label: '9:16', w: 1080, h: 1920 },
  { id: 'wide', label: '16:9', w: 1600, h: 900 },
];
