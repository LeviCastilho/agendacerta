import { describe, expect, it } from "vitest";
import { parsePhone } from "../src/phone";

describe("telefone brasileiro", () => {
  it.each([
    ["(11) 91234-5678", "5511912345678"],
    ["11912345678", "5511912345678"],
    ["+55 11 91234-5678", "5511912345678"],
    ["011 91234-5678", "5511912345678"],
    ["(32) 3333-4444", "553233334444"],
    // 55 também é DDD, no Rio Grande do Sul.
    ["(55) 91234-5678", "5555912345678"],
  ])("aceita %s", (raw, expected) => {
    expect(parsePhone(raw)).toBe(expected);
  });

  it.each([
    ["", "vazio"],
    ["912345678", "sem DDD"],
    ["(00) 91234-5678", "DDD que não existe"],
    ["(20) 91234-5678", "DDD que não existe"],
    ["(11) 81234-5678", "celular sem o 9"],
    ["(11) 9123-4567", "um dígito a menos"],
    ["(11) 91234-56789", "um dígito a mais"],
    ["+1 212 555 0100", "de outro país"],
  ])("recusa %j (%s)", (raw) => {
    expect(parsePhone(raw)).toBeNull();
  });
});
