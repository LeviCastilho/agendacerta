import type { Request } from "express";
import { z } from "zod";
import { ApiError, notFound } from "./errors";
import { parsePhone } from "./phone";

z.config(z.locales.pt());

/** Valida a entrada ou responde 422 com a mensagem de cada campo. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join(".")] ??= issue.message;
  throw new ApiError(422, "INVALID_DATA", "Confira os campos destacados.", fields);
}

/** Lê um id da rota. Valor que não é número nunca corresponde a um registro. */
export function readId(req: Request, what: string, param = "id"): number {
  const id = Number(req.params[param]);
  if (!Number.isSafeInteger(id) || id <= 0) throw notFound(what);
  return id;
}

export const text = (label: string, min: number, max: number) =>
  z
    .string(`Preencha ${label}.`)
    .trim()
    .min(1, `Preencha ${label}.`)
    .min(min, `Use pelo menos ${min} caracteres.`)
    .max(max, `Use no máximo ${max} caracteres.`);

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Use no máximo ${max} caracteres.`).default("");

export const email = z
  .string("Preencha o e-mail.")
  .trim()
  .toLowerCase()
  .max(190, "E-mail longo demais.")
  .pipe(z.email("Informe um e-mail válido."));

export const newPassword = z
  .string("Preencha a senha.")
  .min(10, "Use pelo menos 10 caracteres.")
  .max(128, "Use no máximo 128 caracteres.");

export const phone = z.string("Preencha o WhatsApp.").transform((raw, context) => {
  const parsed = parsePhone(raw);
  if (!parsed) {
    context.addIssue({ code: "custom", message: "Informe DDD e número, como (11) 91234-5678." });
    return z.NEVER;
  }
  return parsed;
});

export const optionalPhone = z.union([z.literal(""), phone]).default("");

export const id = z.coerce.number().int().positive();
export const date = z.iso.date("Informe uma data válida.");
export const instant = z.iso
  .datetime({ offset: true, error: "Escolha um horário." })
  .transform((value) => new Date(value));
export const time = z
  .string("Informe o horário.")
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido.");

export const integer = (min: number, max: number) =>
  z
    .number("Informe um número.")
    .int("Use um número inteiro.")
    .min(min, `O mínimo é ${min}.`)
    .max(max, `O máximo é ${max}.`);
