import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * Carrega o .env da raiz do monorepo. Variáveis já definidas no ambiente têm
 * prioridade, então em produção o arquivo nem precisa existir.
 */
export function loadEnvFile(): void {
  let dir = process.cwd();
  for (let level = 0; level < 3; level++) {
    const file = path.join(dir, ".env");
    if (existsSync(file)) {
      process.loadEnvFile(file);
      return;
    }
    dir = path.dirname(dir);
  }
}

const databaseUrl = z
  .string("defina a conexão com o MySQL")
  .startsWith("mysql://", "use o formato mysql://usuario:senha@host:porta/banco");

const databaseSchema = z.object({ DATABASE_URL: databaseUrl });

/** Só "true" liga. Assim "false" e "0" não ligam por engano. */
const flag = z
  .string()
  .optional()
  .transform((value) => value === "true");

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  DATABASE_URL: databaseUrl,
  /** Definida por algumas hospedagens. Vale mais do que API_PORT. */
  PORT: z.string().optional(),
  API_PORT: z.coerce.number().int().default(4002),
  WEB_ORIGIN: z.url("informe o endereço do site, como http://localhost:5176"),
  JWT_SECRET: z
    .string("gere um valor aleatório")
    .min(32, "use pelo menos 32 caracteres aleatórios"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  MIGRATE_ON_START: flag,
  DEMO: flag,
});

/** Lê e valida as variáveis de ambiente, com uma mensagem que diz o que corrigir. */
function parseEnv<T extends z.ZodType>(schema: T): z.infer<T> {
  loadEnvFile();
  // Variável vazia no .env vale como não preenchida.
  const values = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value));
  const result = schema.safeParse(values);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `- ${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(`Variáveis de ambiente inválidas (veja o .env.example):\n${problems.join("\n")}`);
}

export const readEnv = () => parseEnv(envSchema);
/** Para os scripts que só usam o banco. */
export const readDatabaseUrl = () => parseEnv(databaseSchema).DATABASE_URL;
