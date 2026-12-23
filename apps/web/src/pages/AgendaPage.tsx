import type { Agenda, BookingOptions } from "@agendacerta/api/contracts";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { AppointmentDialog } from "../components/agenda/AppointmentDialog";
import { DayLists } from "../components/agenda/DayLists";
import { DayRuler } from "../components/agenda/DayRuler";
import { NewAppointmentDialog } from "../components/agenda/NewAppointmentDialog";
import { Button, EmptyState, ErrorState, IconButton, Loading } from "../components/ui";
import { dayRange } from "../lib/agenda";
import { api } from "../lib/api";
import { addDays, formatDay, formatRange, mondayOf, toLocal } from "../lib/format";
import { plural, STATUS } from "../lib/labels";
import { useUser } from "../lib/session";

/** Dia, modo de ver, filtros e agendamento aberto ficam no endereço da página. */
export default function AgendaPage() {
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);

  const today = toLocal(new Date()).date;
  const asked = params.get("dia") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && Date.parse(asked) ? asked : today;
  const week = params.get("ver") === "semana";
  const professionalId = params.get("profissional") ?? "";
  const status = params.get("status") ?? "";
  const openId = Number(params.get("agendamento"));

  function set(changes: Record<string, string | null>) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  }

  const from = week ? mondayOf(date) : date;
  const days = week ? 7 : 1;
  const query = new URLSearchParams({
    from,
    days: String(days),
    ...(professionalId && { professionalId }),
    ...(status && { status }),
  }).toString();
  const agenda = useQuery({
    queryKey: ["agenda", query],
    queryFn: () => api<Agenda>(`/agenda?${query}`),
    placeholderData: keepPreviousData,
    // Mantém a linha do "agora" no lugar e mostra o que entrou pela página pública.
    refetchInterval: 60_000,
  });
  const options = useQuery({
    queryKey: ["options"],
    queryFn: () => api<BookingOptions>("/options"),
  });

  const title = week ? formatRange(from, addDays(from, 6)) : formatDay(date);
  const count = agenda.data?.appointments.length;

  return (
    <>
      <title>{`${title} | AgendaCerta`}</title>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-40 sm:flex-none">
          <h1 className="text-xl first-letter:uppercase sm:text-2xl">{title}</h1>
          <p className="min-h-6 text-soft" aria-live="polite">
            {count !== undefined && plural(count, "agendamento", "agendamentos")}
          </p>
        </div>
        <div className="flex items-center">
          <IconButton
            label={week ? "Semana anterior" : "Dia anterior"}
            onClick={() => set({ dia: addDays(date, -days) })}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </IconButton>
          <Button
            look="secondary"
            disabled={week ? from === mondayOf(today) : date === today}
            onClick={() => set({ dia: null })}
          >
            Hoje
          </Button>
          <IconButton
            label={week ? "Próxima semana" : "Próximo dia"}
            onClick={() => set({ dia: addDays(date, days) })}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        <Button onClick={() => setCreating(true)} className="w-full sm:ml-auto sm:w-auto">
          <Plus className="size-5" aria-hidden="true" />
          Novo agendamento
        </Button>
      </header>

      <div className="mt-3 mb-4 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:gap-3">
        <div
          className="col-span-2 grid grid-cols-2 rounded-md bg-tile p-1"
          role="group"
          aria-label="Período"
        >
          {(["Dia", "Semana"] as const).map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={week === (label === "Semana")}
              onClick={() => set({ ver: label === "Semana" ? "semana" : null })}
              className="min-h-9 rounded px-4 transition-colors aria-pressed:bg-white aria-pressed:font-semibold"
            >
              {label}
            </button>
          ))}
        </div>
        {user.role === "OWNER" && (
          <select
            aria-label="Profissional"
            value={professionalId}
            onChange={(event) => set({ profissional: event.target.value })}
            className="field-input sm:w-auto"
          >
            <option value="">Toda a equipe</option>
            {options.data?.professionals.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Status"
          value={status}
          onChange={(event) => set({ status: event.target.value })}
          className={`field-input sm:w-auto ${user.role === "OWNER" ? "" : "col-span-2"}`}
        >
          <option value="">Todos os status</option>
          {Object.entries(STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {agenda.isPending && <Loading blocks={1} className="h-[32rem]" />}
      {agenda.error && <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />}
      {agenda.data && (
        <div className={agenda.isPlaceholderData ? "opacity-60 transition-opacity" : ""}>
          <Content
            agenda={agenda.data}
            filteredByStatus={status !== ""}
            // Cancelado não ocupa a régua: dois podem ter sido marcados para a mesma hora.
            asList={agenda.data.days.length > 1 || status === "CANCELED"}
            onOpen={(id) => set({ agendamento: String(id) })}
            onPickDay={(day) => set({ dia: day, ver: null })}
            onClear={() => set({ status: null })}
          />
        </div>
      )}

      {openId > 0 && (
        <AppointmentDialog key={openId} id={openId} onClose={() => set({ agendamento: null })} />
      )}
      {creating && <NewAppointmentDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function Content({
  agenda,
  filteredByStatus,
  asList,
  onOpen,
  onPickDay,
  onClear,
}: {
  agenda: Agenda;
  filteredByStatus: boolean;
  asList: boolean;
  onOpen: (id: number) => void;
  onPickDay: (date: string) => void;
  onClear: () => void;
}) {
  const range = dayRange(agenda);
  if (filteredByStatus && agenda.appointments.length === 0) {
    return (
      <EmptyState
        title="Nenhum agendamento com este status"
        action={
          <Button look="secondary" onClick={onClear}>
            Ver todos os status
          </Button>
        }
      />
    );
  }
  if (asList) return <DayLists agenda={agenda} onOpen={onOpen} onPickDay={onPickDay} />;
  if (!range) {
    return (
      <EmptyState title="Ninguém trabalha neste dia">
        O expediente de cada profissional fica em Equipe.
      </EmptyState>
    );
  }
  return <DayRuler agenda={agenda} range={range} onOpen={onOpen} />;
}
