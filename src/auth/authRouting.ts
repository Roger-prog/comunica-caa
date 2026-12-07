import type { AccountRole } from "./authTypes";

export function homeForRole(role: AccountRole | null): string {
  if (role === "responsavel") return "/inicio";
  if (role === "fonoaudiologo") return "/profissional";
  return "/completar-perfil";
}

export function rolesForPath(pathname: string): readonly AccountRole[] | null {
  switch (pathname.replace(/\/$/, "")) {
    case "/inicio":
    case "/prancha":
    case "/evolucao":
    case "/historico":
      return ["responsavel"];
    case "/profissional":
      return ["fonoaudiologo"];
    case "/ajustes":
    case "/meu-perfil":
      return ["responsavel", "fonoaudiologo"];
    default:
      return null;
  }
}

export function loginDestination(
  from: unknown,
  role: AccountRole | null,
  isMock: boolean,
): string {
  if (typeof from === "string") {
    const requestedPath = from.split("?", 1)[0].split("#", 1)[0];
    const path = requestedPath.endsWith("/")
      ? requestedPath.slice(0, -1)
      : requestedPath;
    const returnPaths = [
      "/inicio", "/prancha", "/evolucao", "/historico", "/ajustes",
      "/profissional", "/meu-perfil",
    ];
    const allowed = returnPaths.includes(path) ? rolesForPath(path) : null;
    if (allowed && (isMock || (role !== null && allowed.includes(role))))
      return from;
  }
  return homeForRole(role);
}
