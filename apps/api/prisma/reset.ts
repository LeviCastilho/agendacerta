import { createPrisma } from "../src/db";
import { readDatabaseUrl } from "../src/env";
import { resetDemo, resetRefusal } from "./demo";

const databaseUrl = readDatabaseUrl();
const refusal = resetRefusal(process.env.NODE_ENV, databaseUrl);
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const prisma = createPrisma(databaseUrl);
try {
  await resetDemo(prisma);
  console.log("Dados apagados e demonstração recriada em volta da data de hoje.");
} finally {
  await prisma.$disconnect();
}
