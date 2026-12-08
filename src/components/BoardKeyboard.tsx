import { useRef, useState } from "react";

export function BoardKeyboard({
  value,
  change,
  add,
  speak,
}: {
  value: string;
  change: (text: string) => void;
  add: () => void;
  speak?: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [upper, setUpper] = useState(false);
  function insert(key: string) {
    const field = input.current;
    if (!field) return;
    let { selectionStart: start, selectionEnd: end } = field;
    if (!key && start === end)
      start -= Array.from(value.slice(0, start)).at(-1)?.length ?? 0;
    change(value.slice(0, start) + key + value.slice(end));
    requestAnimationFrame(() =>
      field.setSelectionRange(start + key.length, start + key.length),
    );
  }
  return (
    <section className="aac-keyboard" aria-label="Teclado em português">
      <label>
        Escrita livre
        <textarea
          className="input-field"
          ref={input}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <div className="aac-tools">
        <button type="button" disabled={!value.trim()} onClick={add}>
          Adicionar texto
        </button>
        <button
          type="button"
          disabled={!value.trim() || !speak}
          onClick={speak}
        >
          Ouvir texto
        </button>
        <button
          type="button"
          aria-pressed={upper}
          onClick={() => setUpper(!upper)}
        >
          Maiúsculas
        </button>
        <button type="button" onClick={() => insert(" ")}>
          Espaço
        </button>
        <button type="button" onClick={() => insert("")}>
          Apagar
        </button>
      </div>
      {["1234567890", "qwertyuiop", "asdfghjklç", "zxcvbnm,.?!", "áàâãéêíóôõú"].map((row) => (
        <div className="aac-keys" key={row}>
          {Array.from(row).map((letter) => {
            const key = upper ? letter.toLocaleUpperCase("pt-BR") : letter;
            return (
              <button
                key={letter}
                type="button"
                data-scan-target="card"
                onClick={() => insert(key)}
              >
                {key}
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}
