const DDDS = new Set(
  (
    "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 " +
    "51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 " +
    "91 92 93 94 95 96 97 98 99"
  ).split(" "),
);

/**
 * Telefone brasileiro com DDD, do jeito que a pessoa digitar. Devolve só dígitos,
 * com 55 na frente, que é o formato do wa.me. Devolve null se não for válido.
 */
export function parsePhone(raw: string): string | null {
  const digits = raw
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .replace(/^55(?=\d{10,11}$)/, "");
  const valid = /^\d{2}(9\d{8}|[2-5]\d{7})$/.test(digits) && DDDS.has(digits.slice(0, 2));
  return valid ? `55${digits}` : null;
}
