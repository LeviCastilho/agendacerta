import type { Agenda, Appointment, AppointmentDetail } from "@agendacerta/api/contracts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Protected } from "../src/components/Guards";
import AgendaPage from "../src/pages/AgendaPage";
import LoginPage from "../src/pages/LoginPage";
import { failure, mockApi, open, owner } from "./helpers";

const appointment: Appointment = {
  id: 9,
  code: "XYZ789",
  status: "SCHEDULED",
  date: "2099-01-05",
  startMinute: 540,
  endMinute: 580,
  busyUntilMinute: 585,
  customerName: "Cliente",
  customerPhone: "5511912345678",
  note: "",
  priceCents: 5000,
  service: { id: 7, name: "Corte" },
  professional: { id: 3, name: "Ana" },
};
const agenda: Agenda = {
  today: "2099-01-05",
  nowMinute: 480,
  days: ["2099-01-05"],
  professionals: [{ id: 3, name: "Ana" }],
  lanes: [
    {
      date: "2099-01-05",
      professionalId: 3,
      shift: { startMinute: 540, endMinute: 1080, breakStartMinute: null, breakEndMinute: null },
      blocks: [],
    },
  ],
  appointments: [appointment],
};
const detail: AppointmentDetail = { ...appointment, history: [] };
const answers = {
  "GET /agenda": agenda,
  "GET /options": { services: [], professionals: [{ id: 3, name: "Ana", serviceIds: [7] }] },
  "GET /appointments/9": detail,
};
const routes = [{ path: "/painel", element: <AgendaPage /> }];
const page = "/painel?dia=2099-01-05";

describe("agenda", () => {
  it("status aparece em palavras, não só em cor", async () => {
    mockApi(answers);
    open(routes, page, owner);
    const block = await screen.findByRole("button", { name: /09:00 Cliente/ });
    expect(block.textContent).toContain("Agendado");
  });

  it("os filtros vão para a consulta e ficam no endereço", async () => {
    const calls = mockApi(answers);
    const router = open(routes, page, owner);
    const user = userEvent.setup();
    await screen.findByRole("option", { name: "Ana" });
    await user.selectOptions(screen.getByLabelText("Profissional"), "3");
    await user.selectOptions(screen.getByLabelText("Status"), "CONFIRMED");
    expect(router.state.location.search).toContain("profissional=3&status=CONFIRMED");
    expect(calls.at(-1)!.path).toContain("professionalId=3&status=CONFIRMED");
  });

  it("funcionário não vê o filtro de profissional", async () => {
    mockApi(answers);
    open(routes, page, { ...owner, role: "EMPLOYEE", professionalId: 3 });
    await screen.findByRole("button", { name: /09:00 Cliente/ });
    expect(screen.queryByLabelText("Profissional")).toBeNull();
  });

  it("antes da hora, oferece confirmar e não concluir", async () => {
    const calls = mockApi({
      ...answers,
      "PUT /appointments/9/status": { ...appointment, status: "CONFIRMED" },
    });
    open(routes, `${page}&agendamento=9`, owner);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Confirmar" }));
    expect(screen.queryByRole("button", { name: "Concluir" })).toBeNull();
    expect(calls.find(({ method }) => method === "PUT")!.body).toEqual({ status: "CONFIRMED" });
  });

  it("cancelar pede confirmação", async () => {
    const calls = mockApi({
      ...answers,
      "PUT /appointments/9/status": { ...appointment, status: "CANCELED" },
    });
    open(routes, `${page}&agendamento=9`, owner);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(calls.some(({ method }) => method === "PUT")).toBe(false);

    const dialog = await screen.findByRole("dialog", { name: "Cancelar este agendamento?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancelar agendamento" }));
    expect(calls.find(({ method }) => method === "PUT")!.body).toEqual({ status: "CANCELED" });
  });

  it("falha mostra o motivo e permite tentar de novo", async () => {
    let attempts = 0;
    mockApi({
      ...answers,
      "GET /agenda": () =>
        attempts++ === 0
          ? failure(500, { code: "INTERNAL", message: "Algo falhou aqui." })
          : agenda,
    });
    open(routes, page, owner);
    expect((await screen.findByRole("alert")).textContent).toContain("Algo falhou aqui.");
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("button", { name: /09:00 Cliente/ })).toBeTruthy();
  });
});

describe("sessão", () => {
  it("uma conferência que falha não derruba a tela em uso", async () => {
    const calls = mockApi({
      ...answers,
      "PUT /appointments/9/status": { ...appointment, status: "CONFIRMED" },
      "GET /auth/me": () => failure(500, { code: "INTERNAL", message: "Algo falhou aqui." }),
    });
    const children = [{ index: true, element: <AgendaPage /> }];
    open([{ path: "/painel", element: <Protected />, children }], `${page}&agendamento=9`, owner);
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await screen.findByText("Agendamento atualizado");
    expect(calls.some(({ path }) => path === "/auth/me")).toBe(true);
    expect(screen.queryByText("Algo falhou aqui.")).toBeNull();
    expect(screen.getByRole("button", { name: /09:00 Cliente/ })).toBeTruthy();
  });
});

describe("entrar", () => {
  it("senha errada não apaga o e-mail digitado", async () => {
    const message = "E-mail ou senha incorretos.";
    mockApi({
      "GET /auth/demo-accounts": [],
      "POST /auth/login": failure(401, { code: "INVALID_CREDENTIALS", message }),
    });
    open([{ path: "/entrar", element: <LoginPage /> }], "/entrar");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("E-mail"), "lia@teste.example");
    await user.type(screen.getByLabelText("Senha"), "errada");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("E-mail").value).toBe("lia@teste.example");
    // Sem contas de demonstração no banco, nada na tela fala em demonstração.
    expect(screen.queryByText(/demonstração/i)).toBeNull();
  });

  it("na demonstração, um clique entra na conta do perfil escolhido", async () => {
    const account = { role: "EMPLOYEE", email: "caio@demo.example", password: "publica" };
    const calls = mockApi({
      "GET /auth/demo-accounts": [
        { ...account, role: "OWNER", email: "dono@demo.example" },
        account,
      ],
      "POST /auth/login": { ...owner, role: "EMPLOYEE", isDemo: true },
    });
    const children = [{ path: "/painel", element: <p>Dentro do painel</p> }];
    open([{ path: "/entrar", element: <LoginPage /> }, ...children], "/entrar");
    await screen.findByRole("button", { name: /^Entrar como dono/ });
    await userEvent.click(screen.getByRole("button", { name: /^Entrar como funcionário/ }));
    await screen.findByText("Dentro do painel");
    expect(calls.find(({ method }) => method === "POST")?.body).toEqual({
      email: account.email,
      password: account.password,
    });
  });
});
