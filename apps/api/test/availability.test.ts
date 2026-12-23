import { describe, expect, it } from "vitest";
import { freeStarts, type DayInput, type Interval, type Shift } from "../src/availability";
import { localMinute, minuteOf, timeOf } from "../src/time";

const DATE = "2026-03-11";
const instant = (time: string) => new Date(`${DATE}T${time}:00-03:00`);
const interval = (start: string, end: string): Interval => ({
  start: instant(start),
  end: instant(end),
});
const shift = (start: string, end: string, pause?: [string, string]): Shift => ({
  startMinute: minuteOf(start),
  endMinute: minuteOf(end),
  breakStartMinute: pause ? minuteOf(pause[0]) : null,
  breakEndMinute: pause ? minuteOf(pause[1]) : null,
});

function free(input: Partial<DayInput>): string[] {
  const starts = freeStarts({
    date: DATE,
    shift: shift("09:00", "12:00"),
    busy: [],
    service: { durationMinutes: 60, cleanupMinutes: 0 },
    earliest: new Date(0),
    ...input,
  });
  return starts.map((start) => timeOf(localMinute(start)));
}

describe("horários livres", () => {
  it("vão de 15 em 15 minutos até o último em que o serviço cabe", () => {
    expect(free({ shift: shift("09:00", "10:30") })).toEqual(["09:00", "09:15", "09:30"]);
  });

  it("sem expediente no dia, não há horário", () => {
    expect(free({ shift: undefined })).toEqual([]);
  });

  it("fim do expediente: a limpeza também precisa caber", () => {
    const service = { durationMinutes: 40, cleanupMinutes: 5 };
    expect(free({ service }).at(-1)).toBe("11:15");
    expect(free({ service: { ...service, cleanupMinutes: 10 } }).at(-1)).toBe("11:00");
  });

  it("pausa: o serviço termina antes ou começa depois", () => {
    const times = free({ shift: shift("10:00", "15:00", ["12:00", "13:00"]) });
    expect(times).toContain("11:00");
    expect(times).not.toContain("11:15");
    expect(times).not.toContain("12:45");
    expect(times).toContain("13:00");
  });

  it("folga: o dia inteiro some", () => {
    expect(free({ busy: [{ start: instant("00:00"), end: instant("23:59") }] })).toEqual([]);
  });

  it("folga que começou na véspera e termina no meio do dia libera o resto", () => {
    const start = new Date("2026-03-10T12:00:00-03:00");
    expect(free({ busy: [{ start, end: instant("10:30") }] })).toEqual(["10:30", "10:45", "11:00"]);
  });

  it("bloqueio pontual tira só o que encosta nele", () => {
    expect(free({ busy: [interval("10:00", "10:30")] })).toEqual([
      "09:00",
      "10:30",
      "10:45",
      "11:00",
    ]);
  });

  it("serviço longo só entra onde há espaço contínuo", () => {
    const times = free({
      shift: shift("09:00", "18:00", ["12:00", "13:00"]),
      service: { durationMinutes: 150, cleanupMinutes: 15 },
    });
    expect(times.slice(0, 3)).toEqual(["09:00", "09:15", "13:00"]);
    expect(times.at(-1)).toBe("15:15");
  });

  it("serviço maior que o expediente não aparece", () => {
    expect(free({ service: { durationMinutes: 200, cleanupMinutes: 0 } })).toEqual([]);
  });

  it("limpeza: respeita a do agendamento anterior e reserva a do novo", () => {
    // Existente: 9h às 9h40, com 5 min de limpeza. O próximo: 11h.
    const times = free({
      shift: shift("09:00", "18:00"),
      busy: [interval("09:00", "09:45"), interval("11:00", "11:45")],
      service: { durationMinutes: 40, cleanupMinutes: 5 },
    });
    expect(times[0]).toBe("09:45");
    expect(times).toContain("10:15");
    // 10h30 + 40 + 5 passaria das 11h.
    expect(times).not.toContain("10:30");
    expect(times).toContain("11:45");
  });

  it("antecedência mínima: nada antes do primeiro instante aceito", () => {
    expect(free({ earliest: instant("10:20") })[0]).toBe("10:30");
    expect(free({ earliest: instant("10:30") })[0]).toBe("10:30");
  });

  it("expediente que começa fora da grade entra no próximo quarto de hora", () => {
    expect(free({ shift: shift("09:10", "12:00") })[0]).toBe("09:15");
  });

  it("à noite, o dia em São Paulo já é outro em UTC, e a conta continua certa", () => {
    const starts = freeStarts({
      date: DATE,
      shift: shift("21:00", "23:00"),
      busy: [],
      service: { durationMinutes: 60, cleanupMinutes: 0 },
      earliest: new Date(0),
    });
    expect(starts[0]!.toISOString()).toBe("2026-03-12T00:00:00.000Z");
    expect(starts.at(-1)!.toISOString()).toBe("2026-03-12T01:00:00.000Z");
  });
});
