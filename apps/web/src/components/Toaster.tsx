import { CircleCheck } from "lucide-react";
import { useToast } from "../lib/toast";

export function Toaster() {
  const toast = useToast();
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center"
    >
      {toast && (
        <p
          key={toast.id}
          className="flex animate-[toast_0.2s_ease-out] items-center gap-2.5 rounded-md bg-ink px-4 py-3 font-semibold text-white"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
          {toast.message}
        </p>
      )}
    </div>
  );
}
