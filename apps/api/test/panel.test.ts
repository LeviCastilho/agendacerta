import { beforeEach, describe, expect, it } from "vitest";
import {
  at,
  booking,
  cleanDatabase,
  createProfessional,
  createService,
  createTestApp,
  createUser,
  NOW,
  prisma,
  signIn,
  TODAY,
  TOMORROW,
} from "./helpers";

let clock = NOW;
const app = createTestApp({ now: () => clock });
let owner: string;
let serviceId: number;
let anaId: number;
let betoId: number;

beforeEach(async () => {
  clock = NOW;
  await cleanDatabase();
  serviceId = (await createService()).id;
  anaId = (await createProfessional([serviceId])).id;
  betoId = (await createProfessional([serviceId], { name: "Beto" })).id;
  owner = await signIn(app, (await createUser("OWNER", { name: "Dona Lia" })).email);
});

const send = (method: "get" | "post" | "put" | "delete", path: string, body?: object) =>
  app[method](`/api${path}`).set("cookie", owner).send(body);

const create = async (data = {}) =>
  (await send("post", "/appointments", booking({ serviceId, professionalId: anaId, ...data })))
    .body;

describe("marcar pelo painel", () => {
  it("dispensa telefone e antecedência mínima, mas não aceita o passado", async () => {
    clock = new Date(at("09:20", TODAY));
    const response = await send(
      "post",
      "/appointments",
      booking({
        serviceId,
        professionalId: anaId,
        startsAt: at("09:30", TODAY),
        customerPhone: "",
      }),
    );
    expect(response.status).toBe(201);
    const past = booking({ serviceId, professionalId: betoId, startsAt: at("09:15", TODAY) });
    expect((await send("post", "/appointments", past)).status).toBe(422);
  });
});

describe("remarcar", () => {
  it("libera o horário antigo, volta para agendado e registra de onde para onde", async () => {
    const { id } = await create();
    await send("put", `/appointments/${id}/status`, { status: "CONFIRMED" });
    const response = await send("put", `/appointments/${id}/schedule`, {
      professionalId: betoId,
      startsAt: at("14:00"),
    });
    expect(response.body).toMatchObject({ status: "SCHEDULED", startMinute: 14 * 60 });
    expect(response.body.professional.name).toBe("Beto");
    expect((await create()).id).toBeGreaterThan(id);

    const { history } = (await send("get", `/appointments/${id}`)).body;
    expect(history[0]).toMatchObject({
      action: "RESCHEDULED",
      actor: "Dona Lia",
      byCustomer: false,
      from: { date: TOMORROW, time: "09:00", professional: "Ana" },
      to: { date: TOMORROW, time: "14:00", professional: "Beto" },
    });
  });

  it("pode andar 15 minutos por cima do próprio horário, mas não sobre o de outro", async () => {
    const { id } = await create();
    await create({ startsAt: at("10:30") });
    const move = (time: string) =>
      send("put", `/appointments/${id}/schedule`, { professionalId: anaId, startsAt: at(time) });
    expect((await move("09:15")).status).toBe(200);
    expect((await move("10:15")).status).toBe(409);
  });

  it("para o mesmo horário, avisa em vez de registrar uma mudança que não houve", async () => {
    const { id } = await create();
    const same = { professionalId: anaId, startsAt: at("09:00") };
    expect((await send("put", `/appointments/${id}/schedule`, same)).status).toBe(409);
    expect((await send("get", `/appointments/${id}`)).body.history).toHaveLength(1);
  });

  it("mantém a duração combinada mesmo se o serviço mudou", async () => {
    const { id } = await create();
    await prisma.service.update({ where: { id: serviceId }, data: { durationMinutes: 90 } });
    const { body } = await send("put", `/appointments/${id}/schedule`, {
      professionalId: anaId,
      startsAt: at("10:00"),
    });
    expect(body.endMinute - body.startMinute).toBe(40);
  });
});

describe("situação do agendamento", () => {
  const change = (id: number, status: string) =>
    send("put", `/appointments/${id}/status`, { status });

  it("só conclui ou marca falta depois do início, e permite corrigir", async () => {
    const { id } = await create();
    expect((await change(id, "DONE")).body.error.code).toBe("TOO_EARLY");
    clock = new Date(at("09:00"));
    expect((await change(id, "NO_SHOW")).status).toBe(200);
    expect((await change(id, "DONE")).status).toBe(200);
  });

  it("cancelado não volta, porque o horário pode ser de outra pessoa", async () => {
    const { id } = await create();
    expect((await change(id, "CANCELED")).status).toBe(200);
    expect((await change(id, "SCHEDULED")).status).toBe(409);
    const move = { professionalId: anaId, startsAt: at("10:00") };
    expect((await send("put", `/appointments/${id}/schedule`, move)).status).toBe(409);
  });

  it("o histórico guarda quem fez cada mudança, da mais nova para a mais antiga", async () => {
    const { id, code } = await create();
    await change(id, "CONFIRMED");
    await change(id, "CANCELED");
    const { items } = (await send("get", "/history")).body;
    expect(items.map(({ action }: { action: string }) => action)).toEqual([
      "CANCELED",
      "STATUS_CHANGED",
      "CREATED",
    ]);
    expect(items[1]).toMatchObject({ actor: "Dona Lia", from: "SCHEDULED", to: "CONFIRMED" });
    expect(items[1].appointment).toMatchObject({ code, professional: "Ana" });
  });
});

describe("agenda", () => {
  it("traz expediente, pausa, folga e agendamentos, e filtra", async () => {
    await create();
    const canceled = await create({ professionalId: betoId });
    await send("put", `/appointments/${canceled.id}/status`, { status: "CANCELED" });
    await send("post", `/professionals/${betoId}/time-off`, {
      kind: "BLOCK",
      date: TOMORROW,
      start: "15:00",
      end: "16:30",
      reason: "Curso",
    });

    const agenda = async (query: string) =>
      (await send("get", `/agenda?from=${TOMORROW}&${query}`)).body;
    const all = await agenda("days=1");
    expect(all).toMatchObject({ today: TODAY, nowMinute: 8 * 60 });
    expect(all.appointments).toHaveLength(1);
    expect(all.appointments[0]).toMatchObject({
      startMinute: 540,
      endMinute: 580,
      busyUntilMinute: 585,
    });
    expect(all.lanes[1]).toMatchObject({
      professionalId: betoId,
      shift: { startMinute: 540, breakStartMinute: 720 },
      blocks: [{ kind: "BLOCK", reason: "Curso", startMinute: 900, endMinute: 990 }],
    });

    expect((await agenda("status=CANCELED")).appointments).toHaveLength(1);
    expect((await agenda(`professionalId=${betoId}`)).appointments).toEqual([]);
    expect((await agenda("days=7")).days).toHaveLength(7);
  });
});

describe("serviços e profissionais", () => {
  it("serviço usado não é apagado, só desativado, e sai da página pública", async () => {
    await create();
    expect((await send("delete", `/services/${serviceId}`)).status).toBe(409);
    const data = {
      name: "Corte",
      durationMinutes: 40,
      cleanupMinutes: 5,
      priceCents: 5000,
      active: false,
    };
    expect((await send("put", `/services/${serviceId}`, data)).status).toBe(200);
    expect((await app.get("/api/public/services")).body).toEqual([]);

    const unused = await createService({ name: "Sem uso" });
    expect((await send("delete", `/services/${unused.id}`)).status).toBe(204);
  });

  it("mudar o preço não altera o que já foi combinado", async () => {
    const { id } = await create();
    const data = { name: "Corte", durationMinutes: 40, cleanupMinutes: 5, priceCents: 9900 };
    await send("put", `/services/${serviceId}`, data);
    expect((await send("get", `/appointments/${id}`)).body.priceCents).toBe(5000);
  });

  it("folga não passa por cima de quem já marcou", async () => {
    await create();
    const dayOff = { kind: "DAY_OFF", date: TOMORROW, endDate: TOMORROW };
    const refused = await send("post", `/professionals/${anaId}/time-off`, dayOff);
    expect(refused.status).toBe(409);
    expect(refused.body.error.message).toMatch(/Há 1 agendamento/);

    const accepted = await send("post", `/professionals/${betoId}/time-off`, dayOff);
    expect(accepted.status).toBe(201);
    const query = `serviceId=${serviceId}&professionalId=${betoId}&from=${TOMORROW}&days=1`;
    expect((await send("get", `/availability?${query}`)).body[0].slots).toEqual([]);

    const [block] = accepted.body.timeOff;
    await send("delete", `/professionals/${betoId}/time-off/${block.id}`);
    expect((await send("get", `/availability?${query}`)).body[0].slots.length).toBeGreaterThan(0);
  });

  it("profissional com horário em aberto não é desativado", async () => {
    await create();
    const data = { name: "Ana", active: false, serviceIds: [serviceId] };
    expect((await send("put", `/professionals/${anaId}`, data)).status).toBe(409);
    expect((await send("put", `/professionals/${betoId}`, { ...data, name: "Beto" })).status).toBe(
      200,
    );
  });

  it.each([
    [{ start: "18:00", end: "09:00", breakStart: null, breakEnd: null }],
    [{ start: "09:00", end: "18:00", breakStart: "12:00", breakEnd: null }],
    [{ start: "09:00", end: "18:00", breakStart: "08:00", breakEnd: "10:00" }],
  ])("recusa expediente que não fecha: %j", async (day) => {
    const response = await send("put", `/professionals/${anaId}/hours`, {
      days: [{ weekday: 1, ...day }],
    });
    expect(response.status).toBe(422);
  });

  it("novo expediente passa a valer na página pública", async () => {
    const days = [{ weekday: 3, start: "14:00", end: "15:00", breakStart: null, breakEnd: null }];
    await send("put", `/professionals/${anaId}/hours`, { days });
    const { body } = await app
      .get("/api/public/availability")
      .query({ serviceId, professionalId: anaId, from: TOMORROW, days: 2 });
    expect(
      body.map(({ slots }: { slots: { time: string }[] }) => slots.map((s) => s.time)),
    ).toEqual([["14:00", "14:15"], []]);
  });
});

describe("usuários", () => {
  const input = { name: "Novo", email: "novo@teste.example", password: "senha-de-teste-1" };

  it("funcionário precisa de um profissional, e cada profissional tem um usuário só", async () => {
    const employee = { ...input, role: "EMPLOYEE" };
    expect((await send("post", "/users", employee)).body.error.fields).toHaveProperty(
      "professionalId",
    );
    expect((await send("post", "/users", { ...employee, professionalId: anaId })).status).toBe(201);
    const second = { ...employee, email: "outro@teste.example", professionalId: anaId };
    expect((await send("post", "/users", second)).status).toBe(422);
  });

  it("acesso novo aponta de uma vez tudo o que falta", async () => {
    const { body } = await send("post", "/users", { role: "OWNER" });
    expect(Object.keys(body.error.fields)).toEqual(["name", "email", "password"]);
  });

  it("o dono não tira o próprio acesso, e e-mail não se repete", async () => {
    const [me] = (await send("get", "/users")).body;
    const data = { name: "Dona Lia", email: me.email, role: "OWNER", active: false };
    expect((await send("put", `/users/${me.id}`, data)).status).toBe(409);
    const repeated = await send("post", "/users", { ...input, email: me.email, role: "OWNER" });
    expect(repeated.body.error.fields).toHaveProperty("email");
  });
});

describe("configurações", () => {
  it("mudam o que a página pública aceita", async () => {
    const settings = { businessName: "Outra", whatsapp: "", cancelLimitHours: 0 };
    const change = (data: object) => send("put", "/settings", { ...settings, ...data });
    await change({ minNoticeMinutes: 24 * 60, maxDaysAhead: 2 });

    const book = (startsAt: string) =>
      app
        .post("/api/public/appointments")
        .send(booking({ serviceId, professionalId: anaId, startsAt }));
    expect((await book(at("14:00", TODAY))).status).toBe(422);
    expect((await book(at("09:00", "2026-03-13"))).status).toBe(422);
    expect((await book(at("09:00", "2026-03-12"))).status).toBe(201);
  });
});
