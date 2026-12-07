import { useState } from "react";
import { Link2, ShieldCheck, UserRoundCheck } from "lucide-react";

export function DemoConnections() {
  const [guardianCode, setGuardianCode] = useState("");
  const [professionalCode, setProfessionalCode] = useState("");
  const [notice, setNotice] = useState("");

  function generate(kind: "corresponsavel" | "profissional") {
    const code = kind === "corresponsavel" ? "012345" : "654321";
    if (kind === "corresponsavel") setGuardianCode(code);
    else setProfessionalCode(code);
    setNotice(kind === "corresponsavel"
      ? "Convite fictício de corresponsável criado."
      : "Convite fictício de profissional criado.");
  }

  return (
    <div className="grid gap-4">
      <p>Operações demonstrativas — nada é enviado ao Supabase.</p>
      <section className="surface p-5" aria-labelledby="demo-responsible-title">
        <h2 id="demo-responsible-title" className="flex items-center gap-2 text-lg font-semibold"><Link2 size={20} aria-hidden="true" /> Corresponsáveis demonstrativos</h2>
        <p className="mt-2 text-sm text-stone-600">Convide ou vincule pessoas fictícias ao perfil de demonstração. Não há envio de e-mail ou alteração no banco.</p>
        <button type="button" className="button-secondary mt-4" onClick={() => generate("corresponsavel")}>Gerar convite fictício</button>
        {guardianCode && <p role="status" className="mt-3 rounded-xl bg-brand-50 p-3 font-mono font-semibold">Código: {guardianCode}</p>}
        <ul className="mt-4 space-y-2">
          <li className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"><span><strong>Maria Digo</strong><br /><small>Responsável titular</small></span><ShieldCheck size={20} aria-hidden="true" /></li>
          <li className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"><span><strong>João de demonstração</strong><br /><small>Corresponsável com edição</small></span><UserRoundCheck size={20} aria-hidden="true" /></li>
        </ul>
      </section>
      <section className="surface p-5" aria-labelledby="demo-professional-title">
        <h2 id="demo-professional-title" className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={20} aria-hidden="true" /> Profissional demonstrativo</h2>
        <p className="mt-2 text-sm text-stone-600">Crie ou visualize um vínculo fictício sem conceder acesso real a dados clínicos.</p>
        <button type="button" className="button-secondary mt-4" onClick={() => generate("profissional")}>Gerar convite profissional fictício</button>
        {professionalCode && <p role="status" className="mt-3 rounded-xl bg-brand-50 p-3 font-mono font-semibold">Código: {professionalCode}</p>}
      </section>
      <p role="status" className="text-sm text-stone-600">{notice}</p>
    </div>
  );
}
