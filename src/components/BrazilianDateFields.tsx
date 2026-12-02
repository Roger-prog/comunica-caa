import { useId } from "react";
import type { ActivityPeriod } from "../lib/activityEvents";
import { BRAZILIAN_DATE_PATTERN, normalizeBrazilianDateDraft } from "../lib/brazilianDates";

export function BrazilianDateFields({ dates, onChange, error }: {
  dates: ActivityPeriod;
  onChange: (dates: ActivityPeriod) => void;
  error: string | null;
}) {
  const id = useId();

  return <fieldset className="min-w-0 space-y-2">
    <legend className="mb-2 text-sm font-semibold">Período analisado</legend>
    <div className="grid gap-4 sm:grid-cols-2">
      {([["from", "Data inicial"], ["to", "Data final"]] as const).map(([field, label]) => (
        <label key={field} className="grid gap-2 text-sm font-medium">
          {label}
          <input type="text" inputMode="numeric" autoComplete="off" maxLength={10}
            className="input-field" placeholder={BRAZILIAN_DATE_PATTERN}
            aria-describedby={error ? `${id}-format ${id}-error` : `${id}-format`}
            aria-invalid={Boolean(error)} value={dates[field]}
            onChange={(event) => onChange({ ...dates, [field]: normalizeBrazilianDateDraft(event.target.value) })} />
        </label>
      ))}
    </div>
    <p id={`${id}-format`} className="text-xs leading-5 text-stone-600">
      Use DD/MM/AAAA. O período inclui as duas datas e segue o fuso de São Paulo. Limite de 366 dias.
    </p>
    {error && <p id={`${id}-error`} role="alert" className="text-sm text-red-800 dark:text-red-300">{error}</p>}
  </fieldset>;
}
