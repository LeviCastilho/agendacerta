import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { availableDays } from "../availability-query";
import { appointmentInclude, cancelByToken, createAppointment } from "../booking";
import { hashToken } from "../codes";
import type { ApiErrorBody, BusinessInfo, ProfessionalOption, ServiceOption } from "../contracts";
import type { PrismaClient } from "../db";
import { invalidField, notFound } from "../errors";
import { toReceipt } from "../present";
import { customerWindow } from "../schedule";
import { readSettings } from "../settings";
import { localDate } from "../time";
import * as v from "../validation";

const availabilitySchema = z.object({
  serviceId: v.id,
  professionalId: v.id.optional(),
  from: v.date,
  days: z.coerce.number().int().min(1).max(14).default(7),
});

const bookingSchema = z.object({
  serviceId: v.id,
  professionalId: v.id.nullable(),
  startsAt: v.instant,
  customerName: v.text("seu nome", 2, 80),
  customerPhone: v.phone,
  note: v.optionalText(300),
});

export type PublicLimits = {
  /** Requisições por minuto, por IP. */
  requests: number;
  /** Agendamentos feitos a cada 10 minutos, por IP. Erro de preenchimento não conta. */
  bookings: number;
};

const limiter = (
  windowMs: number,
  limit: number,
  message: string,
  options?: { skipFailedRequests: boolean },
) =>
  rateLimit({
    ...options,
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "TOO_MANY_REQUESTS", message } } satisfies ApiErrorBody,
  });

export function publicRoutes(prisma: PrismaClient, now: () => Date, limits: PublicLimits): Router {
  const router = Router();
  router.use(limiter(60_000, limits.requests, "Muitas consultas seguidas. Espere um minuto."));

  router.get("/info", async (_req, res) => {
    const [settings, demoAccounts] = await Promise.all([
      readSettings(prisma),
      prisma.user.count({ where: { isDemo: true, active: true } }),
    ]);
    res.json({
      name: settings.businessName,
      whatsapp: settings.whatsapp,
      today: localDate(now()),
      maxDaysAhead: settings.maxDaysAhead,
      cancelLimitHours: settings.cancelLimitHours,
      isDemo: demoAccounts > 0,
    } satisfies BusinessInfo);
  });

  router.get("/services", async (_req, res) => {
    const services = await prisma.service.findMany({
      where: { active: true, professionals: { some: { professional: { active: true } } } },
      select: { id: true, name: true, description: true, durationMinutes: true, priceCents: true },
      orderBy: { id: "asc" },
    });
    res.json(services satisfies ServiceOption[]);
  });

  router.get("/professionals", async (req, res) => {
    const { serviceId } = v.parse(z.object({ serviceId: v.id }), req.query);
    const professionals = await prisma.professional.findMany({
      where: { active: true, services: { some: { serviceId } } },
      select: { id: true, name: true, specialty: true },
      orderBy: { name: "asc" },
    });
    res.json(professionals satisfies ProfessionalOption[]);
  });

  router.get("/availability", async (req, res) => {
    const query = v.parse(availabilitySchema, req.query);
    const [settings, service, professionals] = await Promise.all([
      readSettings(prisma),
      prisma.service.findFirst({ where: { id: query.serviceId, active: true } }),
      prisma.professional.findMany({
        where: {
          id: query.professionalId,
          active: true,
          services: { some: { serviceId: query.serviceId } },
        },
        select: { id: true },
      }),
    ]);
    if (!service) throw invalidField("serviceId", "Escolha um serviço da lista.");

    const days = await availableDays(prisma, {
      service,
      professionalIds: professionals.map(({ id }) => id),
      from: query.from,
      days: query.days,
      window: customerWindow(settings, now()),
    });
    res.json(days);
  });

  const bookingLimit = limiter(
    10 * 60_000,
    limits.bookings,
    "Muitos agendamentos seguidos. Espere alguns minutos ou fale com a gente pelo WhatsApp.",
    { skipFailedRequests: true },
  );
  router.post("/appointments", bookingLimit, async (req, res) => {
    const input = v.parse(bookingSchema, req.body);
    const settings = await readSettings(prisma);
    const { appointment, token } = await createAppointment(
      prisma,
      input,
      customerWindow(settings, now()),
      { id: null, name: input.customerName },
    );
    const receipt = toReceipt(appointment, settings.cancelLimitHours, now());
    res.status(201).json({ token, receipt });
  });

  router.get("/appointments/:token", async (req, res) => {
    const [settings, appointment] = await Promise.all([
      readSettings(prisma),
      prisma.appointment.findUnique({
        where: { cancelTokenHash: hashToken(req.params.token) },
        include: appointmentInclude,
      }),
    ]);
    if (!appointment) throw notFound("Agendamento");
    res.json(toReceipt(appointment, settings.cancelLimitHours, now()));
  });

  // Só POST cancela. O WhatsApp e os e-mails abrem links sozinhos para montar a prévia,
  // e um GET que cancela apagaria o horário sem ninguém pedir.
  router.post("/appointments/:token/cancel", async (req, res) => {
    const { cancelLimitHours } = await readSettings(prisma);
    const canceled = await cancelByToken(prisma, req.params.token, cancelLimitHours, now());
    res.json(toReceipt(canceled, cancelLimitHours, now()));
  });

  return router;
}
