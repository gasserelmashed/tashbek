import { describe, expect, it } from "vitest";
import { passwordProblem, passwordStrength } from "./password";

describe("password rule", () => {
  it("needs 8 characters, a letter and a number", () => {
    expect(passwordProblem("a1")).toBe("auth.errors.weak_password");
    expect(passwordProblem("abcdefgh")).toBe("auth.errors.password_needs_mix");
    expect(passwordProblem("12345678")).toBe("auth.errors.password_needs_mix");
    expect(passwordProblem("tashbek2027")).toBeNull();
  });

  it("counts Arabic letters and digits", () => {
    expect(passwordProblem("تشبيك2027")).toBeNull();
    expect(passwordProblem("كلمةسر٢٠٢٧")).toBeNull();
  });

  it("rates strength from weak to strong", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abcdefgh")).toBe(1);
    expect(passwordStrength("tashbek27")).toBe(2);
    expect(passwordStrength("tashbek-2027")).toBe(3);
  });
});
