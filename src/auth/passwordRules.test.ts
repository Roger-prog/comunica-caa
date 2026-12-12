import { describe, expect, it } from "vitest";
import { passwordProblem } from "./passwordRules";

describe("passwordProblem", () => {
  it.each(["Ab#cd1", "Senha!1", "Ção@ok9", "Maçã forte 2?"])("accepts %s", (value) => {
    expect(passwordProblem(value)).toBeNull();
  });
  it("lists every missing requirement", () => {
    expect(passwordProblem("abc")).toBe(
      "A senha precisa ter: 6 caracteres ou mais, 1 letra maiúscula, 1 número, 1 caractere especial, como ! @ # ou ?.",
    );
    expect(passwordProblem("ABCDEF1")).toContain("1 letra minúscula");
    expect(passwordProblem("Abcdef 1")).toContain("1 caractere especial");
    expect(passwordProblem("Abcdef#")).toBe("A senha precisa ter: 1 número.");
  });
  it("keeps the upper limit", () => {
    expect(passwordProblem("A#" + "a".repeat(127))).toBe("A senha deve ter até 128 caracteres.");
  });
});
