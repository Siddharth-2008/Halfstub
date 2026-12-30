import { useEffect, useState, type KeyboardEvent } from 'react';

/**
 * A search box whose text lives in React state.
 *
 * The text is committed to the address bar when the customer presses Enter or leaves the box (blur).
 * There is deliberately NO timer: a delayed write could land after another filter had already changed the
 * address, and overwrite it. Committing on an explicit event makes each write atomic with a user action.
 *
 * Returns the controlled `value`, its `onChange`, and `onKeyDown` / `onBlur` handlers to attach to the input.
 */
export function useUrlText(urlValue: string, onCommit: (value: string) => void): {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onBlur: () => void;
} {
  const [text, setText] = useState(urlValue);
  // The address changed from outside (for example "Clear filters" or a city change): show that value.
  useEffect(() => { setText(urlValue); }, [urlValue]);

  // Always write what the box shows. Comparing against `urlValue` here could skip a clear, because that
  // value can still be the previous search while a reset is pending.
  const commit = () => onCommit(text);
  return {
    value: text,
    onChange: setText,
    onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } },
    onBlur: commit,
  };
}
