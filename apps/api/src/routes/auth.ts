import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { accounts } from "../../prisma/demo-data";
import type { ApiErrorBody, DemoAccount, SessionUser } from "../contracts";
import type { PrismaClient } from "../db";
import { ApiError, forbidden, invalidField } from "../errors";
import { hashPassword, verifyPassword } from "../password";
import type { Session } from "../session";
import * as v from "../validation";

const loginSchema = z.object({
  email: v.email,
  password: z.string("Preencha a senha.").min(1, "Preencha a senha.").max(128),
});

const accountSchema = z.object({
  email: v.email,
  currentPassword: v.text("a senha atual", 1, 128),
  newPassword: v.newPassword.optional(),
});

/** Hash de uma senha que ninguém usa. Ver o comentário em POST /login. */
const decoyHash = hashPassword(crypto.randomUUID());

export async function assertEmailFree(prisma: PrismaClient, email: string, exceptId?: number) {
  const taken = await prisma.user.findFirst({ where: { email, id: { not: exceptId } } });
  if (taken) throw invalidField("email", "Este e-mail já está em uso.");
}

export function authRoutes(prisma: PrismaClient, session: Session): Router {
  const router = Router();

  const loginLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    // Só tentativa errada conta: quem acerta a senha nunca é bloqueado.
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        code: "TOO_MANY_REQUESTS",
        message: "Muitas tentativas. Espere 15 minutos e tente de novo.",
      },
    } satisfies ApiErrorBody,
  });

  router.post("/auth/login", loginLimit, async (req, res) => {
    const input = v.parse(loginSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email } });

    // Confere uma senha mesmo quando o e-mail não existe. Sem isso, a diferença no
    // tempo de resposta mostraria quais e-mails têm conta.
    const valid = await verifyPassword(user?.passwordHash ?? (await decoyHash), input.password);
    if (!user?.active || !valid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-mail ou senha incorretos.");
    }

    await session.start(res, user);
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      professionalId: user.professionalId,
      isDemo: user.isDemo,
    } satisfies SessionUser);
  });

  /**
   * Contas que a tela de login oferece em um clique. Só responde alguma coisa quando elas
   * existem no banco como demonstração: em uma instalação de verdade a lista é vazia.
   */
  router.get("/auth/demo-accounts", async (_req, res) => {
    const inUse = await prisma.user.findMany({
      where: { isDemo: true, active: true },
      select: { email: true },
    });
    const emails = new Set(inUse.map(({ email }) => email));
    res.json(
      accounts.flatMap(({ role, email, password }) =>
        emails.has(email) ? [{ role, email, password }] : [],
      ) satisfies DemoAccount[],
    );
  });

  router.post("/auth/logout", (_req, res) => {
    session.end(res);
    res.status(204).end();
  });

  router.get("/auth/me", session.require, (_req, res) => {
    res.json(res.locals.user);
  });

  router.put("/account", session.require, async (req, res) => {
    const { user } = res.locals;
    if (user.isDemo) throw forbidden("Conta de demonstração não pode trocar e-mail nem senha.");

    const input = v.parse(accountSchema, req.body);
    const current = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(current.passwordHash, input.currentPassword))) {
      throw invalidField("currentPassword", "Senha atual incorreta.");
    }
    await assertEmailFree(prisma, input.email, user.id);

    const passwordHash = input.newPassword && (await hashPassword(input.newPassword));
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        email: input.email,
        // Senha nova derruba as outras sessões abertas.
        ...(passwordHash && { passwordHash, sessionVersion: { increment: 1 } }),
      },
    });

    await session.start(res, updated);
    res.json({ ...user, email: updated.email } satisfies SessionUser);
  });

  return router;
}
