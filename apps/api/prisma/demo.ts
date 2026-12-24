import { setImmediate as nextTurn } from "node:timers/promises";
import { hashToken, newCode, newToken } from "../src/codes";
import type { AppointmentStatus } from "../src/contracts";
import type { Prisma, PrismaClient } from "../src/db";
import { moment } from "../src/history";
import { hashPassword } from "../src/password";
import { freeStartsOf, loadAgenda, type LoadedAgenda } from "../src/schedule";
import { addDays, addMinutes, instantAt, localDate } from "../src/time";
import * as demo from "./demo-data";

const DAYS_BEFORE = 90;
const DAYS_AFTER = 21;
/** Uma barbearia cheia grava milhares de linhas, e o MySQL limita os valores por comando. */
const BATCH = 1_000;

/**
 * Monta a barbearia de demonstração em volta da data atual.
 *
 * Pode rodar quantas vezes quiser: só cria o que falta e nunca apaga nem muda o
 * que alguém cadastrou. Rodar de novo outro dia completa a agenda dos dias novos.
 */
export async function seedDemo(prisma: PrismaClient, now = new Date()): Promise<void> {
  await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: demo.business });
  await createCatalog(prisma, now);
  await createAccounts(prisma, now);
  await finishPastAppointments(prisma, now);
  await fillAgenda(prisma, now);
}

async function createCatalog(prisma: PrismaClient, now: Date) {
  if ((await prisma.service.count()) + (await prisma.professional.count()) > 0) return;

  const ids = new Map<demo.ServiceKey, number>();
  for (const { key, ...data } of demo.services) {
    ids.set(key, (await prisma.service.create({ data })).id);
  }
  for (const { name, specialty, services, hours } of demo.professionals) {
    await prisma.professional.create({
      data: {
        name,
        specialty,
        services: { create: services.map((key) => ({ serviceId: ids.get(key)! })) },
        workingHours: {
          create: hours.map(({ weekday, start, end, pause }) => ({
            weekday,
            startMinute: start,
            endMinute: end,
            breakStartMinute: pause ? pause[0] * 60 : null,
            breakEndMinute: pause ? pause[1] * 60 : null,
          })),
        },
      },
    });
  }
  await createTimeOff(prisma, now);
}

/** Os feriados, uma folga e um bloqueio, para a agenda mostrar os três casos. */
async function createTimeOff(prisma: PrismaClient, now: Date) {
  const today = localDate(now);
  const team = await prisma.professional.findMany({ orderBy: { id: "asc" } });
  const [first, second] = team;
  const closed = Array.from({ length: DAYS_BEFORE + DAYS_AFTER + 1 }, (_, index) =>
    addDays(today, index - DAYS_BEFORE),
  ).filter((date) => demo.holidays.includes(date.slice(5)));
  await prisma.timeOff.createMany({
    data: [
      ...closed.flatMap((date) =>
        team.map(({ id }) => ({
          professionalId: id,
          kind: "DAY_OFF" as const,
          reason: "Feriado",
          startsAt: instantAt(date, 0),
          endsAt: instantAt(addDays(date, 1), 0),
        })),
      ),
      {
        professionalId: second!.id,
        kind: "DAY_OFF",
        reason: "Folga",
        startsAt: instantAt(addDays(today, 6), 0),
        endsAt: instantAt(addDays(today, 7), 0),
      },
      {
        professionalId: first!.id,
        kind: "BLOCK",
        reason: "Manutenção da cadeira",
        startsAt: instantAt(addDays(today, 1), 16 * 60),
        endsAt: instantAt(addDays(today, 1), 17 * 60),
      },
    ],
  });
}

async function createAccounts(prisma: PrismaClient, now: Date) {
  for (const { name, email, password, role, professional } of demo.accounts) {
    if (await prisma.user.findUnique({ where: { email } })) continue;
    const linked = professional
      ? await prisma.professional.findFirst({ where: { name: professional, user: null } })
      : null;
    if (role === "EMPLOYEE" && !linked) continue;
    await prisma.user.create({
      data: {
        name,
        email,
        role,
        professionalId: linked?.id,
        isDemo: true,
        createdAt: now,
        passwordHash: await hashPassword(password),
      },
    });
  }
}

/** Agendamento de demonstração que ficou para trás em aberto vira "concluído". */
async function finishPastAppointments(prisma: PrismaClient, now: Date) {
  const past = await prisma.appointment.findMany({
    where: {
      customerPhone: { startsWith: demo.DEMO_PHONE_PREFIX },
      status: { in: ["SCHEDULED", "CONFIRMED"] },
      endsAt: { lt: now },
    },
    include: { professional: { select: { name: true } } },
  });
  for (const { id, status, endsAt, professional } of past) {
    await prisma.appointment.update({
      where: { id },
      data: {
        status: "DONE",
        auditLogs: {
          create: {
            action: "STATUS_CHANGED",
            actorName: professional.name,
            actorId: await actorId(prisma, professional.name),
            details: { from: status, to: "DONE" },
            createdAt: endsAt,
          },
        },
      },
    });
  }
}

async function actorId(prisma: PrismaClient, name: string): Promise<number> {
  const user =
    (await prisma.user.findFirst({ where: { name } })) ??
    (await prisma.user.findFirstOrThrow({ where: { role: "OWNER" }, orderBy: { id: "asc" } }));
  return user.id;
}

type Draft = Prisma.AppointmentCreateManyInput & { logs: Prisma.AuditLogCreateManyInput[] };

/** Preenche os dias sem nenhum agendamento, usando a mesma conta de horário livre do sistema. */
async function fillAgenda(prisma: PrismaClient, now: Date) {
  const first = addDays(localDate(now), -DAYS_BEFORE);
  const total = DAYS_BEFORE + DAYS_AFTER + 1;
  const professionals = await prisma.professional.findMany({
    where: { active: true },
    include: { services: { include: { service: true } }, user: true },
    orderBy: { id: "asc" },
  });
  const owner = await prisma.user.findFirstOrThrow({
    where: { role: "OWNER" },
    orderBy: { id: "asc" },
  });
  const agenda = await loadAgenda(prisma, {
    professionalIds: professionals.map(({ id }) => id),
    from: first,
    days: total,
  });

  // Inclui os cancelados, que a conta de horário livre ignora: o dia deles já foi montado.
  const existing = await prisma.appointment.findMany({
    where: { startsAt: { gte: instantAt(first, 0) } },
    select: { professionalId: true, startsAt: true },
  });
  const filled = new Set(existing.map((row) => `${localDate(row.startsAt)}/${row.professionalId}`));

  const drafts: Draft[] = [];
  for (let index = 0; index < total; index++) {
    // São segundos de conta. Na demonstração publicada, o site responde entre um dia e outro.
    await nextTurn();
    const date = addDays(first, index);
    // Uma fila só para a barbearia: ninguém corta o cabelo duas vezes no mesmo dia.
    const adults = queue(demo.customers, date, 45);
    const parents = queue(demo.parents, date, 6);
    for (const professional of professionals) {
      if (filled.has(`${date}/${professional.id}`)) continue;
      const actor = professional.user ?? owner;
      const nextCustomer = (service: string) => (service === CHILD_CUT ? parents() : adults());
      drafts.push(...draftDay(agenda, professional, actor, date, now, nextCustomer));
    }
  }

  for (const batch of batches(drafts)) {
    await prisma.appointment.createMany({ data: batch.map(({ logs: _logs, ...data }) => data) });
  }
  const saved = await prisma.appointment.findMany({
    where: { code: { in: drafts.map(({ code }) => code) } },
    select: { id: true, code: true },
  });
  const idByCode = new Map(saved.map(({ id, code }) => [code, id]));
  const logs = drafts
    .flatMap(({ code, logs }) =>
      logs.map((log) => ({ ...log, appointmentId: idByCode.get(code)! })),
    )
    // O histórico é lido por id, então precisa entrar em ordem de data.
    .sort((a, b) => +(a.createdAt as Date) - +(b.createdAt as Date));
  for (const data of batches(logs)) await prisma.auditLog.createMany({ data });
}

function batches<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, index) =>
    rows.slice(index * BATCH, (index + 1) * BATCH),
  );
}

/** Chance de um horário ficar vago: começo de semana é fraco, e o futuro ainda vai encher. */
function idleChance(date: string, now: Date): number {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const quiet = [0.1, 0.35, 0.35, 0.25, 0.15, 0.05, 0.05][weekday]!;
  const daysAhead = (Date.parse(date) - Date.parse(localDate(now))) / 86_400_000;
  return Math.min(0.85, quiet + Math.max(0, daysAhead) * 0.05);
}

type SeedProfessional = Prisma.ProfessionalGetPayload<{
  include: { services: { include: { service: true } } };
}>;

function draftDay(
  agenda: LoadedAgenda,
  professional: SeedProfessional,
  actor: { id: number; name: string },
  date: string,
  now: Date,
  nextCustomer: (service: string) => string,
): Draft[] {
  const dayStart = instantAt(date, 0);

  // Sorteio repetível: o mesmo dia e o mesmo profissional dão sempre a mesma agenda.
  const random = randomFrom(`${date}/${professional.id}`);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const window = { earliest: dayStart, lastDate: date };
  const idle = idleChance(date, now);

  const drafts: Draft[] = [];
  let from = dayStart;
  while (true) {
    const { service } = pick(professional.services);
    const startsAt = freeStartsOf(agenda, professional.id, date, service, window).find(
      (start) => start >= from,
    );
    if (!startsAt) return drafts;
    if (random() < idle) {
      from = addMinutes(startsAt, 30);
      continue;
    }

    const endsAt = addMinutes(startsAt, service.durationMinutes);
    const busyUntil = addMinutes(endsAt, service.cleanupMinutes);
    const status = pickStatus(startsAt, endsAt, now, random());
    const customerName = nextCustomer(service.name);
    const createdAt = new Date(
      Math.min(+now - 60_000 * (5 + random() * 4_300), +startsAt - 3_600_000 * (4 + random() * 90)),
    );
    const byStaff = random() < 0.25;

    drafts.push({
      code: uniqueCode(),
      cancelTokenHash: hashToken(newToken()),
      professionalId: professional.id,
      serviceId: service.id,
      customerName,
      customerPhone: demo.demoPhone(customerName),
      note: pick(demo.notes),
      startsAt,
      endsAt,
      busyUntil,
      priceCents: service.priceCents,
      status,
      createdAt,
      logs: draftLogs({
        status,
        createdAt,
        startsAt,
        endsAt,
        now,
        professional: professional.name,
        creator: byStaff ? actor : { id: null, name: customerName },
        actor,
      }),
    });
    // Alguns intervalos vazios, para a página pública ter horário para oferecer.
    from = addMinutes(busyUntil, pick([0, 0, 15, 30, 45, 90]));
  }
}

function pickStatus(startsAt: Date, endsAt: Date, now: Date, dice: number): AppointmentStatus {
  if (dice < 0.06) return "CANCELED";
  if (endsAt <= now) return dice < 0.13 ? "NO_SHOW" : "DONE";
  if (startsAt <= now) return "CONFIRMED";
  return dice < 0.55 ? "CONFIRMED" : "SCHEDULED";
}

type LogInput = {
  status: AppointmentStatus;
  createdAt: Date;
  startsAt: Date;
  endsAt: Date;
  now: Date;
  professional: string;
  creator: { id: number | null; name: string };
  actor: { id: number; name: string };
};

/** Histórico coerente com a situação: criado, confirmado e concluído, nessa ordem. */
function draftLogs(input: LogInput): Prisma.AuditLogCreateManyInput[] {
  const { status, createdAt, startsAt, endsAt, now, creator, actor } = input;
  const by = (who: LogInput["creator"]) => ({ actorId: who.id, actorName: who.name });
  const base = { appointmentId: 0 };
  // Nada no histórico pode ter acontecido depois de agora.
  const middle = new Date((+createdAt + Math.min(+startsAt, +now)) / 2);

  const logs: Prisma.AuditLogCreateManyInput[] = [
    {
      ...base,
      ...by(creator),
      action: "CREATED",
      details: { to: moment(startsAt, input.professional) },
      createdAt,
    },
  ];
  if (status === "SCHEDULED") return logs;
  if (status === "CANCELED") {
    const details = { from: "SCHEDULED", to: "CANCELED" };
    return [...logs, { ...base, ...by(creator), action: "CANCELED", details, createdAt: middle }];
  }

  logs.push({
    ...base,
    ...by(actor),
    action: "STATUS_CHANGED",
    details: { from: "SCHEDULED", to: "CONFIRMED" },
    createdAt: middle,
  });
  if (status !== "CONFIRMED") {
    const details = { from: "CONFIRMED", to: status };
    logs.push({ ...base, ...by(actor), action: "STATUS_CHANGED", details, createdAt: endsAt });
  }
  return logs;
}

const CHILD_CUT = demo.services.find(({ key }) => key === "infantil")!.name;

const usedCodes = new Set<string>();
/** Com milhares de códigos no mesmo lote, uma repetição deixa de ser improvável. */
function uniqueCode(): string {
  const code = newCode();
  if (usedCodes.has(code)) return uniqueCode();
  usedCodes.add(code);
  return code;
}

/**
 * A fila anda `perDay` nomes por dia, sempre na mesma ordem. Assim cada cliente
 * volta depois de algumas semanas, e não no dia seguinte.
 */
function queue(names: readonly string[], date: string, perDay: number): () => string {
  const random = randomFrom("fila");
  const order = names
    .map((name) => ({ name, position: random() }))
    .sort((a, b) => a.position - b.position);
  let next = (Date.parse(date) / 86_400_000) * perDay;
  return () => order[next++ % order.length]!.name;
}

/** Gerador pseudoaleatório pequeno (mulberry32), com semente em texto. */
function randomFrom(seed: string): () => number {
  let state = [...seed].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 7);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Motivo para recusar o reset, ou null se ele pode rodar. */
export function resetRefusal(nodeEnv: string | undefined, databaseUrl: string): string | null {
  if (nodeEnv === "production") return "O reset apaga tudo e não roda em produção.";
  const { hostname } = new URL(databaseUrl);
  // Segunda trava: NODE_ENV é fácil de esquecer ao rodar um comando à mão.
  if (!["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    return `O reset só roda em banco local, e este está em ${hostname}.`;
  }
  return null;
}

export async function resetDemo(prisma: PrismaClient, now = new Date()): Promise<void> {
  // Ordem dos vínculos: quem aponta para outra tabela sai primeiro.
  // Em uma transação: se cair no meio, nada foi apagado e a próxima tentativa recomeça.
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.appointment.deleteMany(),
    prisma.user.deleteMany(),
    prisma.professional.deleteMany(),
    prisma.service.deleteMany(),
    prisma.settings.deleteMany(),
  ]);
  await seedDemo(prisma, now);
}
