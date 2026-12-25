import { releaseLayers } from './layers';
import { prepareArtwork, renderArtwork, type Artwork } from './render';

export function exportName(art: Artwork, scale: number): string {
  const slug = art.text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `type-chaos_${art.style}_${slug || 'untitled'}_${art.w * scale}x${art.h * scale}.png`;
}

/** Re-renders the artwork at full resolution and downloads it. Returns the filename. */
export async function exportPng(art: Artwork, scale: number, phase: number): Promise<string> {
  await prepareArtwork(art);
  const canvas = document.createElement('canvas');
  canvas.width = art.w * scale;
  canvas.height = art.h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not create a canvas that large. Try 2x.');
  try {
    renderArtwork(ctx, art, scale, phase);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('This browser could not encode an image that large. Try 2x.');
    const name = exportName(art, scale);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return name;
  } finally {
    canvas.width = canvas.height = 0;
    releaseLayers();
  }
}
