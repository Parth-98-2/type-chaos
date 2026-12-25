import { useEffect, useRef } from 'react';

export type Shortcuts = Record<string, () => void>;

const typing = (el: Element | null) =>
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement && el.type !== 'range' && el.type !== 'checkbox');

/** Single-key commands, plus mod+z and mod+shift+z. Silent while the user is typing. */
export function useShortcuts(map: Shortcuts) {
  const latest = useRef(map);
  latest.current = map;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.repeat || typing(document.activeElement)) return;
      const mod = e.ctrlKey || e.metaKey;
      let key = e.key.toLowerCase();
      if (mod) key = `mod+${e.shiftKey ? 'shift+' : ''}${key}`;
      // Space belongs to whichever button or checkbox has focus.
      if (key === ' ' && document.activeElement?.matches('button, summary, input[type=checkbox]')) return;
      const run = latest.current[key];
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
