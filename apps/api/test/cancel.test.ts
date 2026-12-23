import { beforeEach, describe, expect, it } from "vitest";
import {
  at,
  booking,
  cleanDatabase,
  createProfessional,
  createService,
  createTestApp,
  NOW,
  prisma,
} from "./helpers";

let clock = NOW;
const app = createTestApp({ now: () => clock });
let token: string;

/** Horário marcado: amanhã às 9h. O limite de cancelamento é de 3 horas, ou seja, 6h. */
beforeEach(async () => {
  clock = NOW;
  await cleanDatabase();
  const service = await createService();
  await createProfessional([service.id]);
  const { body } = await app
    .post("/api/public/appointments")
    .send(booking({ serviceId: service.id }));
  token = body.token;
});

const open = (value = token) => app.get(`/api/public/appointments/${value}`);
const cancel = (value = token) => app.post(`/api/public/appointments/${value}/cancel`);

describe("cancelar pelo link", () => {
  it("abrir o link mostra o agendamento e não cancela", async () => {
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ canCancel: true, cancelUntil: at("06:00") });
    expect(JSON.stringify(response.body)).not.toContain("5511900000000");
    expect((await prisma.appointment.findFirstOrThrow()).status).toBe("SCHEDULED");
  });

  it("cancela até o último minuto do prazo e registra que foi o cliente", async () => {
    clock = new Date(at("06:00"));
    const response = await cancel();
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "CANCELED", canCancel: false });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "CANCELED" } });
    expect(log).toMatchObject({ actorId: null, actorName: "Cliente de teste" });
  });

  it("depois do prazo, recusa e manda falar com a barbearia", async () => {
    clock = new Date(+new Date(at("06:00")) + 1000);
    expect((await open()).body.canCancel).toBe(false);
    const response = await cancel();
    expect(response.status).toBe(409);
    expect(response.body.error.message).toMatch(/prazo.*WhatsApp/);
    expect((await prisma.appointment.findFirstOrThrow()).status).toBe("SCHEDULED");
  });

  it("dois cliques ao mesmo tempo cancelam uma vez só", async () => {
    const responses = await Promise.all([cancel(), cancel()]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.auditLog.count({ where: { action: "CANCELED" } })).toBe(1);
  });

  it("token errado, ou o código no lugar do token, não encontra nada", async () => {
    const { code } = await prisma.appointment.findFirstOrThrow();
    for (const value of ["errado", code, `${token}x`]) {
      expect((await open(value)).status).toBe(404);
      expect((await cancel(value)).status).toBe(404);
    }
  });
});
