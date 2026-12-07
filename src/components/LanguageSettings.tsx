import { useState } from "react";
import {
  destinations,
  grammarClass,
  tones,
  homeIdsFor,
} from "../data/coreVocabulary";
import { getBoardCategoryOptions, homeCatalog, type Pictogram } from "../data/pictograms";
import {
  changeLayout,
  normalizeBoardSettings,
  type BoardSettings,
} from "../lib/patientBoardModel";
export function LanguageSettings({
  draft: d,
  catalog,
  change,
}: {
  draft: BoardSettings;
  catalog: readonly Pictogram[];
  change: (next: BoardSettings) => void;
}) {
  const [id, pick] = useState(""),
    [name, rename] = useState(""),
    [parent, group] = useState(""),
    [note, tell] = useState("");
  const item = catalog.find((i) => i.id === id) ?? catalog[0];
  if (!item) return null;
  const k = item.id,
    cat = [
      ...new Set([
        ...getBoardCategoryOptions(catalog).map((c) => c.label),
        ...Object.keys(d.folders),
      ]),
    ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const patch = (v: Partial<BoardSettings>) =>
    change(changeLayout(d, { ...d, ...v }));
  const toggle = (a: string[], v: string) =>
    a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
  const options = cat.map((c) => <option key={c}>{c}</option>);
  const home = homeIdsFor(d);
  return (
    <div className="grid gap-4">
      <label>
        Grade (linhas × colunas)
        <select
          className="input-field"
          value={Math.ceil(d.pageSize / d.columns) + "x" + d.columns}
          onChange={(e) => {
            const [r, c] = e.target.value.split("x").map(Number);
            patch({ columns: c, pageSize: r * c });
          }}
        >
          {[
            ...new Set([
              "2x2",
              "3x3",
              "4x4",
              "4x6",
              "5x6",
              "6x8",
              "7x7",
              Math.ceil(d.pageSize / d.columns) + "x" + d.columns,
            ]),
          ].map((v) => (
            <option key={v} value={v}>
              {v.replace("x", " × ")}
            </option>
          ))}
        </select>
      </label>
      <p>Prévia da primeira página. Aplique as mudanças ao salvar.</p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(" + d.columns + ",minmax(0,1fr))",
          gap: 4,
        }}
      >
        {Array.from({ length: d.pageSize }, (_, i) => (
          <span
            className="rounded border p-1 text-center text-sm [overflow-wrap:anywhere]"
            key={i}
          >
            {d.hidden.includes(home[i])
              ? ""
              : (homeCatalog(catalog).find((x) => x.id === home[i])?.label ?? "·")}
          </span>
        ))}
      </div>
      <button
        type="button"
        className="button-secondary"
        onClick={() => patch({ coreHome: true, homeSymbols: null })}
      >
        Usar pictogramas Digo no início
      </button>
      <label>
        Navegação contextual
        <select
          className="input-field"
          value={d.contextMode}
          onChange={(e) =>
            patch({
              contextMode: e.target.value as BoardSettings["contextMode"],
            })
          }
        >
          <option value="automatic">Automática</option>
          <option value="manual">Pelo botão Sugestões</option>
          <option value="off">Desativada</option>
        </select>
      </label>
      <label>
        Volume · {Math.round(d.volume * 100)}%
        <input
          className="block min-h-12 w-full"
          type="range"
          min="0"
          max="1"
          step=".05"
          value={d.volume}
          onChange={(e) => patch({ volume: Number(e.target.value) })}
        />
      </label>
      <label>
        Ignorar toques repetidos no mesmo símbolo por {d.repeatDelay} ms
        <input
          className="block min-h-12 w-full"
          type="range"
          min="0"
          max="1500"
          step="50"
          value={d.repeatDelay}
          onChange={(e) => patch({ repeatDelay: Number(e.target.value) })}
        />
      </label>
      <details>
        <summary className="min-h-12 cursor-pointer font-bold">
          Cores por classe de palavra
        </summary>
        {Object.entries(tones).map(([c, v]) => (
          <label className="flex min-h-12 items-center gap-3" key={c}>
            <input
              type="color"
              value={d.colors["class-" + c] ?? v}
              onChange={(e) =>
                patch({
                  colors: { ...d.colors, ["class-" + c]: e.target.value },
                })
              }
            />
            {c}
          </label>
        ))}
      </details>
      <fieldset className="grid gap-3">
        <legend className="font-bold">Nova prancha de categoria</legend>
        <label>
          Nome da categoria
          <input
            className="input-field"
            maxLength={80}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label>
          Dentro de
          <select
            className="input-field"
            value={parent}
            onChange={(e) => group(e.target.value)}
          >
            <option value="">Categorias principais</option>
            {options}
          </select>
        </label>
        <button
          type="button"
          className="button-secondary"
          disabled={
            !name.trim() ||
            cat.includes(name.trim()) ||
            name.trim() in Object.prototype
          }
          onClick={() => {
            patch({ folders: { ...d.folders, [name.trim()]: parent } });
            rename("");
            tell("Categoria criada. Escolha os símbolos abaixo e salve.");
          }}
        >
          Criar categoria
        </button>
      </fieldset>
      <label>
        Palavra para personalizar
        <select
          className="input-field"
          value={k}
          onChange={(e) => pick(e.target.value)}
        >
          {catalog.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label} · {i.category}
            </option>
          ))}
        </select>
      </label>
      <label>
        Texto do cartão
        <input
          className="input-field"
          maxLength={80}
          value={d.labels[k] ?? item.label}
          onChange={(e) =>
            patch({ labels: { ...d.labels, [k]: e.target.value } })
          }
        />
      </label>
      <label>
        Mensagem vocalizada
        <input
          className="input-field"
          maxLength={150}
          value={d.speech[k] ?? item.spokenText ?? item.label}
          onChange={(e) =>
            patch({ speech: { ...d.speech, [k]: e.target.value } })
          }
        />
      </label>
      <label>
        Cor do cartão{" "}
        <input
          type="color"
          value={d.colors[k] ?? tones[grammarClass(item)]}
          onChange={(e) =>
            patch({ colors: { ...d.colors, [k]: e.target.value } })
          }
        />
      </label>
      {(["hidden", "activities"] as const).map((field) => (
        <label key={field}>
          <input
            type="checkbox"
            checked={d[field].includes(k)}
            onChange={() => patch({ [field]: toggle(d[field], k) })}
          />{" "}
          {field === "hidden"
            ? "Ocultar sem mover os demais"
            : "Destacar em atividades de modelagem"}
        </label>
      ))}
      {(["memberships", "contexts"] as const).map((field) => {
        const values =
          field === "contexts"
            ? destinations(item, d)
            : (d.memberships[k] ?? []);
        return (
          <details key={field}>
            <summary className="min-h-12 cursor-pointer font-bold">
              {field === "contexts"
                ? "Destinos após escolher a palavra"
                : "Categorias adicionais para este símbolo"}
            </summary>
            <div className="grid sm:grid-cols-2">
              {cat.map((c) => (
                <label key={c} className="flex min-h-12 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={values.includes(c)}
                    onChange={() =>
                      patch({
                        [field]: { ...d[field], [k]: toggle(values, c) },
                      })
                    }
                  />
                  {c}
                </label>
              ))}
            </div>
          </details>
        );
      })}
      <p>
        O arquivo inclui frases e preferências privadas. Fotos, senhas e mídias
        ficam de fora. A importação substitui o rascunho. Revise antes de
        salvar.
      </p>
      <button
        type="button"
        className="button-secondary"
        onClick={() => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(
            new Blob([JSON.stringify({ version: 2, settings: d })], {
              type: "application/json",
            }),
          );
          link.download = "comunica-preferencias.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        }}
      >
        Exportar preferências
      </button>
      <label>
        Importar preferências
        <input
          className="input-field"
          type="file"
          accept="application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              if (f.size > 262144) throw Error();
              const data = JSON.parse(await f.text());
              if (
                data.version !== 2 ||
                !data.settings ||
                !Number.isInteger(data.settings.columns)
              )
                throw Error();
              change({
                ...normalizeBoardSettings(data.settings),
                historyRecording: d.historyRecording,
              });
              tell(
                "Rascunho importado. Confira as palavras, as posições e as frases antes de salvar.",
              );
            } catch {
              tell("Arquivo inválido ou incompatível.");
            }
          }}
        />
      </label>
      <p role="status">{note}</p>
    </div>
  );
}
