import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import { useToast } from "../lib/toast";

export function Toaster() {
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  // Como popover, o aviso fica por cima da janela aberta. Reabrir a cada aviso passa ele para a
  // frente. Navegador antigo, sem popover, mostra no mesmo lugar, só que atrás da janela.
  useEffect(() => {
    ref.current?.hidePopover?.();
    ref.current?.showPopover?.();
  }, [toast]);

  const Icon = toast?.failed ? CircleAlert : CircleCheck;
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className="pointer-events-none fixed inset-x-4 top-auto bottom-4 z-50 flex w-auto justify-center overflow-visible bg-transparent"
    >
      {toast && (
        <p
          key={toast.id}
          className="flex animate-[toast_0.2s_ease-out] items-center gap-2.5 rounded-md bg-ink px-4 py-3 font-semibold text-white"
        >
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          {toast.message}
        </p>
      )}
    </div>
  );
}
