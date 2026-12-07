import { LibrasPanel } from "../components/LibrasPanel";
import "./access.css";
import { useState, type ReactNode } from "react";
import {
  Accessibility,
  HeartHandshake,
  LoaderCircle,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { AccountRole } from "./authTypes";
import logo from "../assets/digo/logo.png";
import mascotCat from "../assets/digo/mascote-gato.png";

export function AuthLayout({
  title,
  description,
  children,
  showHeroLogo = false,
  compactHeroLogo = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  showHeroLogo?: boolean;
  compactHeroLogo?: boolean;
}) {
  const [toolsOpen, setToolsOpen] = useState(false);
  return (
    <main className="auth-shell min-h-dvh bg-paper text-ink">
      <a
        href="#auth-form"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        Ir para o formulário
      </a>
      <div className="access-frame">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-3 rounded-xl"
            aria-label="Digo, tela de acesso"
          >
            <img src={logo} alt="Digo" className="h-11 w-24 object-contain object-left" />
            <span>
              <span className="block text-sm font-semibold text-stone-600">Do meu jeito, eu digo.</span>
            </span>
          </Link>
          <nav aria-label="Acesso rápido" className="flex flex-wrap items-center gap-4">
            <button type="button" aria-expanded={toolsOpen} aria-controls="acessibilidade" className="min-h-11 underline" onClick={() => setToolsOpen(!toolsOpen)}><Accessibility aria-hidden="true" size={22}/> Acessibilidade</button>
          </nav>
        </header>
        <section hidden={!toolsOpen} id="acessibilidade" tabIndex={-1} aria-label="Acessibilidade" className="access-tools">
          <h2 className="text-xl">Acessibilidade</h2>
          <label><input type="checkbox" className="size-5" /> Aumentar texto</label>
          <label><input type="checkbox" className="size-5" /> Alto contraste</label>
          {toolsOpen && <LibrasPanel />}
          <a href="#auth-form" className="underline">Ir ao formulário</a>
        </section>
        <div className={showHeroLogo ? "access-layout access-layout--branded" : "access-layout"}>
          <section aria-labelledby="welcome-title" className={showHeroLogo ? "access-intro access-intro--branded" : "access-intro"}>
            {showHeroLogo && (
              <div className={compactHeroLogo ? "access-hero-logo access-hero-logo--compact" : "access-hero-logo"}>
                <img src={logo} width="2172" height="724" alt="Logotipo da Digo" />
              </div>
            )}
            <p className="access-kicker">Comunicação Aumentativa e Alternativa</p>
            <h1 id="welcome-title">Seu jeito de <span>se comunicar.</span></h1>
            <p>Escolha símbolos, expresse suas ideias e descubra novas formas de se conectar com o mundo.</p>
            <p className="access-slogan">Do meu jeito, eu digo.</p>
            <div className="access-cat-wrap">
              <span className="access-cat-lavender" aria-hidden="true" />
              <span className="access-cat-sky" aria-hidden="true" />
              <span className="access-cat-yellow" aria-hidden="true" />
              <img src={mascotCat} width="520" height="520" alt="Gatinho segurando uma prancha de comunicação do Digo" />
            </div>
          </section>
          <section
            id="auth-form"
            aria-labelledby="auth-title"
            tabIndex={-1} className="surface auth-card"
          >
            <h2
              id="auth-title"
              className="text-2xl font-semibold tracking-tight"
            >
              {title}
            </h2>
            <p className="mb-7 mt-3 text-sm leading-relaxed text-stone-500">
              {description}
            </p>
            {children}
          </section>
        </div>
        <details className="mb-6 border-y border-stone-200 py-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Como usar a prancha e os perfis</summary>
          <h2 className="mt-4 text-xl">Cores que ajudam a montar frases</h2>
          <p className="my-2">As cores agrupam palavras com funções parecidas. Você também pode se orientar pelos desenhos e pelos nomes.</p>
          <h2 className="mt-4 text-xl">Perfis e privacidade</h2>
          <p className="my-2">O responsável ajuda a personalizar a prancha. O profissional acompanha pacientes vinculados por convite.</p>
          <Link className="inline-flex min-h-11 items-center underline" to="/privacidade">Ler sobre o uso dos dados</Link>
        </details>
        <footer className="flex flex-col items-center justify-center gap-2 text-xs text-stone-500">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} aria-hidden="true" />
            Seu espaço de comunicação, com acesso individual.
          </span>
          <nav aria-label="Informações do Digo" className="flex flex-wrap justify-center gap-4">
            <Link to="/sobre" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-brand-700 underline underline-offset-4">
              Sobre o Digo
            </Link>
            <Link to="/privacidade" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-brand-700 underline underline-offset-4">
              Política de privacidade
            </Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
export function AuthAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-900"
    >
      {children}
    </div>
  );
}
export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm leading-relaxed text-brand-700"
    >
      {children}
    </div>
  );
}
export function SubmitButton({
  busy,
  disabled,
  children,
  busyLabel = "Aguarde…",
}: {
  busy: boolean;
  disabled?: boolean;
  children: ReactNode;
  busyLabel?: string;
}) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="button-primary w-full"
    >
      {busy && (
        <LoaderCircle
          aria-hidden="true"
          size={18}
          className="animate-spin motion-reduce:animate-none"
        />
      )}
      {busy ? busyLabel : children}
    </button>
  );
}
export function GoogleButton({
  busy,
  disabled,
  onClick,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="button-secondary w-full"
    >
      <span
        aria-hidden="true"
        className="flex size-6 items-center justify-center rounded-full border border-stone-200 bg-white font-bold text-brand-600"
      >
        G
      </span>
      Entrar com Google
    </button>
  );
}
export function RoleFields({
  value,
  onChange,
  disabled,
}: {
  value: AccountRole | "";
  onChange: (role: AccountRole) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Tipo de conta</legend>
      {(
        [
          [
            "responsavel",
            "Responsável",
            "Organiza os perfis e utiliza a prancha com a criança.",
          ],
          [
            "fonoaudiologo",
            "Fonoaudiólogo / Profissional",
            "Acompanha pacientes vinculados por convite e gera relatórios.",
          ],
        ] as const
      ).map(([role, label, description]) => (
        <label
          key={role}
          className={`role-option ${value === role ? "role-option-selected" : ""}`}
        >
          <input
            type="radio"
            name="account-role"
            value={role}
            checked={value === role}
            onChange={() => onChange(role)}
            required
            className="role-option-radio"
          />
          <span className="role-option-icon" aria-hidden="true">
            {role === "responsavel" ? <HeartHandshake size={23} /> : <Stethoscope size={23} />}
          </span>
          <span className="role-option-copy">
            <strong>{label}</strong>
            <span>{description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
export function ConsentField({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-brand-50 p-3 text-xs leading-relaxed text-stone-600">
      <input
        type="checkbox"
        name="consent"
        required
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="mt-0.5 size-4 shrink-0 accent-brand-600"
      />
      <span>
        Estou ciente do armazenamento dos dados da minha conta e dos registros
        que eu cadastrar para operar o Digo.
      </span>
    </label>
  );
}
export function operationError(
  cause: unknown,
  fallback = "Não foi possível concluir a operação. Tente novamente.",
) {
  return cause instanceof Error ? cause.message : fallback;
}
