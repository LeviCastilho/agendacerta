import type { AppointmentStatus, HistoryAction, HistoryEntry, HistoryMoment } from "./contracts";
import type { Prisma } from "./db";
import { localDate, localMinute, timeOf } from "./time";

/** Quem fez a alteração. Sem id quando foi o próprio cliente, pela página pública. */
export type Actor = { id: number | null; name: string };

type Change = {
  action: HistoryAction;
  from?: HistoryMoment | AppointmentStatus;
  to?: HistoryMoment | AppointmentStatus;
};

/** Registra a alteração. Use dentro da mesma transação, para uma nunca existir sem a outra. */
export function record(
  tx: Prisma.TransactionClient,
  actor: Actor,
  appointmentId: number,
  { action, from, to }: Change,
) {
  return tx.auditLog.create({
    data: {
      appointmentId,
      action,
      actorId: actor.id,
      actorName: actor.name,
      details: { from, to },
    },
  });
}

export const moment = (startsAt: Date, professional: string): HistoryMoment => ({
  date: localDate(startsAt),
  time: timeOf(localMinute(startsAt)),
  professional,
});

export const historyInclude = {
  appointment: {
    select: {
      id: true,
      code: true,
      customerName: true,
      professional: { select: { name: true } },
    },
  },
} satisfies Prisma.AuditLogInclude;

type LogRow = Prisma.AuditLogGetPayload<{ include: typeof historyInclude }>;

export function toHistoryEntry(log: LogRow): HistoryEntry {
  const { from, to } = log.details as Pick<Change, "from" | "to">;
  return {
    id: log.id,
    action: log.action,
    actor: log.actorName,
    byCustomer: log.actorId === null,
    createdAt: log.createdAt.toISOString(),
    from,
    to,
    appointment: { ...log.appointment, professional: log.appointment.professional.name },
  };
}
