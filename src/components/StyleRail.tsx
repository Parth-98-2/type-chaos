import { memo, useEffect, useMemo, useRef } from 'react';
import { prepareArtwork, renderArtwork, type Artwork } from '../engine/render';
import { STYLE_LIST } from '../engine/styles';
import type { StyleDef, StyleDoc, StyleId } from '../engine/types';

const W = 1200;
const H = 860;
const PX = 340;

interface ThumbProps {
  def: StyleDef;
  doc: StyleDoc;
  text: string;
  active: boolean;
  index: number;
  onPick(id: StyleId): void;
}

/** A real render of the user's own words in this style, not a stock picture. */
const Thumb = memo(function Thumb({ def, doc, text, active, index, onPick }: ThumbProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = useMemo<Artwork>(() => ({ style: def.id, doc, text: text.trim() || 'Type', w: W, h: H }), [def, doc, text]);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      await prepareArtwork(art);
      const ctx = ref.current?.getContext('2d');
      if (!stale && ctx) renderArtwork(ctx, art, PX / W);
    }, 140);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [art]);

  return (
    <button type="button" className="thumb" aria-pressed={active} onClick={() => onPick(def.id)} title={`${def.name} (${index + 1})`}>
      <canvas ref={ref} width={PX} height={Math.round((PX * H) / W)} className={doc.transparent ? 'is-clear' : ''} aria-hidden="true" />
      <span>{def.name}</span>
    </button>
  );
});

interface Props {
  active: StyleId;
  docs: Record<StyleId, StyleDoc>;
  text: string;
  onPick(id: StyleId): void;
}

export const StyleRail = memo(function StyleRail({ active, docs, text, onPick }: Props) {
  return (
    <nav className="rail" aria-label="Style">
      <h1>Type Chaos</h1>
      <div className="thumbs">
        {STYLE_LIST.map((def, i) => (
          <Thumb key={def.id} def={def} index={i} doc={docs[def.id]} text={text} active={def.id === active} onPick={onPick} />
        ))}
      </div>
    </nav>
  );
});
