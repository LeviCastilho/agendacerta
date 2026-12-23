import type { AppointmentStatus, Role } from "@agendacerta/api/contracts";

export const STATUS: Record<AppointmentStatus, string> = {
  SCHEDULED: "Agendado",
  CONFIRMED: "Confirmado",
  DONE: "Concluído",
  NO_SHOW: "Faltou",
  CANCELED: "Cancelado",
};

export const ROLE: Record<Role, string> = { OWNER: "Dono", EMPLOYEE: "Funcionário" };

/** Na ordem da API: 1 é segunda-feira. */
export const WEEKDAYS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
] as const;

export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;
