import { Router } from "express";
import { z } from "zod";
import type { BusinessSettings } from "../contracts";
import type { PrismaClient } from "../db";
import { invalidField } from "../errors";
import { readSettings } from "../settings";
import * as v from "../validation";

const settingsSchema = z.object({
  businessName: v.text("o nome do negócio", 2, 80),
  whatsapp: v.optionalPhone,
  minNoticeMinutes: v.integer(0, 7 * 24 * 60),
  maxDaysAhead: v.integer(1, 180),
  cancelLimitHours: v.integer(0, 7 * 24),
});

export function settingsRoutes(prisma: PrismaClient): Router {
  const router = Router();

  const send = async (): Promise<BusinessSettings> => {
    const { id: _id, updatedAt: _updatedAt, ...settings } = await readSettings(prisma);
    return settings;
  };

  router.get("/", async (_req, res) => {
    res.json(await send());
  });

  router.put("/", async (req, res) => {
    const data = v.parse(settingsSchema, req.body);
    const { whatsapp } = await readSettings(prisma);
    // Senão qualquer visitante poderia receber as mensagens dos outros.
    if (res.locals.user.isDemo && data.whatsapp !== whatsapp) {
      throw invalidField("whatsapp", "Conta de demonstração não pode trocar o WhatsApp.");
    }
    await prisma.settings.update({ where: { id: 1 }, data });
    res.json(await send());
  });

  return router;
}
