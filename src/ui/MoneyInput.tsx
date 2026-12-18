import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { groupDigits, liveGroup } from './format';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'> & {
  /** Controlled text, shown as is: start it with groupDigits(amount). Leave out to use defaultValue. */
  value?: string;
  defaultValue?: string | number;
  onChange?: (text: string) => void;
};

/** Put the caret after `digits` digits of the input's text. */
function caretAfterDigits(el: HTMLInputElement, digits: number) {
  let pos = 0;
  while (pos < el.value.length && digits > 0) if (/\d/.test(el.value[pos++])) digits--;
  el.setSelectionRange(pos, pos);
}

/**
 * Amount input that groups thousands with dots while typing ("1500000" → "1.500.000"), the way
 * amounts show elsewhere. Shortcuts the user types (50k, 1,5tr) stay as typed; parseMoney reads both.
 */
export function MoneyInput({ value, defaultValue, onChange, ...rest }: Props) {
  const [own, setOwn] = useState(() => groupDigits(defaultValue ?? ''));
  const text = value !== undefined ? value : own;
  const ref = useRef<HTMLInputElement>(null);
  // Were the dots in the current text put there by this input (not typed by the user)?
  const ours = useRef(groupDigits(text) === text);
  // Caret after a regroup: keep it after the same number of digits as before.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && caret.current != null && document.activeElement === el) caretAfterDigits(el, caret.current);
    caret.current = null;
  });
  return (
    <input
      inputMode="decimal"
      {...rest}
      ref={ref}
      value={text}
      onChange={(e) => {
        const el = e.target;
        const raw = el.value;
        const next = liveGroup(text, raw, ours.current);
        // ours: the input regrouped it, or plain digits were grouped (a "." the user kept is theirs)
        ours.current = /^-?\d*$/.test(raw) || (next !== raw && groupDigits(next) === next);
        if (next !== raw) {
          const digits = raw.slice(0, el.selectionStart ?? raw.length).replace(/\D/g, '').length;
          if (next === text) {
            // Same text as before (e.g. a grouping dot deleted): React will not re-render, so
            // restore the value and caret here instead of letting the caret jump to the end.
            el.value = next;
            caretAfterDigits(el, digits);
            return;
          }
          caret.current = digits;
        }
        if (value === undefined) setOwn(next);
        onChange?.(next);
      }}
    />
  );
}
