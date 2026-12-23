import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import type { TestProject } from "vitest/node";
import { readDatabaseUrl } from "../src/env";

declare module "vitest" {
  interface ProvidedContext {
    databaseUrl: string;
  }
}

/** Banco separado: o nome é sempre trocado, então os testes nunca encostam no de desenvolvimento. */
export default function setup({ provide }: TestProject) {
  const url = new URL(readDatabaseUrl());
  url.pathname = "/agendacerta_test";

  const prismaCli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  try {
    execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: "pipe",
    });
  } catch (error) {
    const output = String((error as { stderr?: Buffer }).stderr ?? error);
    throw new Error(`O banco de testes não ficou pronto. O MySQL está no ar?\n${output}`, {
      cause: error,
    });
  }
  provide("databaseUrl", url.href);
}
