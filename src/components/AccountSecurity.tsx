import { MIN_PASSWORD_LENGTH, PASSWORD_HELP, passwordProblem } from "../auth/passwordRules";
import { useRef, useState } from "react";
import type { AuthUser } from "../auth/authTypes";
import { changeAccountPassword, endOtherSessions, sendAccountRecovery } from "../lib/accountSecurity";

export function AccountSecurity({ user, preview = false }: { user: AuthUser; preview?: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function run(action: () => Promise<void>, success: string) {
    if (preview || pending.current) return;
    pending.current = true; setBusy(true); setNotice(""); setError("");
    try { await action(); setNotice(success); }
    catch { setError("Não foi possível concluir esta ação. Verifique sua conexão e entre novamente se a sessão expirou."); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="grid gap-3">
    <p>{preview ? "Conta demonstrativa: ações de segurança indisponíveis." : user.emailConfirmed ? "E-mail verificado" : "E-mail ainda não verificado"}</p>
    <button className="button-secondary" type="button" disabled={preview || busy} aria-expanded={open} onClick={() => setOpen(!open)}>Alterar senha</button>
    {open && <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      const weak = passwordProblem(password);
      if (weak) { setError(weak); return; }
      if (password !== confirmation) { setError("As senhas informadas não coincidem."); return; }
      void run(async () => {
        await changeAccountPassword(user.id, password, confirmation);
        setPassword(""); setConfirmation(""); setOpen(false);
      }, "Senha alterada. Use a nova senha no próximo acesso.");
    }}>
      <p id="account-password-help" className="text-sm">{PASSWORD_HELP}</p>
      <label className="grid gap-2">Nova senha<input className="input-field" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" type={visible ? "text" : "password"} value={password} disabled={busy} aria-describedby="account-password-help" onChange={e => setPassword(e.target.value)} /></label>
      <label className="grid gap-2">Confirmar nova senha<input className="input-field" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" type={visible ? "text" : "password"} value={confirmation} disabled={busy} onChange={e => setConfirmation(e.target.value)} /></label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} />Mostrar senhas</label>
      <button className="button-primary" disabled={busy} type="submit">Salvar nova senha</button>
    </form>}
    <button className="button-secondary" type="button" disabled={preview || busy} onClick={() => void run(() => sendAccountRecovery(user.id), "Solicitação enviada. Confira seu e-mail para recuperar a senha.")}>Enviar e-mail de recuperação</button>
    <button className="button-secondary" type="button" disabled={preview || busy} onClick={() => void run(() => endOtherSessions(user.id), "Outras sessões encerradas para renovação. Acesso já emitido pode permanecer até expirar; esta sessão continua ativa.")}>Encerrar outras sessões</button>
    {busy && <p role="status">Aguarde…</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
