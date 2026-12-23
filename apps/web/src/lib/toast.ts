import { useSyncExternalStore } from "react";

type Toast = { id: number; message: string; failed: boolean };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  current = next;
  for (const notify of listeners) notify();
}

/** Aviso curto, que some sozinho. */
export function toast(message: string, { failed = false } = {}) {
  clearTimeout(timer);
  set({ id: (current?.id ?? 0) + 1, message, failed });
  timer = setTimeout(() => set(null), 5_000);
}

export const useToast = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current,
  );
