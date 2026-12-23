import { Router } from "express";
import { z } from "zod";
import { lockProfessionals } from "../booking";
import type { Professional } from "../contracts";
import type { Prisma, PrismaClient } from "../db";
import { conflict, invalidField, notFound } from "../errors";
import { addDays, instantAt, localDate, minuteOf, timeOf } from "../time";
import * as v from "../validation";

const professionalSchema = z.object({
  name: v.text("o nome", 2, 80),
  specialty: v.optionalText(80),
  active: z.boolean().default(true),
  serviceIds: z.array(v.id).max(100).default([]),
});

const dayHoursSchema = z
  .object({
    weekday: z.number().int().min(1).max(7),
    start: v.time,
    end: v.time,
    breakStart: v.time.nullable(),
    breakEnd: v.time.nullable(),
  })
  // Horários em HH:MM comparam certo como texto.
  .refine(({ start, end }) => start < end, {
    path: ["end"],
    message: "O fim precisa ser depois do início.",
  })
  .refine(({ breakStart, breakEnd }) => (breakStart === null) === (breakEnd === null), {
    path: ["breakEnd"],
    message: "Preencha o início e o fim da pausa.",
  })
  .refine(
    ({ start, end, breakStart, breakEnd }) =>
      breakStart === null ||
      breakEnd === null ||
      (start <= breakStart && breakStart < breakEnd && breakEnd <= end),
    { path: ["breakEnd"], message: "A pausa precisa ficar dentro do expediente." },
  );

const hoursSchema = z.object({
  days: z
    .array(dayHoursSchema)
    .max(7)
    .refine((days) => new Set(days.map(({ weekday }) => weekday)).size === days.length, {
      message: "Cada dia da semana só pode aparecer uma vez.",
    }),
});

const timeOffSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("DAY_OFF"),
    date: v.date,
    endDate: v.date,
    reason: v.optionalText(120),
  }),
  z.object({
    kind: z.literal("BLOCK"),
    date: v.date,
    start: v.time,
    end: v.time,
    reason: v.optionalText(120),
  }),
]);

export function professionalRoutes(prisma: PrismaClient, now: () => Date): Router {
  const router = Router();

  const load = async (where: Prisma.ProfessionalWhereInput): Promise<Professional[]> => {
    const rows = await prisma.professional.findMany({
      where,
      include: {
        services: { select: { serviceId: true } },
        workingHours: { orderBy: { weekday: "asc" } },
        timeOff: { where: { endsAt: { gt: now() } }, orderBy: { startsAt: "asc" } },
      },
      orderBy: { id: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      specialty: row.specialty,
      active: row.active,
      serviceIds: row.services.map(({ serviceId }) => serviceId),
      hours: row.workingHours.map((hours) => ({
        weekday: hours.weekday,
        start: timeOf(hours.startMinute),
        end: timeOf(hours.endMinute),
        breakStart: hours.breakStartMinute === null ? null : timeOf(hours.breakStartMinute),
        breakEnd: hours.breakEndMinute === null ? null : timeOf(hours.breakEndMinute),
      })),
      timeOff: row.timeOff.map(({ id, kind, reason, startsAt, endsAt }) => ({
        id,
        kind,
        reason,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
      })),
    }));
  };
  const loadOne = async (id: number) => {
    const [professional] = await load({ id });
    if (!professional) throw notFound("Profissional");
    return professional;
  };

  /** Agendamentos em aberto que ocupam a agenda do profissional no período. */
  const openAppointments = (
    db: PrismaClient | Prisma.TransactionClient,
    professionalId: number,
    start: Date,
    end?: Date,
  ) =>
    db.appointment.count({
      where: {
        professionalId,
        status: { in: ["SCHEDULED", "CONFIRMED"] },
        startsAt: { lt: end },
        busyUntil: { gt: start },
      },
    });

  router.get("/", async (_req, res) => {
    res.json(await load({}));
  });

  router.post("/", async (req, res) => {
    const { serviceIds, ...data } = v.parse(professionalSchema, req.body);
    await assertServices(prisma, serviceIds);
    const { id } = await prisma.professional.create({
      data: { ...data, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } },
    });
    res.status(201).json(await loadOne(id));
  });

  router.put("/:id", async (req, res) => {
    const { id } = await loadOne(v.readId(req, "Profissional"));
    const { serviceIds, ...data } = v.parse(professionalSchema, req.body);
    await assertServices(prisma, serviceIds);

    await prisma.$transaction(
      async (tx) => {
        await lockProfessionals(tx, [id]);
        if (!data.active) {
          const open = await openAppointments(tx, id, now());
          if (open > 0) {
            throw conflict("HAS_APPOINTMENTS", `${describe(open)} Remarque ou cancele antes.`);
          }
        }
        await tx.professionalService.deleteMany({ where: { professionalId: id } });
        await tx.professional.update({
          where: { id },
          data: { ...data, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } },
        });
      },
      { isolationLevel: "ReadCommitted" },
    );
    res.json(await loadOne(id));
  });

  router.delete("/:id", async (req, res) => {
    const { id } = await loadOne(v.readId(req, "Profissional"));
    const [appointments, users] = await Promise.all([
      prisma.appointment.count({ where: { professionalId: id } }),
      prisma.user.count({ where: { professionalId: id } }),
    ]);
    if (appointments + users > 0) {
      throw conflict(
        "IN_USE",
        "Este profissional já tem agendamentos ou um usuário ligado. Desative para manter o histórico.",
      );
    }
    await prisma.professional.delete({ where: { id } });
    res.status(204).end();
  });

  router.put("/:id/hours", async (req, res) => {
    const { id } = await loadOne(v.readId(req, "Profissional"));
    const { days } = v.parse(hoursSchema, req.body);
    await prisma.$transaction(async (tx) => {
      await lockProfessionals(tx, [id]);
      await tx.workingHours.deleteMany({ where: { professionalId: id } });
      await tx.workingHours.createMany({
        data: days.map((day) => ({
          professionalId: id,
          weekday: day.weekday,
          startMinute: minuteOf(day.start),
          endMinute: minuteOf(day.end),
          breakStartMinute: day.breakStart === null ? null : minuteOf(day.breakStart),
          breakEndMinute: day.breakEnd === null ? null : minuteOf(day.breakEnd),
        })),
      });
    });
    res.json(await loadOne(id));
  });

  router.post("/:id/time-off", async (req, res) => {
    const { id } = await loadOne(v.readId(req, "Profissional"));
    const input = v.parse(timeOffSchema, req.body);
    const [startsAt, endsAt] =
      input.kind === "DAY_OFF"
        ? [instantAt(input.date, 0), instantAt(addDays(input.endDate, 1), 0)]
        : [
            instantAt(input.date, minuteOf(input.start)),
            instantAt(input.date, minuteOf(input.end)),
          ];

    if (endsAt <= startsAt) {
      throw input.kind === "DAY_OFF"
        ? invalidField("endDate", "O último dia não pode ser antes do primeiro.")
        : invalidField("end", "O fim precisa ser depois do início.");
    }
    if (input.date < localDate(now())) throw invalidField("date", "Escolha de hoje em diante.");

    await prisma.$transaction(
      async (tx) => {
        await lockProfessionals(tx, [id]);
        const open = await openAppointments(tx, id, startsAt, endsAt);
        if (open > 0) {
          throw conflict("HAS_APPOINTMENTS", `${describe(open)} Remarque ou cancele antes.`);
        }
        await tx.timeOff.create({
          data: { professionalId: id, kind: input.kind, reason: input.reason, startsAt, endsAt },
        });
      },
      { isolationLevel: "ReadCommitted" },
    );
    res.status(201).json(await loadOne(id));
  });

  router.delete("/:id/time-off/:timeOffId", async (req, res) => {
    const professionalId = v.readId(req, "Profissional");
    const id = v.readId(req, "Bloqueio", "timeOffId");
    const { count } = await prisma.timeOff.deleteMany({ where: { id, professionalId } });
    if (count === 0) throw notFound("Bloqueio");
    res.json(await loadOne(professionalId));
  });

  return router;
}

const describe = (open: number) =>
  open === 1
    ? "Há 1 agendamento em aberto na agenda."
    : `Há ${open} agendamentos em aberto na agenda.`;

async function assertServices(prisma: PrismaClient, ids: number[]) {
  const found = await prisma.service.count({ where: { id: { in: ids } } });
  if (found !== new Set(ids).size) throw invalidField("serviceIds", "Escolha serviços da lista.");
}
