import { Router } from "express";
import { z } from "zod";
import type { Service } from "../contracts";
import type { PrismaClient } from "../db";
import { conflict, notFound } from "../errors";
import * as v from "../validation";

const serviceSchema = z.object({
  name: v.text("o nome do serviço", 2, 80),
  description: v.optionalText(200),
  durationMinutes: v.integer(5, 480),
  cleanupMinutes: v.integer(0, 120),
  priceCents: v.integer(0, 1_000_000_00),
  active: z.boolean().default(true),
});

const select = {
  id: true,
  name: true,
  description: true,
  durationMinutes: true,
  cleanupMinutes: true,
  priceCents: true,
  active: true,
};

export function serviceRoutes(prisma: PrismaClient): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const services = await prisma.service.findMany({ select, orderBy: { id: "asc" } });
    res.json(services satisfies Service[]);
  });

  router.post("/", async (req, res) => {
    const data = v.parse(serviceSchema, req.body);
    res.status(201).json(await prisma.service.create({ data, select }));
  });

  router.put("/:id", async (req, res) => {
    const id = v.readId(req, "Serviço");
    const data = v.parse(serviceSchema, req.body);
    const { count } = await prisma.service.updateMany({ where: { id }, data });
    if (count === 0) throw notFound("Serviço");
    res.json(await prisma.service.findUniqueOrThrow({ where: { id }, select }));
  });

  router.delete("/:id", async (req, res) => {
    const id = v.readId(req, "Serviço");
    if (await prisma.appointment.count({ where: { serviceId: id } })) {
      throw conflict(
        "IN_USE",
        "Este serviço já tem agendamentos. Desative para tirar da página e manter o histórico.",
      );
    }
    const { count } = await prisma.service.deleteMany({ where: { id } });
    if (count === 0) throw notFound("Serviço");
    res.status(204).end();
  });

  return router;
}
