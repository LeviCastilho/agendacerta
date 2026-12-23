import { DateTime } from "luxon";

/** O banco guarda tudo em UTC. A conversão para o horário da barbearia acontece só aqui. */
export const TIME_ZONE = "America/Sao_Paulo";

const toLocal = (instant: Date) => DateTime.fromJSDate(instant, { zone: TIME_ZONE });
const day = (date: string) => DateTime.fromISO(date, { zone: TIME_ZONE });

/** Dia no calendário local, como "2026-12-23". */
export const localDate = (instant: Date): string => toLocal(instant).toISODate()!;

/** Minuto do dia no relógio local. 9h é 540. */
export function localMinute(instant: Date): number {
  const local = toLocal(instant);
  return local.hour * 60 + local.minute;
}

/** Instante de um minuto do dia no relógio local. 1440 é a virada para o dia seguinte. */
export function instantAt(date: string, minute: number): Date {
  const start = day(date);
  if (minute >= 1440) return start.plus({ days: 1 }).toJSDate();
  return start.set({ hour: Math.floor(minute / 60), minute: minute % 60 }).toJSDate();
}

export const addDays = (date: string, days: number): string =>
  day(date).plus({ days }).toISODate()!;

/** 1 é segunda-feira, 7 é domingo. */
export const weekdayOf = (date: string): number => day(date).weekday;

export const addMinutes = (instant: Date, minutes: number): Date =>
  new Date(instant.getTime() + minutes * 60_000);

/** "09:30" vira 570. */
export const minuteOf = (time: string): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** 570 vira "09:30". */
export const timeOf = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
