export type AccountRole = "responsavel" | "fonoaudiologo";
export const accountRoleNames: Record<AccountRole, string> = {
  responsavel: "Responsável",
  fonoaudiologo: "Fonoaudiólogo / Profissional",
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AccountRole | null;
  emailConfirmed: boolean;
}

export function isAccountRole(value: unknown): value is AccountRole {
  return value === "responsavel" || value === "fonoaudiologo";
}
