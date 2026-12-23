import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiErrorBody } from "./contracts";
import { logger } from "./logger";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/**
 * Também é a resposta para o agendamento de outro profissional. Dizer "sem
 * permissão" já confirmaria que aquele registro existe.
 */
export function notFound(what: string): ApiError {
  return new ApiError(404, "NOT_FOUND", `${what} não encontrado.`);
}

export function forbidden(message = "Você não tem permissão para fazer isso."): ApiError {
  return new ApiError(403, "FORBIDDEN", message);
}

/** O pedido é válido, mas o estado atual não permite. */
export function conflict(code: string, message: string): ApiError {
  return new ApiError(409, code, message);
}

export function invalidField(field: string, message: string): ApiError {
  return new ApiError(422, "INVALID_DATA", "Confira os campos destacados.", { [field]: message });
}

export const unknownRoute: RequestHandler = () => {
  throw new ApiError(404, "NOT_FOUND", "Endereço não encontrado.");
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const { status, code, message, fields } = toApiError(error);
  if (status >= 500) {
    // O caminho não vai para o log: ele pode conter o token de um agendamento.
    logger.error(`${req.method} falhou`, { motivo: (error as Error).message });
  }
  res.status(status).json({ error: { code, message, fields } } satisfies ApiErrorBody);
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  // Corpo que não é JSON ou passa do limite de tamanho, recusado pelo Express.
  const status = (error as { status?: number }).status;
  if (status === 400 || status === 413) {
    return new ApiError(status, "BAD_REQUEST", "Não foi possível ler os dados enviados.");
  }
  return new ApiError(
    500,
    "INTERNAL",
    "Algo deu errado do nosso lado. Tente de novo em instantes.",
  );
}
