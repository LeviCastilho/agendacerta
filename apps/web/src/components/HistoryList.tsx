import type { HistoryEntry, HistoryMoment } from "@agendacerta/api/contracts";
import { CalendarPlus, CalendarSync, CalendarX, ListChecks, type LucideIcon } from "lucide-react";
import { formatShortMoment, toLocal } from "../lib/format";
import { STATUS } from "../lib/labels";

const ICON: Record<HistoryEntry["action"], LucideIcon> = {
  CREATED: CalendarPlus,
  RESCHEDULED: CalendarSync,
  STATUS_CHANGED: ListChecks,
  CANCELED: CalendarX,
};

/** Quem fez, o que mudou e quando. */
export function HistoryList({
  entries,
  onOpen,
}: {
  entries: HistoryEntry[];
  /** Quando existe, cada linha diz de qual agendamento é e abre ele. */
  onOpen?: (id: number) => void;
}) {
  return (
    <ol className="grid gap-px overflow-hidden rounded-lg border border-line bg-line">
      {entries.map((entry) => {
        const Icon = ICON[entry.action];
        const { date, time } = toLocal(entry.createdAt);
        const { id, code, customerName, professional } = entry.appointment;
        return (
          <li key={entry.id} className="flex gap-3 bg-white px-4 py-3">
            <Icon className="mt-0.5 size-5 shrink-0 text-soft" aria-hidden="true" />
            <div className="min-w-0 flex-1 sm:flex sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p>
                  <strong>{entry.actor}</strong>
                  {entry.byCustomer && " (cliente)"} {describe(entry)}
                </p>
                {onOpen && (
                  <p className="text-sm text-soft">
                    <button
                      type="button"
                      onClick={() => onOpen(id)}
                      className="font-semibold text-bottle underline underline-offset-4"
                    >
                      {code}
                    </button>
                    , {customerName} com {professional}
                  </p>
                )}
              </div>
              <time dateTime={entry.createdAt} className="shrink-0 text-sm text-soft tabular-nums">
                {formatShortMoment(date, time)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function describe({ action, from, to }: HistoryEntry): string {
  switch (action) {
    case "CREATED":
      return `marcou para ${moment(to)}`;
    case "RESCHEDULED":
      return `remarcou de ${moment(from)} para ${moment(to)}`;
    case "STATUS_CHANGED":
      return `mudou de ${status(from)} para ${status(to)}`;
    case "CANCELED":
      return "cancelou";
  }
}

function moment(value: HistoryEntry["to"]): string {
  const { date, time, professional } = value as HistoryMoment;
  return `${formatShortMoment(date, time)} com ${professional}`;
}

const status = (value: HistoryEntry["to"]) => STATUS[value as keyof typeof STATUS].toLowerCase();
