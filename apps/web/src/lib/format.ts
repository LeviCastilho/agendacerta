const TIME_ZONE = "America/Sao_Paulo";

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  trailingZeroDisplay: "stripIfInteger",
});

/** 5000 vira "R$ 50". */
export const formatMoney = (cents: number) => money.format(cents / 100);

/** "1.234,50", "1234,5", "50.00" e "50" viram centavos. Null se não for um valor. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[R$\s]/g, "");
  if (!/^(\d{1,3}(\.\d{3})+(,\d{1,2})?|\d+([.,]\d{1,2})?)$/.test(clean)) return null;
  const plain = /\.\d{3}/.test(clean) ? clean.replaceAll(".", "") : clean;
  return Math.round(Number(plain.replace(",", ".")) * 100);
}

/** 40 vira "40 min", 60 vira "1h" e 70 vira "1h10". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest ? String(rest).padStart(2, "0") : ""}`;
}

/** Minuto do dia, como a API manda, para "09:30". */
export const timeOf = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** "09:00" vira "9h" e "09:30" vira "9h30", do jeito que se fala. */
export const spokenTime = (time: string) =>
  `${Number(time.slice(0, 2))}h${time.endsWith("00") ? "" : time.slice(3)}`;

// Dias chegam como "2026-12-23". Contar ao meio-dia em UTC evita que o fuso mude a data.
const noon = (date: string) => new Date(`${date}T12:00:00Z`);
const dayFormat = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...options });
  return (date: string) => formatter.format(noon(date));
};

const longDay = dayFormat({ weekday: "long", day: "numeric", month: "long" });
/** "quarta, 23 de dezembro" */
export const formatDay = (date: string) => longDay(date).replace("-feira", "");
/** "23 de dezembro de 2026" */
export const formatFullDate = dayFormat({ day: "numeric", month: "long", year: "numeric" });
/** "23/12" */
export const formatShortDate = dayFormat({ day: "2-digit", month: "2-digit" });
/** "dezembro" */
export const formatMonth = dayFormat({ month: "long" });
/** "qua" */
export const formatWeekday = (date: string) => shortWeekday(date).replace(".", "");
const shortWeekday = dayFormat({ weekday: "short" });

export const dayOfMonth = (date: string) => Number(date.slice(8));

export const addDays = (date: string, days: number) =>
  new Date(noon(date).getTime() + days * 86_400_000).toISOString().slice(0, 10);

/** Segunda-feira da semana desta data. */
export const mondayOf = (date: string) => addDays(date, -((noon(date).getUTCDay() + 6) % 7));

/** "23 a 29 de dezembro" ou "30 de dezembro a 5 de janeiro". */
export function formatRange(from: string, to: string): string {
  const [start, end] = [from, to].map(dayFormat({ day: "numeric", month: "long" }));
  return from.slice(0, 7) === to.slice(0, 7) ? `${dayOfMonth(from)} a ${end}` : `${start} a ${end}`;
}

const localClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

/** Instante em UTC para o dia e a hora da barbearia, mesmo que o aparelho esteja em outro fuso. */
export function toLocal(instant: string | Date): { date: string; time: string } {
  const [date, time] = localClock.format(new Date(instant)).split(" ");
  return { date: date!, time: time! };
}

/** "quarta, 23 de dezembro, às 9h30" */
export function formatMoment(date: string, time: string): string {
  return `${formatDay(date)}, às\u00a0${spokenTime(time)}`;
}

/** "23/12 às 9h30" */
export function formatShortMoment(date: string, time: string): string {
  return `${formatShortDate(date)} às ${spokenTime(time)}`;
}

/**
 * Telefone com máscara. Serve para o que vem da API ("5511912345678") e para o que
 * está sendo digitado, ainda incompleto.
 */
export function formatPhone(raw: string): string {
  const digits = raw
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .replace(/^55(?=\d{10})/, "")
    .slice(0, 11);
  if (digits.length < 3) return digits;
  const number = digits.slice(2);
  const split = number.length > 8 ? 5 : 4;
  const tail = number.length > split ? `-${number.slice(split)}` : "";
  return `(${digits.slice(0, 2)}) ${number.slice(0, split)}${tail}`;
}
