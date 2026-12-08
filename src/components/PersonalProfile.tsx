import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, LockKeyhole, Mail, ShieldCheck, UserRound, Users } from "lucide-react";
import { accountRoleNames, type AuthUser } from "../auth/authTypes";
import { AccountSecurity } from "./AccountSecurity";
import { PhotoEditor } from "./PhotoEditor";
import { loadPersonalDetails, profilePhotoData, saveDisplayName, savePersonalDetails } from "../lib/personalProfile";

type Props = { user: AuthUser; preview?: boolean; onSignOut: () => void; onSaved?: () => void | Promise<void> };
export function PersonalProfile(props: Props) {
  return <ProfileForm key={`${props.preview ? "demo" : "real"}:${props.user.id}`} {...props} />;
}
function ProfileForm({ user, preview = false, onSignOut, onSaved }: Props) {
  const [photo, setPhoto] = useState(() => preview ? (localStorage.getItem("digo-demo-profile-photo") ?? "") : "");
  const [name, setName] = useState(() => preview ? (localStorage.getItem("digo-demo-profile-name") ?? user.name) : user.name);
  const [fullName, setFullName] = useState(() => preview ? (localStorage.getItem("digo-demo-profile-full-name") ?? "") : "");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [detailsStatus, setDetailsStatus] = useState<"loading" | "ready" | "unavailable">(preview ? "ready" : "loading");
  const [editPhoto, setEditPhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoReading, setPhotoReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const alive = useRef(true);
  const detailsDirty = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!preview) void loadPersonalDetails(user.id).then(details => {
      if (!alive.current) return;
      setFullName(details.full_name); setPhoto(details.photo_data ?? ""); setDetailsStatus("ready");
    }).catch(() => { if (alive.current) setDetailsStatus("unavailable"); });
    return () => { alive.current = false; };
  }, [preview, user.id]);

  async function choosePhoto(blob: Blob) {
    setPhotoReading(true); setError("");
    try {
      const result = await profilePhotoData(blob);
      if (!alive.current) return;
      setPhoto(result); detailsDirty.current = true; setEditPhoto(false);
    } catch { if (alive.current) setError("Não foi possível preparar a foto. Use JPEG, PNG ou WebP de até 1 MB."); }
    finally { if (alive.current) setPhotoReading(false); }
  }
  async function save() {
    if (pending.current || photoBusy || photoReading) return;
    if (!name.trim()) { setError("Informe o nome de exibição."); return; }
    pending.current = true; setBusy(true); setNotice(""); setError("");
    let displaySaved = false;
    try {
      if (preview) {
        localStorage.setItem("digo-demo-profile-name", name.trim());
        localStorage.setItem("digo-demo-profile-full-name", fullName.trim());
        if (photo) localStorage.setItem("digo-demo-profile-photo", photo);
        else localStorage.removeItem("digo-demo-profile-photo");
        setNotice("Alterações do perfil demonstrativo foram salvas neste navegador.");
      } else {
        await saveDisplayName(user.id, name);
        displaySaved = true;
        if (detailsDirty.current && detailsStatus === "ready") {
          await savePersonalDetails(user.id, { full_name: fullName.trim(), photo_data: photo || null });
          detailsDirty.current = false;
        }
        if (!alive.current) return;
        await onSaved?.();
        setNotice("Alterações do perfil salvas.");
      }
    } catch {
      if (alive.current) {
        setError(displaySaved ? "Nome de exibição salvo, mas não foi possível concluir as demais alterações. Tente novamente." : "Não foi possível salvar as alterações. Verifique sua conexão e tente novamente.");
        if (displaySaved) void Promise.resolve(onSaved?.()).catch(() => {});
      }
    } finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  const settingsPath = preview ? "/demonstracao/ajustes" : "/ajustes";
  const professional = user.role === "fonoaudiologo";
  return <div className="personal-profile">
    <section className="personal-profile-hero surface">
      <div className="personal-profile-photo-wrap">
        {photo ? <img src={photo} alt="Foto de perfil" className="personal-profile-photo" /> : <span className="personal-profile-photo personal-profile-photo-fallback"><UserRound size={38} aria-hidden="true" /></span>}
        <button type="button" className="personal-profile-photo-button" disabled={busy || detailsStatus !== "ready"} aria-label="Alterar foto de perfil" aria-expanded={editPhoto} onClick={() => setEditPhoto(!editPhoto)}><Camera size={18} aria-hidden="true" /></button>
      </div>
      <div><p className="personal-profile-kicker">Meu perfil pessoal</p><h1>{name}</h1><p>{user.role ? accountRoleNames[user.role] : "Conta pessoal"}</p></div>
    </section>
    {preview && <p className="personal-profile-demo" role="status">Perfil demonstrativo — foto e dados ficam somente neste navegador.</p>}
    <div className="personal-profile-grid">
      <section className="surface personal-profile-card" aria-labelledby="personal-info-title">
        <h2 id="personal-info-title"><UserRound size={20} aria-hidden="true" /> Informações pessoais</h2>
        <label>Nome de exibição<input className="input-field mt-2" value={name} maxLength={80} disabled={busy} onChange={e => setName(e.target.value)} /></label>
        <label>Nome completo<input className="input-field mt-2" value={fullName} maxLength={160} disabled={busy || detailsStatus !== "ready"} onChange={e => { setFullName(e.target.value); detailsDirty.current = true; }} /></label>
        {detailsStatus === "loading" && <p>Carregando nome completo e foto…</p>}
        {detailsStatus === "unavailable" && <p>Nome completo e foto estão indisponíveis no momento. Você ainda pode salvar seu nome de exibição.</p>}
        <label className="personal-profile-email">E-mail<span><Mail size={18} aria-hidden="true" /> {user.email}</span></label>
        {detailsStatus === "ready" && <p className="text-sm">Nome completo e foto são privados da sua conta. O nome de exibição identifica você na rede de apoio.</p>}
        {editPhoto && <PhotoEditor disabled={busy || photoReading} setBusy={setPhotoBusy} onPhoto={blob => void choosePhoto(blob)} />}
        {photo && <button type="button" className="button-secondary" disabled={busy || photoBusy || photoReading} onClick={() => { setPhoto(""); detailsDirty.current = true; }}>Remover foto</button>}
        <button type="button" className="button-primary" disabled={busy || photoBusy || photoReading || !name.trim()} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar alterações"}</button>
      </section>
      <section className="surface personal-profile-card" aria-labelledby="personal-security-title">
        <h2 id="personal-security-title"><ShieldCheck size={20} aria-hidden="true" /> Segurança e privacidade</h2>
        <AccountSecurity key={user.id} user={user} preview={preview} />
        <a className="personal-profile-link" href={`${settingsPath}?secao=privacy`}><LockKeyhole size={20} aria-hidden="true" /><span><strong>Privacidade</strong><small>Permissões e dados compartilhados</small></span><ChevronRight size={18} aria-hidden="true" /></a>
        <a href="/privacidade" className="underline">Política de privacidade</a>
      </section>
      <section className="surface personal-profile-card" aria-labelledby="personal-network-title">
        <h2 id="personal-network-title"><Users size={20} aria-hidden="true" /> Rede de apoio</h2>
        <a className="personal-profile-link" href={professional ? (preview ? "/demonstracao/profissional" : "/profissional") : `${settingsPath}?secao=connections`}><Users size={20} aria-hidden="true" /><span><strong>{professional ? "Pacientes vinculados" : "Corresponsáveis e profissionais"}</strong><small>{professional ? "Abrir o acompanhamento de pacientes" : "Gerenciar vínculos e permissões"}</small></span><ChevronRight size={18} aria-hidden="true" /></a>
      </section>
    </div>
    {notice && <p className="personal-profile-notice" role={preview ? undefined : "status"} aria-live="polite">{notice}</p>}
    {error && <p className="personal-profile-notice" role="alert">{error}</p>}
    <button type="button" className="personal-profile-signout" disabled={busy} onClick={onSignOut}>Sair da conta</button>
  </div>;
}
