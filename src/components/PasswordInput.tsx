import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<ComponentProps<"input">, "type"> & {
  /** Completes the button's accessible name: "Mostrar senha", "Mostrar confirmação da senha". */
  subject?: string;
};

/** Password field with the show/hide control inside it. Pair it with a label through `id`. */
export function PasswordInput({ subject = "senha", className = "input-field", disabled, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative mt-2">
      <input {...props} type={visible ? "text" : "password"} disabled={disabled} className={`${className} pr-14`} />
      <button
        type="button"
        aria-label={`${visible ? "Ocultar" : "Mostrar"} ${subject}`}
        onClick={() => setVisible((current) => !current)}
        disabled={disabled}
        className="absolute inset-y-0 right-1 flex min-w-11 items-center justify-center rounded-xl text-stone-500"
      >
        <Icon aria-hidden="true" size={19} />
      </button>
    </div>
  );
}
