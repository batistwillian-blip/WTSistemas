import { describe, expect, it } from "vitest";
import { parseMove } from "@/lib/aura/move";
import { podeMarcarMatricula } from "@/lib/aura/perms";

describe("funil novo", () => {
  it("aceita mover para Reativação", () => {
    expect(parseMove({ numero: "5547999990000", para: "reativacao" })).toMatchObject({ para: "reativacao" });
  });
  it("só a Thalia e o administrador marcam matrícula", () => {
    expect(podeMarcarMatricula({ isAdmin: false, name: "Thalia Souza" })).toBe(true);
    expect(podeMarcarMatricula({ isAdmin: true, name: "Willian" })).toBe(true);
    expect(podeMarcarMatricula({ isAdmin: false, name: "Maria" })).toBe(false);
    expect(podeMarcarMatricula({ isAdmin: false, name: "Thaliane" })).toBe(false);
  });
});
