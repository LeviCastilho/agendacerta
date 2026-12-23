import type { AppointmentStatus } from "@agendacerta/api/contracts";
import { Ban, Check, CheckCheck, Clock, UserX, type LucideIcon } from "lucide-react";
import { STATUS } from "../lib/labels";
import { STATUS_COLOR } from "../lib/status-color";

const ICON: Record<AppointmentStatus, LucideIcon> = {
  SCHEDULED: Clock,
  CONFIRMED: Check,
  DONE: CheckCheck,
  NO_SHOW: UserX,
  CANCELED: Ban,
};

/** Ícone e palavra. A cor só reforça. */
export function StatusLabel({
  status,
  compact = false,
  className = "",
}: {
  status: AppointmentStatus;
  /** Em coluna estreita, a palavra fica só para leitor de tela e sobra espaço para o nome. */
  compact?: boolean;
  className?: string;
}) {
  const Icon = ICON[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className={compact ? "@max-2xs:sr-only" : ""}>{STATUS[status]}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <StatusLabel
      status={status}
      className={`rounded border px-2 py-0.5 text-sm font-semibold ${STATUS_COLOR[status]}`}
    />
  );
}
