import { useEffect, useRef, useState } from 'react';
import { now } from '../core/services/storage';

/** Counts down to `expiresAt` (a timestamp). Returns the milliseconds left and calls `onExpire` exactly once when it reaches zero. */
export function useCountdown(expiresAt: number, onExpire: () => void): number {
  const [left, setLeft] = useState(() => Math.max(0, expiresAt - now()));
  const expire = useRef(onExpire);                              // a ref always holds the latest callback without restarting the timer
  expire.current = onExpire;
  useEffect(() => {
    let done = false;
    const tick = () => {
      const remaining = Math.max(0, expiresAt - now());
      setLeft(remaining);
      if (remaining <= 0 && !done) { done = true; expire.current(); }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [expiresAt]);
  return left;
}
