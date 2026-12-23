import type { AvailableDay, Slot } from "@agendacerta/api/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import {
  addDays,
  dayOfMonth,
  formatDay,
  formatMonth,
  formatRange,
  formatWeekday,
  spokenTime,
  toLocal,
} from "../lib/format";
import { plural } from "../lib/labels";
import { Button, EmptyState, ErrorState, IconButton, Loading } from "./ui";

const DAYS = 7;

/**
 * Escolha de dia e hora. Mostra só o que a API devolve como livre; os traços
 * vazios da régua são os quartos de hora que não estão disponíveis.
 */
export function SlotPicker({
  path,
  today,
  lastDate,
  selected,
  onSelect,
}: {
  /** Endereço da consulta, sem o período. */
  path: string;
  today: string;
  lastDate: string;
  selected?: string | null;
  onSelect: (startsAt: string) => void;
}) {
  const [from, setFrom] = useState(selected ? toLocal(selected).date : today);
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  const url = `${path}&from=${from}&days=${DAYS}`;
  const query = useQuery({
    queryKey: ["availability", url],
    queryFn: () => api<AvailableDay[]>(url),
    placeholderData: keepPreviousData,
    // Outra pessoa pode ter marcado enquanto esta tela estava aberta.
    refetchInterval: 60_000,
  });

  const last = addDays(from, DAYS - 1);
  const hasNext = last < lastDate;
  const days = query.data ?? [];
  const open =
    days.find(({ date, slots }) => date === pickedDate && slots.length > 0) ??
    days.find(({ slots }) => slots.length > 0);

  return (
    <div className="grid gap-5">
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="font-semibold" aria-live="polite">
            {formatRange(from, last)}
          </p>
          <div className="-mr-2 flex">
            <IconButton
              label="7 dias anteriores"
              disabled={from <= today}
              onClick={() => setFrom(addDays(from, -DAYS) < today ? today : addDays(from, -DAYS))}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </IconButton>
            <IconButton
              label="Próximos 7 dias"
              disabled={!hasNext}
              onClick={() => setFrom(addDays(from, DAYS))}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        {query.isPending && <Loading blocks={1} className="h-16" />}
        <ul className="grid grid-cols-7 gap-1">
          {days.map(({ date, slots }) => (
            <li key={date}>
              <button
                type="button"
                disabled={slots.length === 0 || query.isPlaceholderData}
                aria-pressed={date === open?.date}
                onClick={() => setPickedDate(date)}
                className="flex min-h-16 w-full flex-col items-center justify-center rounded-md border border-edge bg-white transition-colors hover:border-ink disabled:border-transparent disabled:bg-transparent disabled:text-mute aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                <span className="text-xs">{date === today ? "hoje" : formatWeekday(date)}</span>
                <span
                  className={`text-lg font-bold font-stretch-expanded ${slots.length === 0 ? "line-through decoration-1" : ""}`}
                >
                  {dayOfMonth(date)}
                </span>
                <span className="sr-only">
                  {`de ${formatMonth(date)}, ${plural(slots.length, "horário livre", "horários livres")}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {query.isPending && <Loading blocks={4} className="h-14" />}
      {query.error && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && !open && (
        <EmptyState
          title="Nenhum horário livre nestes dias"
          action={
            hasNext && (
              <Button look="secondary" onClick={() => setFrom(addDays(from, DAYS))}>
                Ver os próximos 7 dias
              </Button>
            )
          }
        >
          {!hasNext && "Estes são os últimos dias abertos para agendamento."}
        </EmptyState>
      )}
      {open && (
        <DayTimes
          day={open}
          selected={selected}
          disabled={query.isPlaceholderData}
          onSelect={onSelect}
        />
      )}
    </div>
  );
}

function DayTimes({
  day,
  selected,
  disabled,
  onSelect,
}: {
  day: AvailableDay;
  selected?: string | null;
  disabled: boolean;
  onSelect: (startsAt: string) => void;
}) {
  const hours = [...new Set(day.slots.map(({ time }) => time.slice(0, 2)))];
  return (
    <fieldset disabled={disabled} className="transition-opacity disabled:opacity-50">
      <legend className="mb-3 font-semibold first-letter:uppercase">{formatDay(day.date)}</legend>
      <div className="grid gap-3">
        {hours.map((hour) => (
          <div key={hour} className="grid grid-cols-[2.75rem_1fr]">
            <span className="text-lg leading-none font-bold font-stretch-expanded">
              {spokenTime(`${hour}:00`)}
            </span>
            <div className="ruler-hour grid grid-cols-4 gap-1.5 pl-2">
              {["00", "15", "30", "45"].map((minute) => {
                const slot = day.slots.find(({ time }) => time === `${hour}:${minute}`);
                return slot ? (
                  <SlotButton
                    key={minute}
                    slot={slot}
                    selected={slot.startsAt === selected}
                    onSelect={onSelect}
                  />
                ) : (
                  <span key={minute} />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

function SlotButton({
  slot,
  selected,
  onSelect,
}: {
  slot: Slot;
  selected: boolean;
  onSelect: (startsAt: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(slot.startsAt)}
      className="min-h-11 rounded-md border border-edge bg-white font-semibold tabular-nums transition-colors hover:border-bottle hover:bg-ok-tint aria-pressed:border-bottle aria-pressed:bg-bottle aria-pressed:text-white"
    >
      {slot.time}
    </button>
  );
}
