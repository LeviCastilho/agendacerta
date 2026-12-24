import { createApp } from "./app";
import { createPrisma } from "./db";
import { readEnv } from "./env";
import { logger } from "./logger";
import { applyMigrations, builtWebDir, refreshDemo } from "./startup";

const HOUR = 3_600_000;

// Sem await fora de função: o servidor da Hostinger carrega este arquivo com
// require(), que não aceita módulo com await no topo.
async function start(): Promise<void> {
  const env = readEnv();
  const production = env.NODE_ENV === "production";
  const prisma = createPrisma(env.DATABASE_URL);

  if (env.MIGRATE_ON_START) {
    // Se falhar, o site sobe mesmo assim e o motivo fica no log.
    await applyMigrations(prisma, env.DATABASE_URL).catch((error: unknown) =>
      logger.error("Não foi possível preparar o banco", { motivo: reason(error) }),
    );
  }

  let refreshing: Promise<unknown> | undefined;

  const app = createApp({
    busy: () => refreshing,
    prisma,
    jwtSecret: env.JWT_SECRET,
    webOrigin: env.WEB_ORIGIN,
    secureCookie: production,
    trustProxy: env.TRUST_PROXY,
    // Em desenvolvimento quem entrega o site é o Vite.
    webDir: production ? builtWebDir() : undefined,
  });
  const port = env.PORT ?? env.API_PORT;
  const server = app.listen(port, (error) => {
    if (error) throw error;
    logger.info(`API no ar na porta ${port}`);
  });

  if (env.DEMO) {
    const refresh = () => {
      refreshing = refreshDemo(env.DATABASE_URL)
        .catch((error: unknown) =>
          logger.error("Não foi possível atualizar a demonstração", { motivo: reason(error) }),
        )
        .finally(() => (refreshing = undefined));
    };
    refresh();
    setInterval(refresh, HOUR).unref();
  }

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      server.close(() => void prisma.$disconnect());
      server.closeIdleConnections();
    });
  }
}

const reason = (error: unknown) => {
  const { stderr, message } = error as Error & { stderr?: string };
  return stderr?.trim() || message;
};

start().catch((error: unknown) => {
  logger.error(reason(error));
  process.exit(1);
});
