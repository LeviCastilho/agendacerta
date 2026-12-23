import type { Agenda, AgendaLane } from "@agendacerta/api/contracts";
import { describe, expect, it } from "vitest";
import { closedBands, dayRange } from "../src/lib/agenda";

const lane = (data: Partial<AgendaLane> = {}): AgendaLane => ({
  date: "2026-12-23",
  professionalId: 1,
  shift: { startMinute: 540, endMinute: 1080, breakStartMinute: 720, breakEndMinute: 780 },
  blocks: [],
  ...data,
});

const agenda = (data: object) => ({ lanes: [], appointments: [], ...data }) as unknown as Agenda;

describe("tamanho da régua do dia", () => {
  it("vai do primeiro expediente ao último, em horas cheias", () => {
    const early = lane({
      shift: { startMinute: 510, endMinute: 840, breakStartMinute: null, breakEndMinute: null },
    });
    expect(dayRange(agenda({ lanes: [lane(), early] }))).toEqual({ start: 480, end: 1080 });
  });

  it("cresce para caber quem ficou fora do expediente novo", () => {
    const late = { startMinute: 1110, busyUntilMinute: 1155 };
    expect(dayRange(agenda({ lanes: [lane()], appointments: [late] }))?.end).toBe(1200);
  });

  it("sem ninguém trabalhando e nada marcado, não há régua", () => {
    expect(dayRange(agenda({ lanes: [lane({ shift: null })] }))).toBeNull();
  });
});

describe("trechos fechados", () => {
  const range = { start: 480, end: 1200 };

  it("antes, pausa e depois do expediente", () => {
    expect(closedBands(lane(), range)).toEqual([
      { start: 480, end: 540, label: "" },
      { start: 1080, end: 1200, label: "" },
      { start: 720, end: 780, label: "Pausa" },
    ]);
  });

  it("folga cobre o dia e esconde a pausa", () => {
    const off = { id: 1, kind: "DAY_OFF" as const, reason: "", startMinute: 0, endMinute: 1440 };
    const bands = closedBands(lane({ blocks: [off] }), range);
    expect(bands).toContainEqual({ start: 480, end: 1200, label: "Folga" });
    expect(bands.map(({ label }) => label)).not.toContain("Pausa");
  });

  it("dia sem expediente diz por quê", () => {
    expect(closedBands(lane({ shift: null }), range)).toEqual([
      { ...range, label: "Não trabalha neste dia" },
    ]);
  });
});
