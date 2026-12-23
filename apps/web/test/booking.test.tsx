import type { BusinessInfo, Receipt } from "@agendacerta/api/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import BookingPage from "../src/pages/BookingPage";
import ReceiptPage from "../src/pages/ReceiptPage";
import { failure, mockApi, open } from "./helpers";

const info: BusinessInfo = {
  name: "Barbearia de teste",
  whatsapp: "5511900000000",
  today: "2026-12-23",
  maxDaysAhead: 30,
  cancelLimitHours: 3,
  isDemo: false,
};
const receipt: Receipt = {
  code: "ABC234",
  status: "SCHEDULED",
  customerName: "Cliente",
  service: "Corte",
  professional: "Ana",
  date: "2026-12-24",
  time: "09:15",
  durationMinutes: 40,
  priceCents: 5000,
  cancelUntil: "2026-12-24T09:15:00.000Z",
  canCancel: true,
};
const startsAt = "2026-12-24T12:15:00.000Z";
const answers = {
  "GET /public/info": info,
  "GET /public/services": [
    { id: 7, name: "Corte", description: "", durationMinutes: 40, priceCents: 5000 },
  ],
  "GET /public/professionals": [{ id: 3, name: "Ana", specialty: "Tesoura" }],
  "GET /public/availability": [
    { date: "2026-12-23", slots: [] },
    { date: "2026-12-24", slots: [{ startsAt, time: "09:15" }] },
  ],
  "GET /public/appointments/token-do-teste": receipt,
};
const routes = [
  { path: "/", element: <BookingPage /> },
  { path: "/agendamento/:token", element: <ReceiptPage /> },
];

async function chooseSlot() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: /Corte/ }));
  await user.click(await screen.findByRole("button", { name: /Sem preferência/ }));
  await user.click(await screen.findByRole("button", { name: "09:15" }));
  return user;
}

async function fillAndSend() {
  const user = await chooseSlot();
  await user.type(screen.getByLabelText("Nome"), "Cliente");
  await user.type(screen.getByLabelText("WhatsApp com DDD"), "11912345678");
  await user.click(screen.getByRole("button", { name: "Confirmar horário" }));
  return user;
}

describe("marcar horário", () => {
  it("vai da escolha ao comprovante e manda para a API o que foi escolhido", async () => {
    const calls = mockApi({
      ...answers,
      "POST /public/appointments": { token: "token-do-teste", receipt },
    });
    const router = open(routes, "/");
    await fillAndSend();

    expect(await screen.findByRole("heading", { name: "Horário marcado" })).toBeTruthy();
    expect(router.state.location.pathname).toBe("/agendamento/token-do-teste");
    expect(calls.find(({ method }) => method === "POST")!.body).toEqual({
      serviceId: 7,
      professionalId: null,
      startsAt,
      customerName: "Cliente",
      customerPhone: "(11) 91234-5678",
      note: "",
    });

    const link = screen.getByRole<HTMLAnchorElement>("link", { name: /WhatsApp/ });
    expect(link.href).toContain("https://wa.me/5511900000000?text=");
    const message = new URL(link.href).searchParams.get("text");
    expect(message).toContain("Código: ABC234");
    expect(message).toContain("Quando: quinta, 24 de dezembro, às\u00a09h15");
  });

  it("quem perde a corrida volta para os horários com o motivo e sem redigitar nada", async () => {
    const message = "Esse horário acabou de ficar indisponível. Escolha outro.";
    mockApi({
      ...answers,
      "POST /public/appointments": failure(409, { code: "SLOT_TAKEN", message }),
    });
    open(routes, "/");
    const user = await fillAndSend();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.getByRole("heading", { name: "Quando?" })).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: "09:15" }));
    expect(screen.getByLabelText<HTMLInputElement>("Nome").value).toBe("Cliente");
  });

  it("campo errado recebe a mensagem e o foco", async () => {
    const fields = { customerPhone: "Informe DDD e número, como (11) 91234-5678." };
    mockApi({
      ...answers,
      "POST /public/appointments": failure(422, { code: "INVALID_DATA", message: "x", fields }),
    });
    open(routes, "/");
    await fillAndSend();

    const phone = screen.getByLabelText("WhatsApp com DDD");
    await waitFor(() => expect(document.activeElement).toBe(phone));
    expect(phone.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(fields.customerPhone)).toBeTruthy();
  });

  it("dia sem vaga não pode ser escolhido", async () => {
    mockApi(answers);
    open(routes, "/?servico=7&profissional=3");
    const today = await screen.findByRole<HTMLButtonElement>("button", { name: /^hoje/ });
    expect(today.disabled).toBe(true);
    expect(today.textContent).toContain("0 horários livres");
  });

  it("voltar no navegador volta uma etapa", async () => {
    mockApi(answers);
    const router = open(routes, "/");
    await chooseSlot();
    expect(screen.getByRole("heading", { name: "Para quem é o horário?" })).toBeTruthy();
    await router.navigate(-1);
    expect(await screen.findByRole("heading", { name: "Quando?" })).toBeTruthy();
  });

  it("só a demonstração pede dados inventados", async () => {
    mockApi({ ...answers, "GET /public/info": { ...info, isDemo: true } });
    open(routes, `/?servico=7&profissional=3&horario=${startsAt}`);
    expect(await screen.findByText(/Use nome e telefone inventados/)).toBeTruthy();
  });
});

describe("comprovante", () => {
  const page = "/agendamento/token-do-teste";

  it("só cancela depois da confirmação", async () => {
    const calls = mockApi({
      ...answers,
      "POST /public/appointments/token-do-teste/cancel": {
        ...receipt,
        status: "CANCELED",
        canCancel: false,
      },
    });
    open(routes, page);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Cancelar horário" }));
    expect(calls.some(({ method }) => method === "POST")).toBe(false);

    const dialog = await screen.findByRole("dialog", { name: "Cancelar este horário?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancelar horário" }));
    expect(await screen.findByRole("heading", { name: "Horário cancelado" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /WhatsApp/ })).toBeNull();
  });

  it("depois do prazo, não oferece o botão", async () => {
    mockApi({
      ...answers,
      "GET /public/appointments/token-do-teste": { ...receipt, canCancel: false },
    });
    open(routes, page);
    expect(await screen.findByText(/prazo para cancelar pelo link terminou/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar horário" })).toBeNull();
  });

  it("link errado explica e oferece marcar de novo", async () => {
    mockApi({
      ...answers,
      "GET /public/appointments/errado": failure(404, { code: "NOT_FOUND", message: "x" }),
    });
    open(routes, "/agendamento/errado");
    expect(await screen.findByText("Não achamos esse agendamento")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Marcar horário" })).toBeTruthy();
  });
});
