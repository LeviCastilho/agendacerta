import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { seedDemo } from "../prisma/demo";
import { pendingMigrations, refreshDemo } from "../src/startup";
import { cleanDatabase, createService, createTestApp, createUser, prisma } from "./helpers";

describe("site e API no mesmo endereço", () => {
  let webDir: string;
  beforeAll(() => {
    webDir = mkdtempSync(path.join(tmpdir(), "agendacerta-"));
    mkdirSync(path.join(webDir, "assets"));
    writeFileSync(path.join(webDir, "index.html"), "<title>AgendaCerta</title>");
    writeFileSync(path.join(webDir, "assets/app-123.js"), "1;");
  });
  afterAll(() => rmSync(webDir, { recursive: true }));

  it("entrega o index.html em qualquer rota da tela, sem guardar em cache", async () => {
    const app = createTestApp({ webDir });
    for (const route of ["/", "/entrar", "/painel/qualquer"]) {
      const response = await app.get(route).expect(200);
      expect(response.text).toContain("AgendaCerta");
      expect(response.headers["cache-control"]).toBe("no-cache");
    }
  });

  it("guarda os assets por um ano, e o que não existe é 404 em vez de HTML", async () => {
    const app = createTestApp({ webDir });
    const asset = await app.get("/assets/app-123.js").expect(200);
    expect(asset.headers["cache-control"]).toContain("immutable");
    const missing = await app.get("/assets/antigo.js").expect(404);
    expect(missing.text).not.toContain("<title>");
  });

  it("não engole a API: sem sessão continua 401 em JSON", async () => {
    const response = await createTestApp({ webDir }).get("/api/appointments").expect(401);
    expect(response.body.error.code).toBeTruthy();
  });
});

describe("preparo do banco ao iniciar", { timeout: 90_000 }, () => {
  beforeEach(() => cleanDatabase());

  it("não vê migration pendente em um banco em dia", async () => {
    expect(await pendingMigrations(prisma)).toEqual([]);
  });

  it("DEMO não cria contas de senha pública em banco com usuários reais", async () => {
    await createUser("OWNER");
    expect(await refreshDemo(inject("databaseUrl"))).toBe("skipped");
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.appointment.count()).toBe(0);
  });

  it("dois processos ligando juntos montam a demonstração uma vez só", async () => {
    const url = inject("databaseUrl");
    const results = await Promise.all([refreshDemo(url), refreshDemo(url)]);
    expect(results.sort()).toEqual(["filled", "skipped"]);
    expect(await prisma.professional.count()).toBe(5);
  });

  it("no dia seguinte apaga o que os visitantes deixaram, e só uma vez", async () => {
    const url = inject("databaseUrl");
    // 23h50 e 0h10 em São Paulo: vinte minutos, mas outro dia.
    const night = new Date("2026-03-11T02:50:00Z");
    const nextDay = new Date("2026-03-11T03:10:00Z");
    await prisma.settings.deleteMany();
    await seedDemo(prisma, night);
    const visitor = { customerName: "Nome de visitante" };
    const { id } = await prisma.appointment.findFirstOrThrow();
    await prisma.appointment.update({ where: { id }, data: visitor });
    await prisma.settings.updateMany({ data: { businessName: "Nome trocado" } });
    await createUser("OWNER", { isDemo: true, createdAt: night });

    expect(await refreshDemo(url, night)).toBe("filled");
    expect(await prisma.appointment.count({ where: visitor })).toBe(1);

    expect(await refreshDemo(url, nextDay)).toBe("reset");
    expect(await prisma.appointment.count({ where: visitor })).toBe(0);
    expect(await prisma.appointment.count()).toBeGreaterThan(100);
    expect((await prisma.settings.findFirstOrThrow()).businessName).toBe("Barbearia Régua");
    expect(await prisma.user.count()).toBe(2);

    expect(await refreshDemo(url, nextDay)).toBe("filled");
  });

  it("um único usuário real no banco impede a limpeza", async () => {
    await createUser("OWNER", { isDemo: true, createdAt: new Date("2026-01-01") });
    await createUser("OWNER");
    await createService({ name: "Serviço de verdade" });
    expect(await refreshDemo(inject("databaseUrl"))).toBe("skipped");
    expect(await prisma.service.count()).toBe(1);
    expect(await prisma.user.count()).toBe(2);
  });

  it("a API espera a demonstração ficar pronta", async () => {
    let finish = () => {};
    const busy = new Promise<void>((resolve) => (finish = resolve));
    let answered = false;
    const request = createTestApp({ busy: () => busy })
      .get("/api/public/info")
      .then(({ status }) => {
        answered = true;
        return status;
      });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(answered).toBe(false);
    finish();
    expect(await request).toBe(200);
  });
});
