import { fontReady, loadFont } from './fonts';
import { STYLES } from './styles';
import { applyCase, clearMetrics, toWords } from './text';
import type { StyleDoc, StyleId } from './types';

export interface Artwork {
  style: StyleId;
  text: string;
  doc: StyleDoc;
  w: number;
  h: number;
}

/**
 * Draws the artwork at `scale` device pixels per logical unit. Preview, thumbnails and export
 * all come through here, which is what keeps them identical.
 */
export function renderArtwork(ctx: CanvasRenderingContext2D, art: Artwork, scale: number, phase = art.doc.phase, draft = false) {
  const { w, h } = art;
  const s = phase === art.doc.phase ? art.doc : { ...art.doc, phase };
  ctx.reset();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (!s.transparent) {
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, w, h);
  }
  const cased = applyCase(art.text, s.textCase);
  const words = toWords(cased);
  if (words.length === 0) return;
  const typed = cased.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean);
  STYLES[art.style].render({
    ctx, w, h, scale, draft, s,
    u: Math.min(w, h) / 100,
    p: s.params,
    text: words.join(' '),
    words,
    lines: typed.length > 1 ? typed : null,
  });
}

const casedText = (art: Artwork) => applyCase(art.text, art.doc.textCase);

export const artworkReady = (art: Artwork) => fontReady(art.doc.font, art.doc.weight, casedText(art));

export async function prepareArtwork(art: Artwork): Promise<void> {
  if (artworkReady(art)) return;
  await loadFont(art.doc.font, art.doc.weight, casedText(art));
  clearMetrics();
}
