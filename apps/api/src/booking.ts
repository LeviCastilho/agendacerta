import { hashToken, newCode, newToken } from "./codes";
import type { AppointmentStatus } from "./contracts";
import { Prisma, type PrismaClient } from "./db";
import { ApiError, conflict, invalidField, notFound } from "./errors";
import { moment, record, type Actor } from "./history";
import {
  freeStartsOf,
  loadAgenda,
  type BookingWindow,
  type LoadedAgenda,
  type ServiceLength,
} from "./schedule";
import { addMinutes, localDate } from "./time";

type Tx = Prisma.TransactionClient;

export const appointmentInclude = {
  service: { select: { id: true, name: true } },
  professional: { select: { id: true, name: true } },
} satisfies Prisma.AppointmentInclude;

export type AppointmentRow = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

/**
 * READ COMMITTED faz cada consulta enxergar o que as outras transações já
 * gravaram. No padrão do MySQL (REPEATABLE READ), uma leitura feita antes da
 * trava congelaria a foto da agenda, e quem esperou na fila não veria a reserva
 * que acabou de entrar.
 */
const inTransaction = <T>(prisma: PrismaClient, work: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(work, { isolationLevel: "ReadCommitted", maxWait: 8_000, timeout: 10_000 });

/**
 * Trava os profissionais até o fim da transação. Toda mudança que ocupa a agenda
 * passa por aqui: quem chega depois espera, e só então confere se o horário
 * continua livre. A ordem fixa por id evita que duas transações se travem.
 */
export async function lockProfessionals(tx: Tx, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  await tx.$queryRaw`
    SELECT id FROM professionals WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}

async function lockAppointment(tx: Tx, where: Prisma.AppointmentWhereInput) {
  const found = await tx.appointment.findFirst({ where, select: { id: true } });
  if (!found) throw notFound("Agendamento");
  await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${found.id} FOR UPDATE`;
  return tx.appointment.findUniqueOrThrow({
    where: { id: found.id },
    include: { ...appointmentInclude, service: true },
  });
}

function assertInWindow(startsAt: Date, window: BookingWindow): void {
  if (startsAt >= window.earliest && localDate(startsAt) <= window.lastDate) return;
  const message = "Esse horário está fora do período aberto para agendamento. Escolha outro.";
  throw new ApiError(422, "OUTSIDE_WINDOW", message, { startsAt: message });
}

type SlotRequest = {
  /** Mais de um quando o cliente não tem preferência. */
  professionalIds: number[];
  service: ServiceLength;
  startsAt: Date;
  window: BookingWindow;
  ignoreAppointmentId?: number;
};

/** Trava, confere de novo e diz com quem fica o horário. */
async function claimSlot(tx: Tx, request: SlotRequest): Promise<number> {
  const { professionalIds, service, startsAt, window, ignoreAppointmentId } = request;
  assertInWindow(startsAt, window);

  await lockProfessionals(tx, professionalIds);
  const date = localDate(startsAt);
  const agenda = await loadAgenda(tx, {
    professionalIds,
    from: date,
    days: 1,
    ignoreAppointmentId,
  });

  const free = professionalIds.filter((id) =>
    freeStartsOf(agenda, id, date, service, window).some((start) => +start === +startsAt),
  );
  const [chosen] = free.sort(
    (a, b) => bookedMinutes(agenda, a) - bookedMinutes(agenda, b) || a - b,
  );
  if (chosen === undefined) {
    throw conflict("SLOT_TAKEN", "Esse horário acabou de ficar indisponível. Escolha outro.");
  }
  return chosen;
}

/** Sem preferência, o horário vai para quem está mais livre no dia. */
function bookedMinutes(agenda: LoadedAgenda, professionalId: number): number {
  return agenda.appointments
    .filter((appointment) => appointment.professionalId === professionalId)
    .reduce((total, { startsAt, busyUntil }) => total + (+busyUntil - +startsAt) / 60_000, 0);
}

const slotTimes = (startsAt: Date, service: ServiceLength) => ({
  startsAt,
  endsAt: addMinutes(startsAt, service.durationMinutes),
  busyUntil: addMinutes(startsAt, service.durationMinutes + service.cleanupMinutes),
});

async function unusedCode(tx: Tx): Promise<string> {
  let code = newCode();
  while (await tx.appointment.findUnique({ where: { code }, select: { id: true } })) {
    code = newCode();
  }
  return code;
}

export type NewAppointment = {
  serviceId: number;
  /** null: sem preferência. */
  professionalId: number | null;
  startsAt: Date;
  customerName: string;
  customerPhone: string;
  note: string;
};

/** Marca o horário. O token só existe nesta resposta: o banco guarda o hash. */
export function createAppointment(
  prisma: PrismaClient,
  input: NewAppointment,
  window: BookingWindow,
  actor: Actor,
): Promise<{ appointment: AppointmentRow; token: string }> {
  return inTransaction(prisma, async (tx) => {
    const service = await tx.service.findFirst({ where: { id: input.serviceId, active: true } });
    if (!service) throw invalidField("serviceId", "Escolha um serviço da lista.");

    const professionals = await tx.professional.findMany({
      where: {
        id: input.professionalId ?? undefined,
        active: true,
        services: { some: { serviceId: service.id } },
      },
      select: { id: true },
    });
    if (professionals.length === 0) {
      throw invalidField("professionalId", "Escolha alguém que faça esse serviço.");
    }

    const professionalId = await claimSlot(tx, {
      professionalIds: professionals.map(({ id }) => id),
      service,
      startsAt: input.startsAt,
      window,
    });

    const token = newToken();
    const appointment = await tx.appointment.create({
      data: {
        code: await unusedCode(tx),
        cancelTokenHash: hashToken(token),
        professionalId,
        serviceId: service.id,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        note: input.note,
        priceCents: service.priceCents,
        ...slotTimes(input.startsAt, service),
      },
      include: appointmentInclude,
    });
    await record(tx, actor, appointment.id, {
      action: "CREATED",
      to: moment(appointment.startsAt, appointment.professional.name),
    });
    return { appointment, token };
  });
}

/** Muda dia, hora ou profissional. O horário antigo é liberado na mesma transação. */
export function rescheduleAppointment(
  prisma: PrismaClient,
  where: Prisma.AppointmentWhereInput,
  target: { professionalId: number; startsAt: Date },
  window: BookingWindow,
  actor: Actor,
): Promise<AppointmentRow> {
  return inTransaction(prisma, async (tx) => {
    const current = await lockAppointment(tx, where);
    if (current.status !== "SCHEDULED" && current.status !== "CONFIRMED") {
      throw conflict("NOT_OPEN", "Só dá para remarcar um agendamento que ainda vai acontecer.");
    }
    if (
      current.professionalId === target.professionalId &&
      +current.startsAt === +target.startsAt
    ) {
      throw conflict("SAME_SLOT", "O agendamento já está neste horário. Escolha outro.");
    }
    const able = await tx.professional.findFirst({
      where: {
        id: target.professionalId,
        active: true,
        services: { some: { serviceId: current.serviceId } },
      },
    });
    if (!able) throw invalidField("professionalId", "Escolha alguém que faça esse serviço.");

    // A duração combinada na reserva vale mesmo se o serviço mudou depois.
    const service = {
      durationMinutes: (+current.endsAt - +current.startsAt) / 60_000,
      cleanupMinutes: (+current.busyUntil - +current.endsAt) / 60_000,
    };
    await claimSlot(tx, {
      professionalIds: [target.professionalId],
      service,
      startsAt: target.startsAt,
      window,
      ignoreAppointmentId: current.id,
    });

    const updated = await tx.appointment.update({
      where: { id: current.id },
      data: {
        professionalId: target.professionalId,
        ...slotTimes(target.startsAt, service),
        // O cliente confirmou o horário antigo, não o novo.
        status: "SCHEDULED",
      },
      include: appointmentInclude,
    });
    await record(tx, actor, current.id, {
      action: "RESCHEDULED",
      from: moment(current.startsAt, current.professional.name),
      to: moment(updated.startsAt, updated.professional.name),
    });
    return updated;
  });
}

const NEXT_STATUS: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ["CONFIRMED", "DONE", "NO_SHOW", "CANCELED"],
  CONFIRMED: ["SCHEDULED", "DONE", "NO_SHOW", "CANCELED"],
  // Permite corrigir um toque errado no fim do dia.
  DONE: ["NO_SHOW", "CONFIRMED"],
  NO_SHOW: ["DONE", "CONFIRMED"],
  // O horário já pode ter sido ocupado por outra pessoa.
  CANCELED: [],
};

export function changeStatus(
  prisma: PrismaClient,
  where: Prisma.AppointmentWhereInput,
  status: AppointmentStatus,
  now: Date,
  actor: Actor,
): Promise<AppointmentRow> {
  return inTransaction(prisma, async (tx) => {
    const current = await lockAppointment(tx, where);
    if (!NEXT_STATUS[current.status].includes(status)) {
      const message =
        current.status === "CANCELED"
          ? "Este agendamento foi cancelado. Marque um novo horário."
          : "Este agendamento não pode ir para esse status.";
      throw conflict("INVALID_STATUS", message);
    }
    if ((status === "DONE" || status === "NO_SHOW") && current.startsAt > now) {
      throw conflict("TOO_EARLY", "O horário ainda não começou.");
    }
    return setStatus(tx, current, status, actor);
  });
}

async function setStatus(
  tx: Tx,
  current: { id: number; status: AppointmentStatus },
  status: AppointmentStatus,
  actor: Actor,
) {
  await record(tx, actor, current.id, {
    action: status === "CANCELED" ? "CANCELED" : "STATUS_CHANGED",
    from: current.status,
    to: status,
  });
  return tx.appointment.update({
    where: { id: current.id },
    data: { status },
    include: appointmentInclude,
  });
}

/** Até quando o cliente cancela sozinho, pelo link. */
export const cancelDeadline = (startsAt: Date, cancelLimitHours: number): Date =>
  addMinutes(startsAt, -cancelLimitHours * 60);

export const isOpen = (status: AppointmentStatus): boolean =>
  status === "SCHEDULED" || status === "CONFIRMED";

export function cancelByToken(
  prisma: PrismaClient,
  token: string,
  cancelLimitHours: number,
  now: Date,
): Promise<AppointmentRow> {
  return inTransaction(prisma, async (tx) => {
    const current = await lockAppointment(tx, { cancelTokenHash: hashToken(token) });
    if (current.status === "CANCELED") {
      throw conflict("ALREADY_CANCELED", "Este agendamento já estava cancelado.");
    }
    if (!isOpen(current.status) || now > cancelDeadline(current.startsAt, cancelLimitHours)) {
      throw conflict(
        "CANCEL_CLOSED",
        "O prazo para cancelar pelo link terminou. Fale com a gente pelo WhatsApp.",
      );
    }
    return setStatus(tx, current, "CANCELED", { id: null, name: current.customerName });
  });
}
