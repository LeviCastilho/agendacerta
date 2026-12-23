import { Router } from "express";
import { z } from "zod";
import type { User } from "../contracts";
import type { PrismaClient } from "../db";
import { conflict, forbidden, invalidField, notFound } from "../errors";
import { hashPassword } from "../password";
import * as v from "../validation";
import { assertEmailFree } from "./auth";

const userSchema = z.object({
  name: v.text("o nome", 2, 80),
  email: v.email,
  role: z.enum(["OWNER", "EMPLOYEE"]),
  professionalId: v.id.nullable().default(null),
  active: z.boolean().default(true),
  password: v.newPassword.optional(),
});
const newUserSchema = userSchema.extend({ password: v.newPassword });

const select = {
  id: true,
  name: true,
  email: true,
  role: true,
  professionalId: true,
  isDemo: true,
  active: true,
};

export function userRoutes(prisma: PrismaClient): Router {
  const router = Router();

  /** Funcionário precisa de um profissional, porque é a agenda dele que aparece no painel. */
  async function checkLink(input: z.infer<typeof userSchema>, userId?: number) {
    if (input.role === "OWNER") return null;
    if (!input.professionalId) {
      throw invalidField("professionalId", "Escolha de quem é a agenda deste funcionário.");
    }
    const professional = await prisma.professional.findUnique({
      where: { id: input.professionalId },
      include: { user: { select: { id: true } } },
    });
    if (!professional) throw invalidField("professionalId", "Escolha alguém da lista.");
    if (professional.user && professional.user.id !== userId) {
      throw invalidField("professionalId", "Este profissional já tem um usuário.");
    }
    return professional.id;
  }

  router.get("/", async (_req, res) => {
    const users = await prisma.user.findMany({ select, orderBy: { id: "asc" } });
    res.json(users satisfies User[]);
  });

  router.post("/", async (req, res) => {
    const { password, ...input } = v.parse(newUserSchema, req.body);
    await assertEmailFree(prisma, input.email);
    const professionalId = await checkLink(input);
    const user = await prisma.user.create({
      data: {
        ...input,
        professionalId,
        passwordHash: await hashPassword(password),
        // Conta criada por uma conta pública também é de demonstração.
        isDemo: res.locals.user.isDemo,
      },
      select,
    });
    res.status(201).json(user);
  });

  router.put("/:id", async (req, res) => {
    const id = v.readId(req, "Usuário");
    const current = await prisma.user.findUnique({ where: { id } });
    if (!current) throw notFound("Usuário");
    // Vale também por aqui: senão bastaria entrar como dono para trocar a senha pública.
    if (current.isDemo) throw forbidden("Conta de demonstração não pode ser alterada.");

    const { password, ...input } = v.parse(userSchema, req.body);
    if (id === res.locals.user.id && (input.role !== "OWNER" || !input.active)) {
      throw conflict("OWN_ACCESS", "Você não pode tirar o seu próprio acesso de dono.");
    }
    await assertEmailFree(prisma, input.email, id);
    const professionalId = await checkLink(input, id);

    const passwordHash = password && (await hashPassword(password));
    const user = await prisma.user.update({
      where: { id },
      data: {
        ...input,
        professionalId,
        ...(passwordHash && { passwordHash, sessionVersion: { increment: 1 } }),
      },
      select,
    });
    res.json(user);
  });

  return router;
}
