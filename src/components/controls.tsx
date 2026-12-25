import { memo, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { parseHex } from '../engine/color';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange(value: number): void;
}

/** A range with an editable number beside it, for both sweeping and exact entry. */
export function Slider({ label, value, min, max, step = 1, unit = '', disabled, onChange }: SliderProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const n = Number(draft?.replace(',', '.'));
    if (draft !== null && draft.trim() !== '' && Number.isFinite(n)) {
      const snapped = Math.round(n / step) * step;
      onChange(Number(Math.min(max, Math.max(min, snapped)).toFixed(3)));
    }
    setDraft(null);
  };
  const fill = max === min ? 0 : ((value - min) / (max - min)) * 100;
  return (
    <div className={`slider${disabled ? ' is-off' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
        style={{ '--fill': `${fill}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="num">
        <input
          type="text" inputMode="decimal" aria-label={`${label} value`} disabled={disabled}
          value={draft ?? String(value)}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
              setDraft(null);
              onChange(Number(Math.min(max, Math.max(min, next)).toFixed(3)));
            }
          }}
        />
        {unit && <i>{unit}</i>}
      </span>
    </div>
  );
}

interface ChoiceProps<T extends string | number> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange(value: T): void;
}

/** One-of-many as a row of words. Native radios underneath, so arrow keys work. */
export function Choice<T extends string | number>({ label, value, options, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend className="sr">{label}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange(value: boolean): void }) {
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

interface SwatchProps {
  label: string;
  value: string;
  disabled?: boolean;
  onChange(value: string): void;
}

export const Swatch = memo(function Swatch({ label, value, disabled, onChange }: SwatchProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={`swatch${disabled ? ' is-off' : ''}`}>
      <input type="color" aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
      <input
        type="text" aria-label={`${label} hex`} spellCheck={false} maxLength={7} disabled={disabled}
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value);
          const hex = e.target.value.replace('#', '').length === 6 ? parseHex(e.target.value) : null;
          if (hex) onChange(hex);
        }}
        onBlur={() => {
          const hex = draft === null ? null : parseHex(draft);
          if (hex) onChange(hex);
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </div>
  );
});

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
