import { addMinutes, instantAt } from "./time";

/** Os horários oferecidos caem sempre em 00, 15, 30 e 45. */
export const SLOT_MINUTES = 15;

export type Interval = { start: Date; end: Date };

/** Expediente em minutos do relógio local. */
export type Shift = {
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
};

export type DayInput = {
  /** Dia local, "2026-12-23". */
  date: string;
  /** Sem expediente, o profissional não trabalha nesse dia. */
  shift: Shift | undefined;
  /** Folgas, bloqueios e agendamentos não cancelados, estes já com a limpeza. */
  busy: Interval[];
  service: { durationMinutes: number; cleanupMinutes: number };
  /** Primeiro instante aceito: agora mais a antecedência mínima. */
  earliest: Date;
};

/**
 * Horários em que o serviço cabe inteiro, com a limpeza, dentro do expediente e
 * sem encostar em pausa, folga, bloqueio ou outro agendamento.
 *
 * Função pura: a página pública, o painel e a gravação usam esta mesma conta,
 * então nenhum horário aparece livre e é recusado depois por outra regra.
 */
export function freeStarts({ date, shift, busy, service, earliest }: DayInput): Date[] {
  if (!shift) return [];

  const blocked = [...busy];
  if (shift.breakStartMinute !== null && shift.breakEndMinute !== null) {
    blocked.push({
      start: instantAt(date, shift.breakStartMinute),
      end: instantAt(date, shift.breakEndMinute),
    });
  }

  const shiftEnd = instantAt(date, shift.endMinute);
  const needed = service.durationMinutes + service.cleanupMinutes;
  const firstMinute = Math.ceil(shift.startMinute / SLOT_MINUTES) * SLOT_MINUTES;

  const starts: Date[] = [];
  for (let minute = firstMinute; minute < shift.endMinute; minute += SLOT_MINUTES) {
    const start = instantAt(date, minute);
    const end = addMinutes(start, needed);
    if (end > shiftEnd) break;
    if (start < earliest) continue;
    // Um termina exatamente quando o outro começa: não é conflito.
    if (blocked.every((other) => end <= other.start || start >= other.end)) starts.push(start);
  }
  return starts;
}
