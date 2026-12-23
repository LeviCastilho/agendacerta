import { beforeEach, describe, expect, it } from "vitest";
import {
  at,
  booking,
  cleanDatabase,
  createProfessional,
  createService,
  createTestApp,
  createUser,
  prisma,
  signIn,
  TODAY,
  TOMORROW,
} from "./helpers";

const app = createTestApp();
let serviceId: number;
let anaId: number;

beforeEach(async () => {
  await cleanDatabase();
  serviceId = (await createService()).id;
  anaId = (await createProfessional([serviceId])).id;
});

const book = (data = {}) =>
  app.post("/api/public/appointments").send(booking({ serviceId, professionalId: anaId, ...data }));

const freeTimes = async (query: object, date = TOMORROW): Promise<string[]> => {
  const response = await app
    .get("/api/public/availability")
    .query({ serviceId, from: date, days: 1, ...query });
  return response.body[0].slots.map((slot: { time: string }) => slot.time);
};

describe("agendar pela página pública", () => {
  it("gera código e link, e o horário some da lista com a limpeza junto", async () => {
    expect(await freeTimes({ professionalId: anaId })).toContain("09:00");

    const response = await book({ note: "Primeira vez" });
    expect(response.status).toBe(201);
    expect(response.body.receipt).toMatchObject({
      status: "SCHEDULED",
      date: TOMORROW,
      time: "09:00",
      service: "Corte",
      professional: "Ana",
      priceCents: 50_00,
      canCancel: true,
    });
    expect(response.body.receipt.code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);

    const times = await freeTimes({ professionalId: anaId });
    expect(times[0]).toBe("09:45");
  });

  it("o banco guarda UTC e só o hash do token", async () => {
    const { body } = await book();
    const saved = await prisma.appointment.findFirstOrThrow();
    expect(saved.startsAt.toISOString()).toBe("2026-03-11T12:00:00.000Z");
    expect(saved.customerPhone).toBe("5511900000000");
    expect(saved.cancelTokenHash).not.toContain(body.token);
  });

  it("recusa horário já ocupado com 409 e mensagem clara", async () => {
    await book();
    const second = await book({ customerName: "Outra pessoa" });
    expect(second.status).toBe(409);
    expect(second.body.error).toEqual({
      code: "SLOT_TAKEN",
      message: "Esse horário acabou de ficar indisponível. Escolha outro.",
    });
  });

  it("cancelado libera o horário", async () => {
    const { body } = await book();
    await app.post(`/api/public/appointments/${body.token}/cancel`);
    expect(await freeTimes({ professionalId: anaId })).toContain("09:00");
    expect((await book()).status).toBe(201);
  });

  it.each([
    ["passado", at("08:00", "2026-03-09")],
    ["antes da antecedência mínima", at("08:45", TODAY)],
    ["além da janela de 30 dias", at("09:00", "2026-04-10")],
  ])("recusa no servidor: %s", async (_case, startsAt) => {
    const response = await book({ startsAt });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("OUTSIDE_WINDOW");
    expect(await prisma.appointment.count()).toBe(0);
  });

  it("aceita o último dia da janela", async () => {
    expect((await book({ startsAt: at("09:00", "2026-04-09") })).status).toBe(201);
  });

  it.each([
    ["na pausa", at("12:00")],
    ["depois do expediente", at("17:30")],
    ["fora da grade de 15 minutos", at("09:07")],
  ])("recusa horário que a página não oferece: %s", async (_case, startsAt) => {
    expect((await book({ startsAt })).status).toBe(409);
  });

  it("aponta cada campo inválido", async () => {
    const response = await book({ customerName: " ", customerPhone: "1234" });
    expect(response.status).toBe(422);
    expect(Object.keys(response.body.error.fields)).toEqual(["customerName", "customerPhone"]);
  });

  it("recusa profissional que não faz o serviço, desativado ou inexistente", async () => {
    const other = await createProfessional([], { name: "Beto" });
    expect((await book({ professionalId: other.id })).status).toBe(422);
    await prisma.professional.update({ where: { id: anaId }, data: { active: false } });
    expect((await book()).status).toBe(422);
    expect((await book({ professionalId: 999_999 })).status).toBe(422);
  });

  it("limita agendamentos seguidos do mesmo endereço", async () => {
    const limited = createTestApp({ limits: { requests: 100, bookings: 2 } });
    const send = (startsAt: string) =>
      limited.post("/api/public/appointments").send(booking({ serviceId, startsAt }));
    expect((await send(at("09:00"))).status).toBe(201);
    // Errar e corrigir não gasta o limite.
    expect((await send(at("09:00"))).status).toBe(409);
    expect((await send(at("10:00"))).status).toBe(201);
    const blocked = await send(at("11:00"));
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/Muitos agendamentos/);
  });
});

describe("duas pessoas ao mesmo tempo", () => {
  const statuses = (responses: { status: number }[]) =>
    responses.map(({ status }) => status).sort();

  it("no mesmo horário, só uma reserva passa", async () => {
    const responses = await Promise.all([book(), book({ customerName: "Outra pessoa" })]);
    expect(statuses(responses)).toEqual([201, 409]);
    expect(await prisma.appointment.count()).toBe(1);
  });

  it("em horários diferentes que se sobrepõem, só uma passa", async () => {
    const responses = await Promise.all([
      book({ startsAt: at("09:00") }),
      book({ startsAt: at("09:15") }),
      book({ startsAt: at("09:30") }),
    ]);
    expect(statuses(responses)).toEqual([201, 409, 409]);
  });

  it("sem preferência, 8 pedidos para 3 profissionais livres geram 3 reservas, uma em cada", async () => {
    await createProfessional([serviceId], { name: "Beto" });
    await createProfessional([serviceId], { name: "Cris" });
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => book({ professionalId: null })),
    );
    expect(statuses(responses)).toEqual([201, 201, 201, 409, 409, 409, 409, 409]);
    const saved = await prisma.appointment.findMany();
    expect(new Set(saved.map(({ professionalId }) => professionalId)).size).toBe(3);
  });

  it("cliente no site e dono no painel disputam a mesma trava", async () => {
    const cookie = await signIn(app, (await createUser("OWNER")).email);
    const responses = await Promise.all([
      book(),
      app
        .post("/api/appointments")
        .set("cookie", cookie)
        .send(booking({ serviceId, professionalId: anaId })),
    ]);
    expect(statuses(responses)).toEqual([201, 409]);
  });

  it("reserva e bloqueio de agenda no mesmo horário não passam juntos", async () => {
    const cookie = await signIn(app, (await createUser("OWNER")).email);
    const responses = await Promise.all([
      book(),
      app
        .post(`/api/professionals/${anaId}/time-off`)
        .set("cookie", cookie)
        .send({ kind: "BLOCK", date: TOMORROW, start: "09:00", end: "10:00" }),
    ]);
    expect(statuses(responses)).toEqual([201, 409]);
  });
});

describe("sem preferência de profissional", () => {
  it("mostra a união dos horários e escolhe quem está mais livre no dia", async () => {
    const beto = await createProfessional([serviceId], { name: "Beto", end: "19:00" });
    await book({ startsAt: at("14:00") });

    expect(await freeTimes({})).toContain("18:15");
    expect(await freeTimes({ professionalId: anaId })).not.toContain("18:15");

    const response = await book({ professionalId: null, startsAt: at("10:00") });
    expect(response.body.receipt.professional).toBe("Beto");
    expect(await prisma.appointment.count({ where: { professionalId: beto.id } })).toBe(1);
  });
});
