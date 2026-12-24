import { beforeAll, describe, expect, it } from "vitest";
import { resetRefusal, seedDemo } from "../prisma/demo";
import { cleanDatabase, prisma } from "./helpers";

describe("reset da demonstração", () => {
  const local = "mysql://u:s@127.0.0.1:3308/agendacerta";

  it("é recusado em produção e em banco que não é local", () => {
    expect(resetRefusal("production", local)).toMatch(/produção/);
    expect(resetRefusal(undefined, "mysql://u:s@banco.exemplo.com:3306/a")).toMatch(/local/);
    expect(resetRefusal("development", local)).toBeNull();
  });
});

/** O exemplo tem meses de movimento, então criar tudo leva alguns segundos. */
const SEED_TIMEOUT = 90_000;

describe("seed", { timeout: SEED_TIMEOUT }, () => {
  const now = new Date();
  beforeAll(async () => {
    await cleanDatabase();
    await seedDemo(prisma, now);
  }, SEED_TIMEOUT);

  it("cria 5 profissionais, 9 serviços e agenda cheia dos dois lados de hoje", async () => {
    expect(await prisma.professional.count()).toBe(5);
    expect(await prisma.service.count()).toBe(9);
    expect(await prisma.appointment.count({ where: { startsAt: { lt: now } } })).toBeGreaterThan(
      50,
    );
    expect(await prisma.appointment.count({ where: { startsAt: { gt: now } } })).toBeGreaterThan(
      50,
    );
  });

  it("respeita a própria regra: nenhum agendamento se sobrepõe", async () => {
    const rows = await prisma.appointment.findMany({
      where: { status: { not: "CANCELED" } },
      orderBy: [{ professionalId: "asc" }, { startsAt: "asc" }],
    });
    const clashes = rows.filter((row, index) => {
      const next = rows[index + 1];
      return next?.professionalId === row.professionalId && next.startsAt < row.busyUntil;
    });
    expect(clashes).toEqual([]);
  });

  it("nenhum histórico aconteceu no futuro", async () => {
    expect(await prisma.auditLog.count({ where: { createdAt: { gt: now } } })).toBe(0);
  });

  it("rodar de novo não duplica, e em outro dia completa os dias novos", async () => {
    const before = await prisma.appointment.count();
    await seedDemo(prisma, now);
    expect(await prisma.appointment.count()).toBe(before);

    const nextWeek = new Date(+now + 7 * 86_400_000);
    await seedDemo(prisma, nextWeek);
    expect(await prisma.appointment.count()).toBeGreaterThan(before);
    const stale = await prisma.appointment.count({
      where: { status: { in: ["SCHEDULED", "CONFIRMED"] }, endsAt: { lt: nextWeek } },
    });
    expect(stale).toBe(0);
  });
});
