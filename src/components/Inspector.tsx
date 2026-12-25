import { memo, type Dispatch } from 'react';
import { PALETTES } from '../engine/color';
import { clampWeight, fontDef, FONTS } from '../engine/fonts';
import { STYLES } from '../engine/styles';
import type { StyleDoc, StyleId, TextCase } from '../engine/types';
import { EXAMPLES, MAX_TEXT, randomize, shuffleColors, type Action } from '../state/project';
import { Choice, Section, Slider, Swatch, Toggle } from './controls';

interface Props {
  text: string;
  style: StyleId;
  doc: StyleDoc;
  exportScale: number;
  exporting: boolean;
  status: string;
  dispatch: Dispatch<Action>;
  onScale(scale: number): void;
  onExport(): void;
}

const CASES: { value: TextCase; label: string }[] = [
  { value: 'typed', label: 'As typed' },
  { value: 'upper', label: 'UPPER' },
  { value: 'lower', label: 'lower' },
];

export const Inspector = memo(function Inspector({
  text, style, doc, exportScale, exporting, status, dispatch, onScale, onExport,
}: Props) {
  const def = STYLES[style];
  const font = fontDef(doc.font);
  const patch = (p: Partial<StyleDoc>, group?: string) => dispatch({ type: 'patch', patch: p, group });

  return (
    <aside className="inspector" aria-label="Settings">
      <div className="controls">
        <section className="copy">
          <label htmlFor="words">Type your text here</label>
          <textarea
            id="words" rows={3} maxLength={MAX_TEXT} value={text} placeholder="Type anything…" spellCheck={false}
            onChange={(e) => dispatch({ type: 'text', text: e.target.value, group: 'text' })}
          />
          <p>Or try one of these</p>
          <div className="examples" aria-label="Example phrases" role="group">
            {EXAMPLES.map((t) => (
              <button key={t} type="button" onClick={() => dispatch({ type: 'text', text: t })}>{t}</button>
            ))}
          </div>
        </section>

        <Section title="Composition">
          <Choice
            label="Layout" value={doc.layout} onChange={(layout) => patch({ layout })}
            options={def.layouts.map((label, value) => ({ label, value }))}
          />
          {def.params.filter((p) => !p.layouts || p.layouts.includes(doc.layout)).map((p) =>
            p.kind === 'toggle' ? (
              <Toggle key={p.key} label={p.label} value={!!doc.params[p.key]} onChange={(v) => dispatch({ type: 'param', key: p.key, value: v ? 1 : 0 })} />
            ) : (
              <Slider
                key={p.key} label={p.label} value={doc.params[p.key]} min={p.min} max={p.max} step={p.step} unit={p.unit}
                onChange={(value) => dispatch({ type: 'param', key: p.key, value })}
              />
            ),
          )}
        </Section>

        <Section title="Type">
          <div className="fonts" role="radiogroup" aria-label="Font">
            {FONTS.map((f) => (
              <label key={f.id} style={{ fontFamily: `"${f.family}", ${f.fallback}`, fontWeight: Math.min(700, f.max) }}>
                <input type="radio" name="font" checked={f.id === doc.font} onChange={() => patch({ font: f.id, weight: clampWeight(f.id, doc.weight) })} />
                <span>{f.name}</span>
              </label>
            ))}
          </div>
          <Slider
            label="Weight" value={clampWeight(doc.font, doc.weight)} min={font.min} max={font.max} step={10}
            disabled={font.min === font.max} onChange={(weight) => patch({ weight }, 'weight')}
          />
          <Slider label="Size" value={doc.size} min={30} max={200} unit="%" onChange={(size) => patch({ size }, 'size')} />
          <Slider label="Spacing" value={doc.tracking} min={-100} max={400} step={5} onChange={(tracking) => patch({ tracking }, 'tracking')} />
          <Slider label="Rotation" value={doc.rotation} min={-180} max={180} unit="°" onChange={(rotation) => patch({ rotation }, 'rotation')} />
          <Choice label="Case" value={doc.textCase} options={CASES} onChange={(textCase) => patch({ textCase })} />
        </Section>

        <Section title="Colour" action={<button type="button" className="link" title="Shuffle colours (C)" onClick={() => dispatch(shuffleColors())}>Shuffle</button>}>
          <Swatch label="Background" value={doc.bg} disabled={doc.transparent} onChange={(bg) => patch({ bg }, 'bg')} />
          <Swatch label="Primary" value={doc.fg} onChange={(fg) => patch({ fg }, 'fg')} />
          <Swatch label="Accent" value={doc.accent} onChange={(accent) => patch({ accent }, 'accent')} />
          <div className="palettes" role="group" aria-label="Palettes">
            {PALETTES.map((p) => (
              <button
                key={p.bg + p.fg} type="button" aria-label={`Palette ${p.bg}, ${p.fg}, ${p.accent}`}
                aria-pressed={p.bg === doc.bg && p.fg === doc.fg && p.accent === doc.accent}
                style={{ background: `linear-gradient(90deg, ${p.bg} 0 50%, ${p.fg} 50% 78%, ${p.accent} 78%)` }}
                onClick={() => patch({ ...p })}
              />
            ))}
          </div>
          <Toggle label="Transparent background" value={doc.transparent} onChange={(transparent) => patch({ transparent })} />
        </Section>
      </div>

      <footer className="actions">
        <button type="button" className="primary" title="Randomize (R)" onClick={() => dispatch(randomize())}>Randomize</button>
        <button type="button" title="Reset this style to its defaults" onClick={() => dispatch({ type: 'reset' })}>Reset</button>
        <div className="export">
          <button type="button" title="Export PNG (E)" disabled={exporting || text.trim() === ''} onClick={onExport}>
            {exporting ? 'Exporting…' : 'Export PNG'}
          </button>
          <Choice label="Export resolution" value={exportScale} onChange={onScale} options={[{ value: 2, label: '2×' }, { value: 3, label: '3×' }]} />
        </div>
        <p role="status">{status}</p>
      </footer>
    </aside>
  );
});
