import { useCallback, useEffect, useState } from "react";
import { accountRoleNames, type AccountRole, type AuthUser } from "../auth/authTypes";
import { emptyProfession, ProfessionalFields } from "../auth/ProfessionalFields";
import type { AccountOptionsRow } from "../lib/database.types";
import { supabase } from "../lib/supabase";
import { AccountDeletion } from "./AccountDeletion";

function professionalStatus(options: AccountOptionsRow) {
  if (options.professional_pending) return "Validação pendente";
  if (options.professional_validated) return "Profissional verificado";
  if (options.professional_rejected) return "Validação recusada";
  return options.professional_category ? "Categoria declarada" : "Categoria profissional não informada";
}

export function AccountOptions({ user, signOut, onRoleChanged }: {
  user: AuthUser;
  signOut: () => Promise<void>;
  onRoleChanged: () => Promise<void>;
}) {
  const [options, setOptions] = useState<AccountOptionsRow | null>(null);
  const [profession, setProfession] = useState(emptyProfession);
  const [requesting, setRequesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const professionalEnabled = options?.roles.includes("fonoaudiologo");

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!supabase) return;
    let query = supabase.rpc("get_caa_account_options");
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query.single();
    if (signal?.aborted) return;
    if (error || !data) throw error ?? new Error("account_options");
    setOptions(data);
    setProfession({ category: data.professional_category ?? "", registration: data.professional_registration ?? "" });
  }, [user.id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(() => {
      if (!controller.signal.aborted) setNotice("As opções de perfil estão temporariamente indisponíveis.");
    });
    return () => controller.abort();
  }, [load]);

  async function switchRole(role: AccountRole) {
    if (!supabase || busy || !options?.roles.includes(role) || role === user.role) return;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await supabase.rpc("switch_caa_account_role", { p_expected_user_id: user.id, p_role: role });
      if (error) throw error;
      await onRoleChanged();
    } catch {
      setNotice("Não foi possível trocar o perfil. Tente novamente.");
    } finally { setBusy(false); }
  }

  async function requestRole(role: AccountRole) {
    if (!supabase || busy || (role === "fonoaudiologo" && (!profession.category || options?.professional_pending))) return;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await supabase.rpc("request_caa_account_role", {
        p_expected_user_id: user.id, p_role: role,
        p_category: role === "fonoaudiologo" ? profession.category : null,
        p_registration: role === "fonoaudiologo" ? profession.registration.trim() || null : null,
      });
      if (error) throw error;
      await load();
      setRequesting(false);
      setNotice(role === "fonoaudiologo" ? "Solicitação enviada para validação." : "Perfil de responsável habilitado.");
    } catch {
      setNotice("Não foi possível atualizar os tipos de perfil. Tente novamente.");
    } finally { setBusy(false); }
  }

  async function saveProfession() {
    if (!supabase || busy || options?.professional_pending) return;
    setBusy(true);
    setNotice("");
    try {
      const { error } = await supabase.from("caa_profiles").update({
        professional_category: profession.category || null,
        professional_registration: profession.registration.trim() || null,
      }).eq("id", user.id).select("id").single();
      if (error) throw error;
      await load();
      setNotice("Dados profissionais salvos.");
    } catch {
      setNotice("Não foi possível salvar os dados profissionais.");
    } finally { setBusy(false); }
  }

  async function refreshStatus() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await load();
    } catch {
      setNotice("Não foi possível atualizar a situação da validação.");
    } finally { setBusy(false); }
  }

  return <div className="mt-4 space-y-6">
    {supabase && !options && !notice && <p role="status" className="text-sm text-stone-600">Carregando dados do perfil…</p>}
    {options && user.role && <div className="grid gap-6 lg:grid-cols-2 lg:gap-x-14">
      <section className="space-y-3" aria-labelledby="account-role-heading">
        <h3 id="account-role-heading" className="font-semibold">Tipo de perfil</h3>
        <label className="grid gap-2 text-sm font-medium">
          Perfil em uso
          <select className="input-field" value={user.role} disabled={busy || options.roles.length < 2}
            onChange={(event) => void switchRole(event.target.value as AccountRole)}>
            {options.roles.map((role) => <option key={role} value={role}>{accountRoleNames[role]}</option>)}
          </select>
        </label>
        {!options.roles.includes("responsavel") && <button type="button" className="button-secondary"
          disabled={busy} onClick={() => void requestRole("responsavel")}>Habilitar perfil de responsável</button>}
      </section>
      <section className="space-y-3 border-t border-stone-200 pt-5 lg:border-t-0 lg:pt-0" aria-labelledby="account-professional-heading">
        <h3 id="account-professional-heading" className="font-semibold">Dados profissionais</h3>
        <dl className="rounded-xl bg-brand-50 p-4 text-sm">
          <dt className="text-stone-600">Situação da validação</dt>
          <dd className="mt-1 font-semibold" aria-live="polite">{professionalStatus(options)}</dd>
        </dl>
        {options.professional_pending ? <>
          <p className="text-sm text-stone-600">{options.professional_category}
            {options.professional_registration && ` · ${options.professional_registration}`}</p>
          <button type="button" className="button-secondary" disabled={busy} onClick={() => void refreshStatus()}>
            Atualizar situação
          </button>
        </> : <>
          {!professionalEnabled && <button type="button" className="button-secondary" disabled={busy}
            aria-expanded={requesting} onClick={() => setRequesting((current) => !current)}>
            {requesting ? "Cancelar solicitação" : options.professional_rejected
              ? "Refazer solicitação de perfil profissional" : "Solicitar perfil profissional"}
          </button>}
          {(requesting || professionalEnabled) && <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (requesting) void requestRole("fonoaudiologo");
            else void saveProfession();
          }}>
            <ProfessionalFields value={profession} onChange={setProfession} disabled={busy} />
            {options.professional_validated && <p className="text-sm text-stone-600">
              Alterar a categoria ou o registro requer uma nova validação.
            </p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="button-secondary" disabled={busy || (requesting && !profession.category)}>
                {requesting ? "Enviar para validação" : "Salvar dados profissionais"}
              </button>
              {professionalEnabled && !options.professional_validated && <button type="button" className="button-secondary"
                disabled={busy || !profession.category} onClick={() => void requestRole("fonoaudiologo")}>
                {options.professional_rejected ? "Solicitar nova validação profissional" : "Solicitar validação profissional"}
              </button>}
            </div>
          </form>}
        </>}
      </section>
    </div>}
    {notice && <p role="status">{notice}</p>}
    <AccountDeletion user={user} signOut={signOut} />
  </div>;
}
