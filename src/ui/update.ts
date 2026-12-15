import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let update: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();
let pending = false;

update = registerSW({
  onNeedRefresh() {
    pending = true;
    listeners.forEach((l) => l());
  },
});

/** Returns a function to apply a waiting app update, or null when there is none. */
export function useUpdatePrompt(): (() => void) | null {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return pending && update ? () => void update!(true) : null;
}
