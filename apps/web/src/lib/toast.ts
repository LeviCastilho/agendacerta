import { useSyncExternalStore } from "react";

type Toast = { id: number; message: string };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Toast | null) {
  current = next;
  for (const notify of listeners) notify();
}

/** Aviso curto de que deu certo. Some sozinho. */
export function toast(message: string) {
  clearTimeout(timer);
  set({ id: (current?.id ?? 0) + 1, message });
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
