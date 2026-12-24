import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { pendingMigrations, refreshDemo } from "../src/startup";
import { cleanDatabase, createTestApp, createUser, prisma } from "./helpers";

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
    expect(await refreshDemo(inject("databaseUrl"))).toBe(false);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.appointment.count()).toBe(0);
  });

  it("dois processos ligando juntos montam a demonstração uma vez só", async () => {
    const url = inject("databaseUrl");
    const results = await Promise.all([refreshDemo(url), refreshDemo(url)]);
    expect(results.sort()).toEqual([false, true]);
    expect(await prisma.professional.count()).toBe(5);
  });
});
