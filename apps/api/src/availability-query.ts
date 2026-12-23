import type { AvailableDay } from "./contracts";
import type { PrismaClient } from "./db";
import { freeStartsOf, loadAgenda, type BookingWindow, type ServiceLength } from "./schedule";
import { addDays, localMinute, timeOf } from "./time";

type Query = {
  service: ServiceLength;
  professionalIds: number[];
  from: string;
  days: number;
  window: BookingWindow;
  ignoreAppointmentId?: number;
};

/** Horários livres por dia. Com vários profissionais, basta um deles estar livre. */
export async function availableDays(prisma: PrismaClient, query: Query): Promise<AvailableDay[]> {
  const agenda = await loadAgenda(prisma, query);
  return Array.from({ length: query.days }, (_, index) => {
    const date = addDays(query.from, index);
    const starts = new Set(
      query.professionalIds.flatMap((id) =>
        freeStartsOf(agenda, id, date, query.service, query.window).map(Number),
      ),
    );
    return {
      date,
      slots: [...starts]
        .sort((a, b) => a - b)
        .map((start) => ({
          startsAt: new Date(start).toISOString(),
          time: timeOf(localMinute(new Date(start))),
        })),
    };
  });
}
