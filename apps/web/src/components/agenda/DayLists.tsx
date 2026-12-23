import type { Agenda, Appointment } from "@agendacerta/api/contracts";
import { dayOfMonth, formatDay, formatWeekday, timeOf } from "../../lib/format";
import { STATUS_COLOR } from "../../lib/status-color";
import { StatusLabel } from "../StatusBadge";

/** Os dias lado a lado, com os agendamentos em ordem. No celular, um dia embaixo do outro. */
export function DayLists({
  agenda,
  onOpen,
  onPickDay,
}: {
  agenda: Agenda;
  onOpen: (id: number) => void;
  onPickDay: (date: string) => void;
}) {
  const single = agenda.days.length === 1;
  return (
    <div className={single ? "max-w-xl" : "grid gap-6 xl:grid-cols-7 xl:gap-2"}>
      {agenda.days.map((date) => {
        const appointments = agenda.appointments.filter((item) => item.date === date);
        const isToday = date === agenda.today;
        return (
          <section key={date} aria-label={formatDay(date)} className="min-w-0">
            {!single && (
              <button
                type="button"
                onClick={() => onPickDay(date)}
                className={`mb-2 flex min-h-11 w-full items-baseline gap-2 rounded-md px-3 py-2 text-left transition-colors ${isToday ? "bg-ink text-white" : "bg-tile hover:bg-grout"}`}
              >
                <span>{formatWeekday(date)}</span>
                <span className="text-lg leading-none font-bold font-stretch-expanded">
                  {dayOfMonth(date)}
                </span>
                <span className="ml-auto text-sm">
                  {appointments.length || ""}
                  <span className="sr-only"> agendamentos. Abrir o dia</span>
                </span>
              </button>
            )}
            {appointments.length === 0 ? (
              <p className="px-3 py-2 text-sm text-soft">Sem agendamentos</p>
            ) : (
              <ul className="grid grid-cols-1 gap-1.5">
                {appointments.map((appointment) => (
                  <li key={appointment.id}>
                    <Card appointment={appointment} onOpen={() => onOpen(appointment.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Card({ appointment, onOpen }: { appointment: Appointment; onOpen: () => void }) {
  const { status, startMinute, customerName, service, professional } = appointment;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full rounded-md border px-2.5 py-2 text-left text-sm leading-snug transition-shadow hover:shadow-[0_2px_10px_rgb(20_33_28/0.2)] ${STATUS_COLOR[status]}`}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-bold tabular-nums">{timeOf(startMinute)}</span>
        <StatusLabel status={status} className="text-xs font-semibold" />
      </span>
      <span className="block truncate font-semibold">{customerName}</span>
      <span className="block truncate">{service.name}</span>
      <span className="block truncate">{professional.name}</span>
    </button>
  );
}
