// The password rule, shared by the server actions and the live checklist on the forms.
export const PASSWORD_RULES = [
  { key: "req_length", test: (p: string) => p.length >= 8 },
  { key: "req_letter", test: (p: string) => /\p{L}/u.test(p) },
  { key: "req_number", test: (p: string) => /\p{N}/u.test(p) },
] as const;

/** Message key for the first unmet rule, or null. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "auth.errors.weak_password";
  if (!PASSWORD_RULES.every((r) => r.test(password))) return "auth.errors.password_needs_mix";
  return null;
}

/** 0 weak … 3 strong: the rules met, plus length 12+ or a symbol for the top step. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 {
  if (!password) return 0;
  const met = PASSWORD_RULES.filter((r) => r.test(password)).length;
  if (met < 3) return met === 2 ? 1 : 0;
  return password.length >= 12 || /[^\p{L}\p{N}]/u.test(password) ? 3 : 2;
}
