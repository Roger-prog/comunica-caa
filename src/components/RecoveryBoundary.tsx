import { Component, type ReactNode } from "react";
export class RecoveryBoundary extends Component<
  { children: ReactNode },
  { failed: boolean; attempt: number }
> {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed)
      return (
        <div key={this.state.attempt} style={{ display: "contents" }}>
          {this.props.children}
        </div>
      );
    return (
      <section className="surface mx-auto grid max-w-xl gap-4 p-6">
        <p role="alert">
          Esta tela não abriu. Você pode mostrar uma mensagem enquanto tenta
          novamente.
        </p>
        <label>
          Minha mensagem
          <textarea className="input-field text-2xl" rows={4} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {[
            "Sim",
            "Não",
            "Pare",
            "Preciso de ajuda",
            "Estou com dor",
            "Quero água",
          ].map((text) => (
            <button
              className="button-secondary"
              key={text}
              onClick={(e) => {
                const field = e.currentTarget
                  .closest("section")
                  ?.querySelector("textarea");
                if (field) field.value = text;
              }}
            >
              {text}
            </button>
          ))}
        </div>
        <button
          className="button-primary"
          onClick={() =>
            this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))
          }
        >
          Tentar abrir novamente
        </button>
      </section>
    );
  }
}
