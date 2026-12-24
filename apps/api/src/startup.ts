import { execFile } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { resetDemo, seedDemo } from "../prisma/demo";
import { createPrisma, type PrismaClient } from "./db";
import { logger } from "./logger";
import { localDate } from "./time";

/** Pasta apps/api. Vale tanto para src/ quanto para dist/, que ficam no mesmo nível. */
const apiDir = fileURLToPath(new URL("..", import.meta.url));

/** Site já gerado, ou undefined se o build ainda não rodou. */
export function builtWebDir(): string | undefined {
  const dir = path.resolve(apiDir, "../web/dist");
  return existsSync(path.join(dir, "index.html")) ? dir : undefined;
}

/**
 * Cria as tabelas que faltam. Existe para hospedagens sem terminal, onde não dá
 * para rodar `npm run db:migrate` à mão.
 */
export async function applyMigrations(prisma: PrismaClient, databaseUrl: string): Promise<void> {
  // A hospedagem religa a aplicação várias vezes por dia: só chama o Prisma se faltar algo.
  if ((await pendingMigrations(prisma)).length === 0) return;

  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  await promisify(execFile)(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: apiDir,
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  logger.info("Tabelas do banco atualizadas");
}

export async function pendingMigrations(prisma: PrismaClient): Promise<string[]> {
  const all = readdirSync(path.join(apiDir, "prisma/migrations"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name);
  const [table] = await prisma.$queryRaw<unknown[]>`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = '_prisma_migrations'`;
  if (!table) return all;

  const rows = await prisma.$queryRaw<{ name: string }[]>`
    SELECT migration_name AS name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const applied = new Set(rows.map(({ name }) => name));
  return all.filter((name) => !applied.has(name));
}

export type DemoRefresh = "reset" | "filled" | "skipped";

/**
 * Mantém a demonstração publicada em dia. Na primeira vez de cada dia, apaga o
 * que os visitantes deixaram e recria tudo. Nas outras, só completa o que falta.
 */
export async function refreshDemo(databaseUrl: string, now = new Date()): Promise<DemoRefresh> {
  // Uma conexão só: a trava do MySQL pertence à conexão que a pediu.
  const prisma = createPrisma(databaseUrl, 1);
  try {
    // Dois processos podem ligar juntos durante uma publicação. O segundo desiste.
    const [lock] = await prisma.$queryRaw<{ ok: bigint | number | null }[]>`
      SELECT GET_LOCK(CONCAT(DATABASE(), '.demo'), 0) AS ok`;
    if (Number(lock?.ok) !== 1) return "skipped";

    // Conta criada por visitante também é de demonstração. Uma que não seja indica um
    // negócio real: nada pode ser apagado, nem receber contas de senha pública.
    if ((await prisma.user.count({ where: { isDemo: false } })) > 0) {
      logger.error("DEMO está ligado, mas este banco tem usuários reais. Nada foi alterado.");
      return "skipped";
    }

    // As contas de demonstração nascem junto com o resto, então a data delas é a da última limpeza.
    const oldest = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });
    if (oldest && localDate(oldest.createdAt) < localDate(now)) {
      await resetDemo(prisma, now);
      logger.info("Demonstração apagada e recriada");
      return "reset";
    }
    await seedDemo(prisma, now);
    return "filled";
  } finally {
    await prisma.$disconnect();
  }
}
