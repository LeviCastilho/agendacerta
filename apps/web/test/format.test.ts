import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatMoment,
  formatMoney,
  formatPhone,
  formatRange,
  mondayOf,
  parseMoney,
  toLocal,
} from "../src/lib/format";

describe("dinheiro", () => {
  it("mostra centavos só quando existem", () => {
    expect(formatMoney(5000)).toBe("R$\u00a050");
    expect(formatMoney(4990)).toBe("R$\u00a049,90");
  });

  it.each([
    ["50", 5000],
    ["50,00", 5000],
    ["50.00", 5000],
    ["R$ 1.234,5", 123450],
    ["1.234", 123400],
    ["1234,56", 123456],
  ])("lê %j", (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it.each(["", "abc", "-10", "1,234", "10,5,5"])("recusa %j", (text) => {
    expect(parseMoney(text)).toBeNull();
  });
});

describe("datas e horas", () => {
  it("converte UTC para o relógio da barbearia, mesmo quando o dia muda", () => {
    expect(toLocal("2026-12-24T01:30:00.000Z")).toEqual({ date: "2026-12-23", time: "22:30" });
  });

  it("fala a hora como gente", () => {
    expect(formatMoment("2026-12-23", "09:00")).toBe("quarta, 23 de dezembro, às\u00a09h");
    expect(formatMoment("2026-12-26", "14:45")).toBe("sábado, 26 de dezembro, às\u00a014h45");
  });

  it("a semana começa na segunda, inclusive para quem está no domingo", () => {
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
  });

  it("resume o período", () => {
    expect(formatRange("2026-12-21", "2026-12-27")).toBe("21 a 27 de dezembro");
    expect(formatRange("2026-12-28", "2027-01-03")).toBe("28 de dezembro a 3 de janeiro");
  });

  it("duração curta em minutos e longa em horas", () => {
    expect([40, 60, 70, 150].map(formatDuration)).toEqual(["40 min", "1h", "1h10", "2h30"]);
  });
});

describe("telefone", () => {
  it("formata o que vem da API", () => {
    expect(formatPhone("5511912345678")).toBe("(11) 91234-5678");
    expect(formatPhone("553233334444")).toBe("(32) 3333-4444");
    expect(formatPhone("")).toBe("");
  });

  it("acompanha a digitação, tecla por tecla", () => {
    let value = "";
    const steps = [..."11912345678"].map((key) => (value = formatPhone(value + key)));
    expect(steps.slice(1, 4)).toEqual(["11", "(11) 9", "(11) 91"]);
    expect(steps.at(-1)).toBe("(11) 91234-5678");
  });

  it("aceita número colado com +55", () => {
    expect(formatPhone("+55 (11) 91234-5678")).toBe("(11) 91234-5678");
  });
});
