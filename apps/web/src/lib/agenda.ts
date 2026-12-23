import type { Agenda, AgendaLane } from "@agendacerta/api/contracts";

export type Range = { start: number; end: number };
export type Band = Range & { label: string };

/** Do primeiro expediente ao último, em horas cheias, sem deixar nenhum agendamento de fora. */
export function dayRange({ lanes, appointments }: Agenda): Range | null {
  const shifts = lanes.flatMap(({ shift }) => shift ?? []);
  const starts = [...shifts, ...appointments].map(({ startMinute }) => startMinute);
  if (starts.length === 0) return null;
  const ends = [
    ...shifts.map(({ endMinute }) => endMinute),
    ...appointments.map(({ busyUntilMinute }) => busyUntilMinute),
  ];
  return {
    start: Math.floor(Math.min(...starts) / 60) * 60,
    end: Math.ceil(Math.max(...ends) / 60) * 60,
  };
}

/** Trechos do dia em que este profissional não atende. */
export function closedBands({ shift, blocks }: AgendaLane, range: Range): Band[] {
  const off = blocks.map((block) => ({
    start: block.startMinute,
    end: block.endMinute,
    label: block.reason || (block.kind === "DAY_OFF" ? "Folga" : "Bloqueio"),
  }));
  if (!shift) {
    return clip(off.length > 0 ? off : [{ ...range, label: "Não trabalha neste dia" }], range);
  }

  const pause =
    shift.breakStartMinute === null || shift.breakEndMinute === null
      ? []
      : [{ start: shift.breakStartMinute, end: shift.breakEndMinute, label: "Pausa" }];
  return clip(
    [
      { start: range.start, end: shift.startMinute, label: "" },
      { start: shift.endMinute, end: range.end, label: "" },
      // Pausa dentro de uma folga não precisa aparecer.
      ...pause.filter(({ start, end }) => !off.some((o) => o.start <= start && o.end >= end)),
      ...off,
    ],
    range,
  );
}

const clip = (bands: Band[], range: Range) =>
  bands
    .map(({ start, end, label }) => ({
      start: Math.max(start, range.start),
      end: Math.min(end, range.end),
      label,
    }))
    .filter(({ start, end }) => end > start);
