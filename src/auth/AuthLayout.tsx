import { LibrasPanel } from "../components/LibrasPanel";
import { DemoBoard } from "../components/DemoBoard";
import { useState, type ReactNode } from "react";
import {
  LoaderCircle,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { AccountRole } from "./authTypes";

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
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
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-7 sm:px-10 lg:py-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-3 rounded-xl"
            aria-label="Comunica, tela de acesso"
          >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-600 text-white">
              <MessageCircle aria-hidden="true" size={25} />
            </span>
            <span>
              <span className="block text-2xl font-bold tracking-tight">
                Comunica<span className="text-brand-600">.</span>
              </span>

            </span>
          </Link>
          <nav aria-label="Acesso rápido" className="flex flex-wrap items-center gap-4">
            <button type="button" aria-expanded={toolsOpen} aria-controls="acessibilidade" className="min-h-11 underline" onClick={() => setToolsOpen(!toolsOpen)}>Acessibilidade</button>
            <Link to="/demonstracao/prancha" className="button-secondary">Experimentar sem cadastro</Link>
          </nav>
        </header>
        <section hidden={!toolsOpen} id="acessibilidade" tabIndex={-1} aria-label="Acessibilidade" className="access-tools">
          <h2 className="text-xl">Acessibilidade</h2>
          <label><input type="checkbox" className="size-5" /> Aumentar texto</label>
          <label><input type="checkbox" className="size-5" /> Alto contraste</label>
          {toolsOpen && <LibrasPanel />}
          <a href="#auth-form" className="underline">Ir ao formulário</a>
        </section>
        <div className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
          <section aria-labelledby="welcome-title" className="order-2 max-w-lg lg:order-1">

            <h1
              id="welcome-title"
              className="text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl"
            >
              Cada expressão{" "}
              <br />
              <span className="text-brand-600">importa.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-stone-500">
              Escolha símbolos, monte frases e ouça sua mensagem. Personalize a prancha com quem acompanha você.
            </p>
            <DemoBoard />
          </section>
          <section
            id="auth-form"
            aria-labelledby="auth-title"
            className="surface auth-card order-1 lg:order-2 min-w-0 rounded-2xl p-6  sm:p-9"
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
          <p className="my-2">Combine pessoas em amarelo, ações em verde, coisas em laranja, adjetivos em azul e expressões sociais em rosa.</p>
          <h2 className="mt-4 text-xl">Perfis e privacidade</h2>
          <p className="my-2">O responsável ajuda a personalizar a prancha. O profissional acompanha pacientes vinculados por convite.</p>
          <Link className="inline-flex min-h-11 items-center underline" to="/privacidade">Ler sobre o uso dos dados</Link>
        </details>
        <footer className="flex flex-col items-center justify-center gap-2 text-xs text-stone-500">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} aria-hidden="true" />
            Seu espaço de comunicação, com acesso individual.
          </span>
          <nav aria-label="Informações do Comunica" className="flex flex-wrap justify-center gap-4">
            <Link to="/sobre" className="inline-flex min-h-11 items-center rounded-lg font-semibold text-brand-700 underline underline-offset-4">
              Sobre o Comunica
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
          className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${value === role ? "border-brand-600 bg-brand-50" : "border-stone-200 bg-white"}`}
        >
          <input
            type="radio"
            name="account-role"
            value={role}
            checked={value === role}
            onChange={() => onChange(role)}
            required
            className="mt-1 size-4 shrink-0 accent-brand-600"
          />
          <span>
            <span className="block text-sm font-semibold">{label}</span>
            <span className="mt-1 block text-xs leading-relaxed text-stone-500">
              {description}
            </span>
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
        que eu cadastrar para operar o Comunica.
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
