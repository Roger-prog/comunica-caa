/**
 * Pictogramas próprios dos botões de controle da prancha (Opa!, páginas, Categorias).
 * Figuras próprias e locais: não dependem de nenhum catálogo externo.
 */
const common = { viewBox: "0 0 64 64", "aria-hidden": true, focusable: false } as const;

/** Mascote "Ops", fornecido pela equipe, para desfazer a última escolha. */
export function OopsPictogram({ className }: { className?: string }) {
  return <img src="/mascotes/ops.webp" alt="" aria-hidden="true" draggable={false} className={className} />;
}

/** Página com seta: "próxima página" (e, espelhado, "página anterior"). */
export function PagePictogram({ className, direction = "next" }: { className?: string; direction?: "next" | "previous" }) {
  return (
    <svg {...common} className={className} style={direction === "previous" ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M8 6 h30 l12 12 v40 a2 2 0 0 1 -2 2 h-40 a2 2 0 0 1 -2 -2 v-50 a2 2 0 0 1 2 -2z"
        fill="#fff" stroke="#2b2a33" strokeWidth="3" strokeLinejoin="round" />
      <path d="M38 6 v12 h12" fill="#e7f0fb" stroke="#2b2a33" strokeWidth="3" strokeLinejoin="round" />
      <path d="M14 28 h20 M14 36 h14" stroke="#adb5bd" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="44" cy="46" r="13" fill="#2f80d8" stroke="#2b2a33" strokeWidth="3" />
      <path d="M38 46 h12 m-5 -6 l6 6 l-6 6" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Pasta com quadradinhos coloridos: "categorias". */
export function CategoriesPictogram({ className }: { className?: string }) {
  return (
    <svg {...common} className={className}>
      <path d="M4 16 a4 4 0 0 1 4 -4 h16 l6 7 h26 a4 4 0 0 1 4 4 v28 a4 4 0 0 1 -4 4 h-48 a4 4 0 0 1 -4 -4z"
        fill="#ffd43b" stroke="#2b2a33" strokeWidth="3" strokeLinejoin="round" />
      <rect x="14" y="27" width="15" height="12" rx="3" fill="#e03131" stroke="#2b2a33" strokeWidth="2.5" />
      <rect x="33" y="27" width="15" height="12" rx="3" fill="#2f9e44" stroke="#2b2a33" strokeWidth="2.5" />
      <rect x="14" y="42" width="15" height="10" rx="3" fill="#2f80d8" stroke="#2b2a33" strokeWidth="2.5" />
      <rect x="33" y="42" width="15" height="10" rx="3" fill="#8b57c6" stroke="#2b2a33" strokeWidth="2.5" />
    </svg>
  );
}
