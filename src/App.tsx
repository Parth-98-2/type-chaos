import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Artboard } from './components/Artboard';
import { Choice } from './components/controls';
import { Inspector } from './components/Inspector';
import { StyleRail } from './components/StyleRail';
import { exportPng } from './engine/export';
import type { Artwork } from './engine/render';
import { STYLE_LIST, STYLES } from './engine/styles';
import { FORMATS, type StyleId } from './engine/types';
import { useShortcuts, type Shortcuts } from './hooks/useShortcuts';
import { initialHistory, randomize, reducer, shuffleColors } from './state/project';

export function App() {
  const [history, dispatch] = useReducer(reducer, undefined, initialHistory);
  const { text, style, format, docs } = history.now;
  const doc = docs[style];
  const size = FORMATS.find((f) => f.id === format)!;
  const art = useMemo<Artwork>(() => ({ style, text, doc, w: size.w, h: size.h }), [style, text, doc, size]);

  const { motion } = STYLES[style];
  const [playing, setPlaying] = useState(false);
  const running = playing && motion;
  const phase = useRef(doc.phase);
  const scrubber = useRef<HTMLInputElement>(null);
  const showPhase = useCallback((value: number) => {
    if (scrubber.current) scrubber.current.value = String(value);
  }, []);

  // Runs before the artboard's scheduled draw, so a changed phase is picked up in the same frame.
  useEffect(() => {
    phase.current = doc.phase;
    showPhase(doc.phase);
  }, [doc.phase, style, showPhase]);

  const togglePlay = useCallback(() => {
    if (!motion) return;
    // Pausing keeps the frame on screen as part of the composition.
    if (playing) dispatch({ type: 'patch', patch: { phase: phase.current } });
    setPlaying(!playing);
  }, [motion, playing]);

  const [exportScale, setExportScale] = useState(2);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState('');
  const busy = useRef(false);
  const handleExport = useCallback(async () => {
    if (busy.current || !art.text.trim()) return;
    busy.current = true;
    setExporting(true);
    setStatus('');
    try {
      setStatus(`Saved ${await exportPng(art, exportScale, phase.current)}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'The export failed. Try 2x.');
    } finally {
      busy.current = false;
      setExporting(false);
    }
  }, [art, exportScale]);

  const pick = useCallback((id: StyleId) => dispatch({ type: 'style', style: id }), []);

  const shortcuts: Shortcuts = {
    r: () => dispatch(randomize()),
    c: () => dispatch(shuffleColors()),
    e: () => void handleExport(),
    ' ': togglePlay,
    'mod+z': () => dispatch({ type: 'undo' }),
    'mod+shift+z': () => dispatch({ type: 'redo' }),
    'mod+y': () => dispatch({ type: 'redo' }),
  };
  STYLE_LIST.forEach((s, i) => {
    shortcuts[String(i + 1)] = () => pick(s.id);
  });
  useShortcuts(shortcuts);

  return (
    <div className="app">
      <StyleRail active={style} docs={docs} text={text} onPick={pick} />
      <main>
        <Artboard art={art} playing={running} phase={phase} onFrame={showPhase} />
        <div className="bar">
          <Choice
            label="Format" value={format} onChange={(f) => dispatch({ type: 'format', format: f })}
            options={FORMATS.map((f) => ({ value: f.id, label: f.label }))}
          />
          <div className="transport" hidden={!motion}>
            <button type="button" onClick={togglePlay} title="Play or pause (Space)">{running ? 'Pause' : 'Play'}</button>
            <input
              ref={scrubber} type="range" min={0} max={0.999} step={0.001} defaultValue={doc.phase} aria-label="Motion position"
              onChange={(e) => {
                setPlaying(false);
                dispatch({ type: 'patch', patch: { phase: Number(e.target.value) }, group: 'phase' });
              }}
            />
          </div>
          <div className="undo">
            <button type="button" disabled={!history.past.length} title="Undo (Ctrl+Z)" onClick={() => dispatch({ type: 'undo' })}>Undo</button>
            <button type="button" disabled={!history.future.length} title="Redo (Ctrl+Shift+Z)" onClick={() => dispatch({ type: 'redo' })}>Redo</button>
          </div>
        </div>
      </main>
      <Inspector
        text={text} style={style} doc={doc} dispatch={dispatch}
        exportScale={exportScale} exporting={exporting} status={status} onScale={setExportScale} onExport={handleExport}
      />
    </div>
  );
}
