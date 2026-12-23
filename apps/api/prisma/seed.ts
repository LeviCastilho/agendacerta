import { createPrisma } from "../src/db";
import { readDatabaseUrl } from "../src/env";
import { seedDemo } from "./demo";

const prisma = createPrisma(readDatabaseUrl());
try {
  await seedDemo(prisma);
  const [appointments, professionals] = await Promise.all([
    prisma.appointment.count(),
    prisma.professional.count(),
  ]);
  console.log(`Barbearia pronta: ${professionals} profissionais e ${appointments} agendamentos.`);
} finally {
  await prisma.$disconnect();
}
