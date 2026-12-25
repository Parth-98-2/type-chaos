import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { artworkReady, prepareArtwork, renderArtwork, type Artwork } from '../engine/render';

interface Props {
  art: Artwork;
  playing: boolean;
  /** Live loop position. Kept outside React state so playback causes no re-renders. */
  phase: RefObject<number>;
  onFrame(phase: number): void;
}

const LOOP_MS = 9000;

export function Artboard({ art, playing, phase, onFrame }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(art);
  const frame = useRef(0);
  const [room, setRoom] = useState({ w: 0, h: 0, dpr: 1 });

  const fit = Math.min(room.w / art.w, room.h / art.h);
  const cssW = Math.max(0, Math.floor(art.w * fit));
  const cssH = Math.max(0, Math.round((cssW * art.h) / art.w));

  const draw = useCallback((draft = false) => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx || el.width < 2) return;
    renderArtwork(ctx, latest.current, el.width / latest.current.w, phase.current, draft);
  }, [phase]);

  /** Collapses any number of requests into one draw on the next frame. */
  const schedule = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => draw());
  }, [draw]);

  useLayoutEffect(() => {
    const el = stage.current!;
    const read = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      setRoom((r) => (r.w === w && r.h === h && r.dpr === dpr ? r : { w, h, dpr }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    window.addEventListener('resize', read);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', read);
    };
  }, []);

  // Resizing clears a canvas, so size and repaint before the browser shows it.
  useLayoutEffect(() => {
    const el = canvas.current!;
    const w = Math.round(cssW * room.dpr);
    const h = Math.round(cssH * room.dpr);
    if (el.width === w && el.height === h) return;
    el.width = w;
    el.height = h;
    latest.current = art;
    draw();
  }, [cssW, cssH, room.dpr, art, draw]);

  useEffect(() => {
    let stale = false;
    const commit = () => {
      if (stale) return;
      latest.current = art;
      schedule();
    };
    // Until a new font arrives, the previous picture stays up instead of flashing a fallback.
    if (artworkReady(art)) commit();
    else void prepareArtwork(art).then(commit);
    return () => {
      stale = true;
    };
  }, [art, schedule]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    if (!playing) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      phase.current = (phase.current + Math.min(100, now - last) / LOOP_MS) % 1;
      last = now;
      draw(true);
      onFrame(phase.current);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, draw, onFrame, phase]);

  const empty = art.text.trim() === '';
  return (
    <div className="stage" ref={stage}>
      <div className={`sheet${art.doc.transparent ? ' is-clear' : ''}`} style={{ width: cssW, height: cssH }}>
        <canvas ref={canvas} role="img" aria-label={empty ? 'Empty artwork' : `Artwork: ${art.text}`} />
        {empty && <p style={{ color: art.doc.transparent ? '#111' : art.doc.fg }}>Type something to begin.</p>}
      </div>
    </div>
  );
}
