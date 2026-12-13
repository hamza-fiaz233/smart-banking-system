import { useEffect, useRef, useState } from 'react';

/** Animates a number from its previous value to `target` (ease-out). Honours prefers-reduced-motion. */
export default function useCountUp(target, ms = 900) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const to = Number(target) || 0;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setValue(to); from.current = to; return undefined; }
    const start = performance.now(); const a = from.current; let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - p) ** 3;
      setValue(a + (to - a) * eased);
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}
