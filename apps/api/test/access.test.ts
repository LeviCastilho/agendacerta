import { beforeEach, describe, expect, it } from "vitest";
import {
  at,
  booking,
  cleanDatabase,
  createProfessional,
  createService,
  createTestApp,
  createUser,
  PASSWORD,
  prisma,
  signIn,
  TOMORROW,
} from "./helpers";

const app = createTestApp();
let owner: string;
let employee: string;
let serviceId: number;
let anaId: number;
let betoId: number;

beforeEach(async () => {
  await cleanDatabase();
  serviceId = (await createService()).id;
  anaId = (await createProfessional([serviceId])).id;
  betoId = (await createProfessional([serviceId], { name: "Beto" })).id;
  owner = await signIn(app, (await createUser("OWNER")).email);
  employee = await signIn(app, (await createUser("EMPLOYEE", { professionalId: anaId })).email);
});

const create = (cookie: string, data = {}) =>
  app
    .post("/api/appointments")
    .set("cookie", cookie)
    .send(booking({ serviceId, professionalId: anaId, ...data }));

describe("contas de demonstração na tela de login", () => {
  const offered = async () => (await app.get("/api/auth/demo-accounts").expect(200)).body;

  it("não oferece nada em uma instalação de verdade", async () => {
    // Nem com o e-mail igual ao da demonstração: a conta é de alguém.
    await createUser("OWNER", { email: "dono@demo.example" });
    expect(await offered()).toEqual([]);
  });

  it("oferece só as que existem, estão ativas e têm senha pública", async () => {
    await createUser("OWNER", { email: "dono@demo.example", isDemo: true });
    await createUser("EMPLOYEE", { email: "caio@demo.example", isDemo: true, active: false });
    expect(await offered()).toEqual([
      { role: "OWNER", email: "dono@demo.example", password: expect.stringMatching(/^demo-/) },
    ]);
  });
});

describe("entrar e sair", () => {
  it("cria cookie que o JavaScript da página não lê", async () => {
    const { email } = await createUser("OWNER");
    const response = await app.post("/api/auth/login").send({ email, password: PASSWORD });
    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty("passwordHash");
    expect(String(response.headers["set-cookie"])).toMatch(/HttpOnly; SameSite=Lax/);
  });

  it("não diz se o erro foi no e-mail ou na senha", async () => {
    const { email } = await createUser("OWNER");
    const wrongPassword = await app.post("/api/auth/login").send({ email, password: "errada" });
    const wrongEmail = await app
      .post("/api/auth/login")
      .send({ email: "ninguem@teste.example", password: PASSWORD });
    expect(wrongPassword.status).toBe(401);
    expect(wrongEmail.body).toEqual(wrongPassword.body);
  });

  it("depois de 10 senhas erradas, espera", async () => {
    const fresh = createTestApp();
    const attempt = () =>
      fresh.post("/api/auth/login").send({ email: "a@teste.example", password: "errada" });
    for (let count = 0; count < 10; count++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it("sem sessão, com token adulterado ou acesso desativado, o painel responde 401", async () => {
    expect((await app.get("/api/agenda").query({ from: TOMORROW })).status).toBe(401);
    const forged = `${owner.slice(0, -3)}abc`;
    expect((await app.get("/api/services").set("cookie", forged)).status).toBe(401);

    await prisma.user.updateMany({ where: { role: "EMPLOYEE" }, data: { active: false } });
    expect((await app.get("/api/auth/me").set("cookie", employee)).status).toBe(401);
  });
});

describe("o funcionário não acessa o que é só do dono", () => {
  it.each([
    ["get", "/api/services"],
    ["post", "/api/services"],
    ["put", "/api/services/1"],
    ["delete", "/api/services/1"],
    ["get", "/api/professionals"],
    ["post", "/api/professionals"],
    ["put", "/api/professionals/1/hours"],
    ["post", "/api/professionals/1/time-off"],
    ["get", "/api/users"],
    ["post", "/api/users"],
    ["put", "/api/users/1"],
    ["get", "/api/settings"],
    ["put", "/api/settings"],
  ] as const)("%s %s", async (method, path) => {
    const response = await app[method](path).set("cookie", employee).send({});
    expect(response.status).toBe(403);
    expect((await app[method](path)).status).toBe(401);
  });
});

describe("o funcionário só alcança a própria agenda", () => {
  it("na lista, no histórico e nas opções, mesmo pedindo a de outro", async () => {
    await create(owner, { professionalId: anaId });
    await create(owner, { professionalId: betoId });

    const get = (path: string, query = {}) => app.get(path).query(query).set("cookie", employee);
    const own = await get("/api/agenda", { from: TOMORROW });
    expect(own.body.appointments).toHaveLength(1);
    expect(own.body.professionals).toEqual([{ id: anaId, name: "Ana" }]);

    const other = await get("/api/agenda", { from: TOMORROW, professionalId: betoId });
    expect(other.body.appointments).toEqual([]);
    expect(other.body.professionals).toEqual([]);

    expect((await get("/api/history")).body.items).toHaveLength(1);
    expect((await get("/api/options")).body.professionals).toHaveLength(1);
    const query = { serviceId, professionalId: betoId, from: TOMORROW };
    expect((await get("/api/availability", query)).status).toBe(422);
  });

  it("agendamento de outro responde igual a um que não existe", async () => {
    const { body } = await create(owner, { professionalId: betoId });
    const send = (id: number) => [
      app.get(`/api/appointments/${id}`),
      app.put(`/api/appointments/${id}/status`).send({ status: "CONFIRMED" }),
      app
        .put(`/api/appointments/${id}/schedule`)
        .send({ professionalId: anaId, startsAt: at("10:00") }),
    ];
    const other = await Promise.all(
      send(body.id).map((request) => request.set("cookie", employee)),
    );
    const missing = await Promise.all(
      send(999_999).map((request) => request.set("cookie", employee)),
    );
    expect(other.map(({ status }) => status)).toEqual([404, 404, 404]);
    expect(other.map(({ body }) => body)).toEqual(missing.map(({ body }) => body));
  });

  it("marca e remarca só na própria agenda", async () => {
    expect((await create(employee, { professionalId: betoId })).status).toBe(422);
    const { status, body } = await create(employee);
    expect(status).toBe(201);
    const move = await app
      .put(`/api/appointments/${body.id}/schedule`)
      .set("cookie", employee)
      .send({ professionalId: betoId, startsAt: at("10:00") });
    expect(move.status).toBe(422);
  });
});

describe("contas públicas de demonstração", () => {
  let demo: string;
  let demoId: number;
  beforeEach(async () => {
    const user = await createUser("OWNER", { isDemo: true });
    demoId = user.id;
    demo = await signIn(app, user.email);
  });

  it("não trocam o próprio e-mail nem a senha", async () => {
    const response = await app.put("/api/account").set("cookie", demo).send({
      email: "novo@teste.example",
      currentPassword: PASSWORD,
      newPassword: "outra-senha-1",
    });
    expect(response.status).toBe(403);
  });

  it("nem por fora, pela tela de usuários", async () => {
    const data = {
      name: "X Y",
      email: "novo@teste.example",
      role: "OWNER",
      password: "outra-senha-1",
    };
    const response = await app.put(`/api/users/${demoId}`).set("cookie", owner).send(data);
    expect(response.status).toBe(403);
  });

  it("não trocam o WhatsApp do negócio, e quem elas criam também é de demonstração", async () => {
    const { body: settings } = await app.get("/api/settings").set("cookie", demo);
    const change = (data: object) =>
      app
        .put("/api/settings")
        .set("cookie", demo)
        .send({ ...settings, ...data });
    expect((await change({ whatsapp: "(11) 90000-0000" })).status).toBe(422);
    expect((await change({ maxDaysAhead: 15 })).status).toBe(200);

    const created = await app.post("/api/users").set("cookie", demo).send({
      name: "Nova",
      email: "nova@teste.example",
      role: "OWNER",
      password: "senha-de-teste-1",
    });
    expect(created.body.isDemo).toBe(true);
  });
});

describe("conta própria", () => {
  it("trocar a senha derruba as outras sessões e mantém a atual", async () => {
    const { email } = await createUser("OWNER");
    const [here, elsewhere] = [await signIn(app, email), await signIn(app, email)];
    const send = (currentPassword: string) =>
      app
        .put("/api/account")
        .set("cookie", here)
        .send({ email, currentPassword, newPassword: "senha-nova-123" });
    expect((await send("errada")).body.error.fields).toHaveProperty("currentPassword");

    const response = await send(PASSWORD);
    expect(response.status).toBe(200);
    const [renewed] = response.headers["set-cookie"] as unknown as string[];
    expect((await app.get("/api/auth/me").set("cookie", renewed!)).status).toBe(200);
    expect((await app.get("/api/auth/me").set("cookie", elsewhere)).status).toBe(401);
  });
});
