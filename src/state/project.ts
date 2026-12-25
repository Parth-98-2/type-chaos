import { contrast, PALETTES } from '../engine/color';
import { clampWeight } from '../engine/fonts';
import { createRng, newSeed } from '../engine/random';
import { STYLE_LIST, STYLES } from '../engine/styles';
import type { FormatId, Palette, StyleDoc, StyleId } from '../engine/types';

export interface Project {
  text: string;
  format: FormatId;
  style: StyleId;
  /** Each style keeps its own settings, so switching away and back loses nothing. */
  docs: Record<StyleId, StyleDoc>;
}

export interface History {
  now: Project;
  past: Project[];
  future: Project[];
  /** Identifies the control being dragged, so one drag is one undo step. */
  group: string | null;
  at: number;
}

export type Action =
  | { type: 'text'; text: string; group?: string }
  | { type: 'format'; format: FormatId }
  | { type: 'style'; style: StyleId }
  | { type: 'patch'; patch: Partial<StyleDoc>; group?: string }
  | { type: 'param'; key: string; value: number }
  | { type: 'randomize'; seed: number }
  | { type: 'colors'; seed: number }
  | { type: 'reset' }
  | { type: 'undo' }
  | { type: 'redo' };

const LIMIT = 200;
const GROUP_MS = 900;

export const initialHistory = (): History => ({
  now: {
    text: 'Type Chaos',
    format: 'poster',
    style: 'swiss',
    docs: Object.fromEntries(STYLE_LIST.map((s) => [s.id, s.defaults])) as Record<StyleId, StyleDoc>,
  },
  past: [],
  future: [],
  group: null,
  at: 0,
});

function pickPalette(seed: number, current: Palette): Palette {
  const rng = createRng(seed);
  const p = rng.pick(PALETTES.filter((c) => c.bg !== current.bg && c.bg !== current.fg));
  // Inverting is only safe where the accent still separates from the new ground.
  return rng.chance(0.3) && contrast(p.fg, p.accent) > 1.9 ? { bg: p.fg, fg: p.bg, accent: p.accent } : p;
}

export function randomizeDoc(style: StyleId, doc: StyleDoc, seed: number): StyleDoc {
  const def = STYLES[style];
  const rng = createRng(seed);
  const layout = (doc.layout + rng.int(1, def.layouts.length - 1)) % def.layouts.length;
  const next: StyleDoc = {
    ...doc,
    ...def.randomize(rng, layout),
    ...pickPalette(seed ^ 0x5f3759df, doc),
    layout,
    seed: rng.int(1, 1e6),
  };
  next.weight = clampWeight(next.font, next.weight);
  return next;
}

function apply(p: Project, a: Action): Project {
  const doc = p.docs[p.style];
  const put = (patch: Partial<StyleDoc>): Project => ({ ...p, docs: { ...p.docs, [p.style]: { ...doc, ...patch } } });
  switch (a.type) {
    case 'text':
      return a.text === p.text ? p : { ...p, text: a.text };
    case 'format':
      return a.format === p.format ? p : { ...p, format: a.format };
    case 'style':
      return a.style === p.style ? p : { ...p, style: a.style };
    case 'patch':
      return put(a.patch);
    case 'param':
      return put({ params: { ...doc.params, [a.key]: a.value } });
    case 'randomize':
      return put(randomizeDoc(p.style, doc, a.seed));
    case 'colors':
      return put(pickPalette(a.seed, doc));
    case 'reset':
      return put(STYLES[p.style].defaults);
    default:
      return p;
  }
}

export function reducer(h: History, a: Action): History {
  if (a.type === 'undo') {
    if (!h.past.length) return h;
    return { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.now, ...h.future], group: null, at: 0 };
  }
  if (a.type === 'redo') {
    if (!h.future.length) return h;
    return { now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1), group: null, at: 0 };
  }
  const now = apply(h.now, a);
  if (now === h.now) return h;
  const group = a.type === 'param' ? `param:${a.key}` : 'group' in a ? a.group ?? null : null;
  const time = Date.now();
  const merge = group !== null && group === h.group && time - h.at < GROUP_MS;
  return { now, past: merge ? h.past : [...h.past, h.now].slice(-LIMIT), future: [], group, at: time };
}

export const randomize = (): Action => ({ type: 'randomize', seed: newSeed() });
export const shuffleColors = (): Action => ({ type: 'colors', seed: newSeed() });

export const MAX_TEXT = 240;

export const EXAMPLES = [
  'Type Chaos',
  'Less but louder',
  'NOISE',
  'Form follows feeling',
  'Slow down, look twice',
  'The grid is a suggestion',
];
