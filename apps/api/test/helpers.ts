import supertest from "supertest";
import { inject } from "vitest";
import { createApp, type AppOptions } from "../src/app";
import type { Role } from "../src/contracts";
import { createPrisma } from "../src/db";
import { hashPassword } from "../src/password";
import { minuteOf } from "../src/time";

export const prisma = createPrisma(inject("databaseUrl"));

/** Terça-feira, 10 de março de 2026, 8h em São Paulo. */
export const NOW = new Date("2026-03-10T11:00:00Z");
export const TODAY = "2026-03-10";
export const TOMORROW = "2026-03-11";

/** Instante de um horário de São Paulo (UTC-3 o ano todo). */
export const at = (time: string, date = TOMORROW) =>
  new Date(`${date}T${time}:00-03:00`).toISOString();

export function createTestApp(options: Partial<AppOptions> = {}) {
  return supertest(
    createApp({
      prisma,
      jwtSecret: "segredo-usado-so-nos-testes-automaticos",
      webOrigin: "http://localhost:5176",
      secureCookie: false,
      trustProxy: 0,
      now: () => NOW,
      limits: { requests: 1000, bookings: 1000 },
      ...options,
    }),
  );
}

export async function cleanDatabase(settings = {}) {
  await prisma.auditLog.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.user.deleteMany();
  await prisma.professional.deleteMany();
  await prisma.service.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.settings.create({
    data: {
      businessName: "Barbearia de teste",
      minNoticeMinutes: 60,
      maxDaysAhead: 30,
      cancelLimitHours: 3,
      ...settings,
    },
  });
}

export const createService = (data = {}) =>
  prisma.service.create({
    data: {
      name: "Corte",
      durationMinutes: 40,
      cleanupMinutes: 5,
      priceCents: 50_00,
      ...data,
    },
  });

/** Trabalha todos os dias, das 9h às 18h com pausa das 12h às 13h, salvo se o teste mudar. */
export const createProfessional = (
  serviceIds: number[],
  {
    name = "Ana",
    start = "09:00",
    end = "18:00",
    pause = ["12:00", "13:00"] as string[] | null,
  } = {},
) =>
  prisma.professional.create({
    data: {
      name,
      services: { create: serviceIds.map((serviceId) => ({ serviceId })) },
      workingHours: {
        create: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
          weekday,
          startMinute: minuteOf(start),
          endMinute: minuteOf(end),
          breakStartMinute: pause && minuteOf(pause[0]!),
          breakEndMinute: pause && minuteOf(pause[1]!),
        })),
      },
    },
  });

export const PASSWORD = "senha-so-de-teste";
const passwordHash = hashPassword(PASSWORD);

export async function createUser(role: Role, data = {}) {
  const email = `${role.toLowerCase()}-${crypto.randomUUID()}@teste.example`;
  return prisma.user.create({
    data: { name: "Pessoa de teste", email, role, passwordHash: await passwordHash, ...data },
  });
}

/** Entra de verdade e devolve o cookie da sessão. */
export async function signIn(app: ReturnType<typeof createTestApp>, email: string) {
  const response = await app.post("/api/auth/login").send({ email, password: PASSWORD });
  const [cookie] = response.headers["set-cookie"] as unknown as string[];
  return cookie!.split(";")[0]!;
}

export const booking = (data: object) => ({
  professionalId: null,
  startsAt: at("09:00"),
  customerName: "Cliente de teste",
  customerPhone: "(11) 90000-0000",
  ...data,
});
