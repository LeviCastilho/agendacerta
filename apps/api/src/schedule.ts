import { freeStarts } from "./availability";
import type { Prisma, PrismaClient } from "./db";
import { addDays, addMinutes, instantAt, localDate, weekdayOf } from "./time";

export type Db = PrismaClient | Prisma.TransactionClient;

export type ServiceLength = { durationMinutes: number; cleanupMinutes: number };

/** De quando até quando dá para marcar. */
export type BookingWindow = { earliest: Date; lastDate: string };

export function customerWindow(
  settings: { minNoticeMinutes: number; maxDaysAhead: number },
  now: Date,
): BookingWindow {
  return {
    earliest: addMinutes(now, settings.minNoticeMinutes),
    lastDate: addDays(localDate(now), settings.maxDaysAhead),
  };
}

/** Pelo painel não há antecedência mínima, mas o passado continua fechado. */
export function staffWindow(now: Date): BookingWindow {
  return { earliest: now, lastDate: addDays(localDate(now), 365) };
}

type AgendaQuery = {
  professionalIds: number[];
  from: string;
  days: number;
  /** Ao remarcar, o próprio agendamento não conta como ocupado. */
  ignoreAppointmentId?: number;
};

/** Tudo que ocupa a agenda destes profissionais no período. */
export async function loadAgenda(db: Db, query: AgendaQuery) {
  const professionalId = { in: query.professionalIds };
  const start = instantAt(query.from, 0);
  const end = instantAt(addDays(query.from, query.days), 0);

  const [shifts, timeOff, appointments] = await Promise.all([
    db.workingHours.findMany({ where: { professionalId } }),
    db.timeOff.findMany({
      where: { professionalId, startsAt: { lt: end }, endsAt: { gt: start } },
      orderBy: { startsAt: "asc" },
    }),
    db.appointment.findMany({
      where: {
        professionalId,
        status: { not: "CANCELED" },
        startsAt: { lt: end },
        busyUntil: { gt: start },
        id: { not: query.ignoreAppointmentId },
      },
      select: { professionalId: true, startsAt: true, busyUntil: true },
    }),
  ]);
  return { shifts, timeOff, appointments };
}

export type LoadedAgenda = Awaited<ReturnType<typeof loadAgenda>>;

/** Horários livres de um profissional em um dia. */
export function freeStartsOf(
  agenda: LoadedAgenda,
  professionalId: number,
  date: string,
  service: ServiceLength,
  window: BookingWindow,
): Date[] {
  if (date > window.lastDate) return [];
  const mine = <T extends { professionalId: number }>(items: T[]) =>
    items.filter((item) => item.professionalId === professionalId);

  return freeStarts({
    date,
    shift: mine(agenda.shifts).find((shift) => shift.weekday === weekdayOf(date)),
    busy: [
      ...mine(agenda.timeOff).map(({ startsAt, endsAt }) => ({ start: startsAt, end: endsAt })),
      ...mine(agenda.appointments).map(({ startsAt, busyUntil }) => ({
        start: startsAt,
        end: busyUntil,
      })),
    ],
    service,
    earliest: window.earliest,
  });
}
