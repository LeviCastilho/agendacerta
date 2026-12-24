import type { Agenda, Appointment } from "@agendacerta/api/contracts";
import { useLayoutEffect, useRef } from "react";
import { closedBands, type Range } from "../../lib/agenda";
import { formatDuration, spokenTime, timeOf } from "../../lib/format";
import { STATUS_COLOR } from "../../lib/status-color";
import { StatusLabel } from "../StatusBadge";

/** Altura de um minuto, em pixels. Um serviço de 30 minutos cabe em duas linhas de texto. */
const MINUTE = 1.6;

/** O dia como uma régua em pé: uma coluna por profissional, cada horário no seu tamanho real. */
export function DayRuler({
  agenda,
  range,
  onOpen,
}: {
  agenda: Agenda;
  range: Range;
  onOpen: (id: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [date] = agenda.days;
  const y = (minute: number) => (minute - range.start) * MINUTE;
  const height = y(range.end);

  const { nowMinute } = agenda;
  const showNow = date === agenda.today && nowMinute >= range.start && nowMinute <= range.end;

  // Abre o dia de hoje já perto da hora atual.
  const startAt = showNow ? y(nowMinute) - 120 : 0;
  useLayoutEffect(() => {
    scroller.current!.scrollTop = startAt;
    // Só ao trocar de dia: atualizar a cada minuto tiraria a pessoa de onde ela está lendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const hours = Array.from(
    { length: (range.end - range.start) / 60 + 1 },
    (_, index) => range.start + index * 60,
  );

  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Agenda do dia"
      tabIndex={0}
      className="overflow-auto rounded-lg border border-line bg-white lg:max-h-[calc(100dvh-12.5rem)] lg:min-h-96"
    >
      <div
        className="grid min-w-fit"
        style={
          {
            "--hour": `${60 * MINUTE}px`,
            gridTemplateColumns: `4rem repeat(${agenda.professionals.length}, minmax(13.5rem, 1fr))`,
          } as React.CSSProperties
        }
      >
        <div className="sticky top-0 left-0 z-30 border-b border-line bg-white" />
        {agenda.professionals.map(({ id, name }) => (
          <div
            key={id}
            aria-hidden="true"
            className="sticky top-0 z-20 truncate border-b border-l border-line bg-white px-3 py-3 font-bold font-stretch-expanded"
          >
            {name}
          </div>
        ))}

        <div className="sticky left-0 z-10 bg-white py-3" aria-hidden="true">
          <div className="ruler-day relative" style={{ height: height + 2 }}>
            {hours.map((minute) => (
              <span
                key={minute}
                className="absolute left-2 -translate-y-1/2 text-sm font-bold"
                style={{ top: y(minute) }}
              >
                {spokenTime(timeOf(minute))}
              </span>
            ))}
            {showNow && (
              <span
                className="absolute right-0 left-1 z-10 -translate-y-1/2 rounded bg-mark py-0.5 text-center text-sm font-bold text-white tabular-nums"
                style={{ top: y(nowMinute) }}
              >
                {timeOf(nowMinute)}
              </span>
            )}
          </div>
        </div>

        {agenda.lanes.map((lane) => {
          const professional = agenda.professionals.find(({ id }) => id === lane.professionalId)!;
          const appointments = agenda.appointments.filter(
            (appointment) => appointment.professional.id === lane.professionalId,
          );
          return (
            <section
              key={lane.professionalId}
              aria-label={professional.name}
              className="@container border-l border-line py-3"
            >
              <div className="hour-lines relative" style={{ height: height + 1 }}>
                {closedBands(lane, range).map(({ start, end, label }) => (
                  <p
                    key={`${start}-${label}`}
                    className="hatch absolute inset-x-0 flex items-center justify-center bg-paper text-sm text-soft"
                    style={{ top: y(start), height: y(end) - y(start) }}
                  >
                    {label && <span className="relative z-1 rounded bg-paper px-2">{label}</span>}
                  </p>
                ))}
                {/* Antes dos cartões, para a linha passar por trás e não riscar o nome de ninguém. */}
                {showNow && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 h-0.5 -translate-y-1/2 bg-mark"
                    style={{ top: y(nowMinute) }}
                  />
                )}
                <ul>
                  {appointments.map((appointment) => (
                    <Block
                      key={appointment.id}
                      appointment={appointment}
                      y={y}
                      onOpen={() => onOpen(appointment.id)}
                    />
                  ))}
                </ul>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Block({
  appointment,
  y,
  onOpen,
}: {
  appointment: Appointment;
  y: (minute: number) => number;
  onOpen: () => void;
}) {
  const { startMinute, endMinute, busyUntilMinute, status, customerName, service } = appointment;
  const duration = endMinute - startMinute;
  // Abaixo de 30 minutos só cabe uma linha: o serviço vai ao lado do nome.
  const oneLine = duration < 30;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`absolute inset-x-1.5 flex flex-col overflow-hidden rounded-md border px-2.5 text-left text-sm leading-snug transition-shadow hover:shadow-[0_2px_10px_rgb(20_33_28/0.2)] ${oneLine ? "justify-center" : "py-1"} ${STATUS_COLOR[status]}`}
        style={{ top: y(startMinute) + 1, height: y(endMinute) - y(startMinute) - 1 }}
      >
        <span className="flex w-full items-baseline justify-between gap-3">
          <span className="min-w-0 truncate">
            <span className="font-bold tabular-nums">{timeOf(startMinute)}</span>{" "}
            <span className="font-semibold">{customerName}</span>
            {oneLine && `, ${service.name}`}
          </span>
          <StatusLabel status={status} compact className="shrink-0 text-xs font-semibold" />
        </span>
        {!oneLine && <span className="w-full truncate">{service.name}</span>}
        {duration >= 45 && <span className="w-full truncate">{formatDuration(duration)}</span>}
      </button>
      <span
        aria-hidden="true"
        className="hatch absolute inset-x-1.5"
        style={{ top: y(endMinute), height: y(busyUntilMinute) - y(endMinute) }}
      />
    </li>
  );
}
