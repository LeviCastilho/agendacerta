import type { Db } from "./schedule";

/** A linha única de configurações. Ela é criada pelo seed. */
export async function readSettings(db: Db) {
  const settings = await db.settings.findUnique({ where: { id: 1 } });
  if (!settings) throw new Error("Configurações não encontradas. Rode npm run db:seed.");
  return settings;
}
