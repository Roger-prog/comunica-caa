import { useId } from "react";

export const professionalCategories = [
  "Fonoaudiólogo", "Terapeuta ocupacional", "Fisioterapeuta", "Psicólogo",
  "Professor", "Médico", "Outro profissional",
];

export type Profession = { category: string; registration: string };
export const emptyProfession: Profession = { category: "", registration: "" };

export function ProfessionalFields({ value, onChange, disabled }: {
  value: Profession;
  onChange: (value: Profession) => void;
  disabled?: boolean;
}) {
  const registrationHelp = useId();
  const usesCouncilRegistration = value.category !== "Professor" && value.category !== "Outro profissional";
  return <fieldset disabled={disabled} className="grid gap-3">
    <label className="grid gap-2 text-sm font-medium">
      Categoria profissional
      <select className="input-field" value={value.category}
        onChange={(event) => onChange({ ...value, category: event.target.value })}>
        <option value="">Selecione</option>
        {professionalCategories.map((category) => <option key={category}>{category}</option>)}
      </select>
    </label>
    {(value.category || value.registration) && <div className="space-y-2">
      <label className="grid gap-2 text-sm font-medium">
        {usesCouncilRegistration ? "Registro profissional (opcional)" : "Registro profissional (se houver)"}
        <input className="input-field" maxLength={80} value={value.registration} aria-describedby={registrationHelp}
          onChange={(event) => onChange({ ...value, registration: event.target.value })} />
      </label>
      <p id={registrationHelp} className="text-xs text-stone-600">
        {usesCouncilRegistration ? "Se aplicável à sua atuação, informe o conselho e o número do registro."
          : "Deixe em branco se a sua atuação não tiver registro."}
      </p>
    </div>}
  </fieldset>;
}
