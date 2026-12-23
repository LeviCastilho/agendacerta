import { Router } from "express";
import { z } from "zod";
import { availableDays } from "../availability-query";
import {
  appointmentInclude,
  changeStatus,
  createAppointment,
  rescheduleAppointment,
} from "../booking";
import type { Agenda, AppointmentDetail, BookingOptions, HistoryPage } from "../contracts";
import type { PrismaClient } from "../db";
import { invalidField, notFound } from "../errors";
import { historyInclude, toHistoryEntry } from "../history";
import { toAppointment } from "../present";
import { staffWindow } from "../schedule";
import { visibleTo } from "../session";
import { addDays, instantAt, localDate, localMinute, weekdayOf } from "../time";
import * as v from "../validation";

const statusSchema = z.enum(["SCHEDULED", "CONFIRMED", "DONE", "NO_SHOW", "CANCELED"]);

const agendaSchema = z.object({
  from: v.date,
  days: z.coerce.number().int().min(1).max(7).default(1),
  professionalId: v.id.optional(),
  status: statusSchema.optional(),
});

const availabilitySchema = z.object({
  serviceId: v.id,
  professionalId: v.id,
  from: v.date,
  days: z.coerce.number().int().min(1).max(14).default(7),
  /** Agendamento que está sendo remarcado. */
  appointmentId: v.id.optional(),
});

const createSchema = z.object({
  serviceId: v.id,
  professionalId: v.id,
  startsAt: v.instant,
  customerName: v.text("o nome do cliente", 2, 80),
  // Quem chega sem hora marcada nem sempre deixa telefone.
  customerPhone: v.optionalPhone,
  note: v.optionalText(300),
});

const rescheduleSchema = z.object({ professionalId: v.id, startsAt: v.instant });

const HISTORY_PAGE = 30;

/** Agenda, agendamentos e histórico. O funcionário só alcança a própria agenda. */
export function appointmentRoutes(prisma: PrismaClient, now: () => Date): Router {
  const router = Router();

  router.get("/agenda", async (req, res) => {
    const query = v.parse(agendaSchema, req.query);
    const own = visibleTo(res.locals.user).professionalId;
    const start = instantAt(query.from, 0);
    const end = instantAt(addDays(query.from, query.days), 0);

    const professionals = await prisma.professional.findMany({
      // Desativado continua aparecendo enquanto tiver agendamento no período.
      where: {
        AND: [{ id: own }, { id: query.professionalId }],
        OR: [{ active: true }, { appointments: { some: { startsAt: { gte: start, lt: end } } } }],
      },
      select: {
        id: true,
        name: true,
        workingHours: true,
        timeOff: {
          where: { startsAt: { lt: end }, endsAt: { gt: start } },
          orderBy: { startsAt: "asc" },
        },
      },
      orderBy: { id: "asc" },
    });
    const appointments = await prisma.appointment.findMany({
      where: {
        professionalId: { in: professionals.map(({ id }) => id) },
        startsAt: { gte: start, lt: end },
        // Cancelado só aparece quando é pedido: o horário dele já está livre.
        status: query.status ?? { not: "CANCELED" },
      },
      include: appointmentInclude,
      orderBy: { startsAt: "asc" },
    });

    const days = Array.from({ length: query.days }, (_, index) => addDays(query.from, index));
    res.json({
      today: localDate(now()),
      nowMinute: localMinute(now()),
      days,
      professionals: professionals.map(({ id, name }) => ({ id, name })),
      lanes: days.flatMap((date) => {
        const dayStart = instantAt(date, 0);
        const dayEnd = instantAt(date, 1440);
        return professionals.map((professional) => {
          const hours = professional.workingHours.find((h) => h.weekday === weekdayOf(date));
          return {
            date,
            professionalId: professional.id,
            shift: hours
              ? {
                  startMinute: hours.startMinute,
                  endMinute: hours.endMinute,
                  breakStartMinute: hours.breakStartMinute,
                  breakEndMinute: hours.breakEndMinute,
                }
              : null,
            blocks: professional.timeOff
              .filter(({ startsAt, endsAt }) => startsAt < dayEnd && endsAt > dayStart)
              .map(({ id, kind, reason, startsAt, endsAt }) => ({
                id,
                kind,
                reason,
                startMinute: startsAt <= dayStart ? 0 : localMinute(startsAt),
                endMinute: endsAt >= dayEnd ? 1440 : localMinute(endsAt),
              })),
          };
        });
      }),
      appointments: appointments.map(toAppointment),
    } satisfies Agenda);
  });

  /** Serviços e profissionais que esta pessoa pode escolher ao marcar um horário. */
  router.get("/options", async (_req, res) => {
    const own = visibleTo(res.locals.user).professionalId;
    const professionals = await prisma.professional.findMany({
      where: { id: own, active: true },
      select: { id: true, name: true, services: { select: { serviceId: true } } },
      orderBy: { id: "asc" },
    });
    const services = await prisma.service.findMany({
      where: {
        active: true,
        professionals: { some: { professionalId: { in: professionals.map(({ id }) => id) } } },
      },
      select: { id: true, name: true, description: true, durationMinutes: true, priceCents: true },
      orderBy: { id: "asc" },
    });
    res.json({
      services,
      professionals: professionals.map(({ id, name, services: done }) => ({
        id,
        name,
        serviceIds: done.map(({ serviceId }) => serviceId),
      })),
    } satisfies BookingOptions);
  });

  router.get("/availability", async (req, res) => {
    const query = v.parse(availabilitySchema, req.query);
    const own = visibleTo(res.locals.user);

    const [service, professional, current] = await Promise.all([
      prisma.service.findUnique({ where: { id: query.serviceId } }),
      prisma.professional.findFirst({
        where: {
          AND: [{ id: query.professionalId }, { id: own.professionalId }],
          active: true,
          services: { some: { serviceId: query.serviceId } },
        },
      }),
      query.appointmentId
        ? prisma.appointment.findFirst({ where: { id: query.appointmentId, ...own } })
        : null,
    ]);
    if (query.appointmentId && !current) throw notFound("Agendamento");
    if (!service || !professional) {
      throw invalidField("professionalId", "Escolha alguém que faça esse serviço.");
    }

    const days = await availableDays(prisma, {
      service: current
        ? {
            durationMinutes: (+current.endsAt - +current.startsAt) / 60_000,
            cleanupMinutes: (+current.busyUntil - +current.endsAt) / 60_000,
          }
        : service,
      professionalIds: [professional.id],
      from: query.from,
      days: query.days,
      window: staffWindow(now()),
      ignoreAppointmentId: current?.id,
    });
    res.json(days);
  });

  router.post("/appointments", async (req, res) => {
    const input = v.parse(createSchema, req.body);
    const { user } = res.locals;
    const own = visibleTo(user).professionalId;
    if (own !== undefined && own !== input.professionalId) {
      throw invalidField("professionalId", "Você só pode marcar na sua própria agenda.");
    }
    const { appointment } = await createAppointment(prisma, input, staffWindow(now()), user);
    res.status(201).json(toAppointment(appointment));
  });

  router.get("/appointments/:id", async (req, res) => {
    const row = await prisma.appointment.findFirst({
      where: { id: v.readId(req, "Agendamento"), ...visibleTo(res.locals.user) },
      include: {
        ...appointmentInclude,
        auditLogs: { include: historyInclude, orderBy: { id: "desc" } },
      },
    });
    if (!row) throw notFound("Agendamento");
    res.json({
      ...toAppointment(row),
      history: row.auditLogs.map(toHistoryEntry),
    } satisfies AppointmentDetail);
  });

  router.put("/appointments/:id/schedule", async (req, res) => {
    const id = v.readId(req, "Agendamento");
    const target = v.parse(rescheduleSchema, req.body);
    const { user } = res.locals;
    const own = visibleTo(user);
    if (own.professionalId !== undefined && own.professionalId !== target.professionalId) {
      throw invalidField("professionalId", "Você só pode remarcar dentro da sua própria agenda.");
    }
    const row = await rescheduleAppointment(
      prisma,
      { id, ...own },
      target,
      staffWindow(now()),
      user,
    );
    res.json(toAppointment(row));
  });

  router.put("/appointments/:id/status", async (req, res) => {
    const id = v.readId(req, "Agendamento");
    const { status } = v.parse(z.object({ status: statusSchema }), req.body);
    const { user } = res.locals;
    const row = await changeStatus(prisma, { id, ...visibleTo(user) }, status, now(), user);
    res.json(toAppointment(row));
  });

  router.get("/history", async (req, res) => {
    const { before } = v.parse(z.object({ before: v.id.optional() }), req.query);
    const rows = await prisma.auditLog.findMany({
      where: { id: { lt: before }, appointment: visibleTo(res.locals.user) },
      include: historyInclude,
      orderBy: { id: "desc" },
      take: HISTORY_PAGE + 1,
    });
    const items = rows.slice(0, HISTORY_PAGE);
    res.json({
      items: items.map(toHistoryEntry),
      nextBefore: rows.length > HISTORY_PAGE ? items.at(-1)!.id : null,
    } satisfies HistoryPage);
  });

  return router;
}
