import { withPasswordUpdateToken } from "../auth/passwordMutation";
import { supabase } from "./supabase";
import { passwordProblem } from "../auth/passwordRules";

export async function verifiedAccount(expectedId: string) {
  if (!supabase) throw new Error("Conexão com a conta indisponível.");
  const client = supabase;
  const initial = await client.auth.getSession();
  const session = initial.data.session;
  if (initial.error || !session || session.user.id !== expectedId) throw new Error("Sua sessão mudou. Entre novamente.");
  const verified = await client.auth.getUser(session.access_token);
  const latest = await client.auth.getSession();
  if (verified.error || verified.data.user?.id !== expectedId || latest.error ||
    latest.data.session?.user.id !== expectedId || latest.data.session.access_token !== session.access_token) {
    throw new Error("Sua sessão mudou. Entre novamente.");
  }
  return { client, token: session.access_token, user: verified.data.user };
}

export async function changeAccountPassword(id: string, password: string, confirmation: string) {
  const weak = passwordProblem(password);
  if (weak) throw new Error(weak);
  if (password !== confirmation) throw new Error("As senhas informadas não coincidem.");
  const { client, token } = await verifiedAccount(id);
  const { error } = await withPasswordUpdateToken(token, () => client.auth.updateUser({ password }));
  if (error) throw new Error("Não foi possível alterar a senha. Tente recuperar o acesso por e-mail.");
}

export async function endOtherSessions(id: string) {
  const { client, token } = await verifiedAccount(id);
  // Despite its SDK namespace, this is the public /logout endpoint. Passing the
  // verified user JWT explicitly prevents the SDK from switching target accounts.
  const { error } = await client.auth.admin.signOut(token, "others");
  if (error) throw new Error("Não foi possível encerrar as outras sessões.");
}

export async function sendAccountRecovery(id: string) {
  const { client, user } = await verifiedAccount(id);
  if (!user.email) throw new Error("Sua conta não possui e-mail para recuperação.");
  const { error } = await client.auth.resetPasswordForEmail(user.email, { redirectTo: `${window.location.origin}/redefinir-senha` });
  if (error) throw new Error("Não foi possível solicitar a recuperação. Tente novamente mais tarde.");
}
