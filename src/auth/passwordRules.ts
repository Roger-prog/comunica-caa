// One rule for every account password: sign-up, recovery and change in Perfil.
// The Communication Mode password has its own rule on the server.
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;

export const PASSWORD_RULES = [
  { label: `${MIN_PASSWORD_LENGTH} caracteres ou mais`, test: (value: string) => value.length >= MIN_PASSWORD_LENGTH },
  { label: "1 letra maiúscula", test: (value: string) => /\p{Lu}/u.test(value) },
  { label: "1 letra minúscula", test: (value: string) => /\p{Ll}/u.test(value) },
  { label: "1 número", test: (value: string) => /\p{N}/u.test(value) },
  { label: "1 caractere especial, como ! @ # ou ?", test: (value: string) => /[^\p{L}\p{N}\s]/u.test(value) },
] as const;

export const PASSWORD_HELP =
  `Use pelo menos ${MIN_PASSWORD_LENGTH} caracteres, com 1 letra maiúscula, 1 minúscula, 1 número e 1 caractere especial.`;

/** Returns the message to show, or null when the password follows the rule. */
export function passwordProblem(password: string): string | null {
  if (password.length > MAX_PASSWORD_LENGTH)
    return `A senha deve ter até ${MAX_PASSWORD_LENGTH} caracteres.`;
  const missing = PASSWORD_RULES.filter((rule) => !rule.test(password)).map((rule) => rule.label);
  if (!missing.length) return null;
  return "A senha precisa ter: " + missing.join(", ") + ".";
}
