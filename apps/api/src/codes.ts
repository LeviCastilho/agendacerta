import { createHash, randomBytes, randomInt } from "node:crypto";

/** Sem 0, O, 1, I e L, que se confundem quando alguém dita o código no balcão. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export const newCode = (): string =>
  Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** 256 bits aleatórios: ninguém chega ao agendamento de outra pessoa tentando endereços. */
export const newToken = (): string => randomBytes(32).toString("base64url");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
