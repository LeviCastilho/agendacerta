import { createApp } from "./app";
import { createPrisma } from "./db";
import { readEnv } from "./env";
import { logger } from "./logger";
import { applyMigrations, builtWebDir, refreshDemo } from "./startup";

const HOUR = 3_600_000;

// Sem await no topo: o servidor da Hostinger carrega este arquivo com require(),
// que não aceita isso.
function start(): void {
  const env = readEnv();
  const production = env.NODE_ENV === "production";
  const prisma = createPrisma(env.DATABASE_URL);

  let preparing: Promise<unknown> | undefined;
  /** Falha no preparo não derruba o site: o motivo fica no log. */
  const prepare = (task: () => Promise<unknown>, failure: string) => {
    preparing = task()
      .catch((error: unknown) => logger.error(failure, { motivo: reason(error) }))
      .finally(() => (preparing = undefined));
    return preparing;
  };

  const app = createApp({
    prisma,
    jwtSecret: env.JWT_SECRET,
    webOrigin: env.WEB_ORIGIN,
    secureCookie: production,
    trustProxy: env.TRUST_PROXY,
    // Em desenvolvimento quem entrega o site é o Vite.
    webDir: production ? builtWebDir() : undefined,
    busy: () => preparing,
  });
  const port = env.PORT ?? env.API_PORT;
  // Escuta antes de preparar o banco: a Hostinger espera só 3 segundos por isto.
  const server = app.listen(port, (error) => {
    if (error) throw error;
    logger.info(`API no ar na porta ${port}`);
  });

  const refresh = () =>
    prepare(() => refreshDemo(env.DATABASE_URL), "Não foi possível atualizar a demonstração");
  if (env.DEMO) setInterval(refresh, HOUR).unref();
  void prepare(async () => {
    if (env.MIGRATE_ON_START) await applyMigrations(prisma, env.DATABASE_URL);
    if (env.DEMO) await refreshDemo(env.DATABASE_URL);
  }, "Não foi possível preparar o banco");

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

try {
  start();
} catch (error) {
  logger.error(reason(error));
  process.exit(1);
}
