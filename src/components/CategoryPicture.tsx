import { ArasaacImage } from "./ArasaacPicker";
import { CATALOG_PICTOGRAMS, digoArtFor, toCategoryId, type Pictogram } from "../data/pictograms";
import manifest from "../data/digo-pictograms.json";

// Prefer familiar Digo illustrations for the same concepts that are available in the board.
// Explicit patient-specific ARASAAC selections still take precedence.
const representatives: Record<string, string> = {
  necessidades: "agua", "verbos-de-acao": "digo-acoes", lugares: "casa",
  sentimentos: "feliz", descricao: "digo-descricao", atividades: "brincar",
  pessoas: "digo-pessoas", conversar: "dizer", "palavras-sociais": "ola",
  "apontar-e-quantidade": "mais", pronomes: "eu", "palavras-de-perguntas": "digo-perguntas",
  "verbos-ajudantes": "digo-seja", "pessoas-e-familias": "familia",
  objetos: "bola", "partes-do-corpo": "mao", animais: "gato", cores: "azul",
  "igual-diferentes-e-junto": "igual", "lugar-e-posicao": "em-cima", conectores: "e",
  "numeros-ordem-e-fases": "dois", "tempo-e-modo": "digo-tempo",
  sintomas: "dor", intensidade: "dor-forte", "tempo-dos-sintomas": "hoje",
  atendimento: "medico", "comunicacao-durante-a-consulta": "dizer",
  bebidas: "agua", "outras-bebidas": "cafe", alimentos: "comer", alimentacao: "comer",
  frutas: "maca", legumes: "cenoura", refeicoes: "almoco", brinquedos: "bola",
  jogos: "quebra-cabeca", musica: "musica", familia: "familia", escola: "escola",
  casa: "casa", transportes: "carro", emocoes: "feliz", "sensacoes-fisicas": "dor",
  estados: "calmo", higiene: "banho", saude: "medico", roupas: "camiseta", natureza: "arvore",
  esportes: "futebol", numeros: "dois", formas: "triangulo", tempo: "digo-tempo",
  rotina: "agora", "seguranca-pessoal": "parar", "objetos-pessoais": "mochila",
  ajuda: "ajuda", descanso: "dormir", "cuidados-pessoais": "banho",
  "outros-destinos": "parque", acoes: "digo-acoes", perguntas: "digo-perguntas",
  descritores: "digo-descricao",
};
const homeArt = new Map(manifest.map(item => [item.id, item.imageUrl]));
const defaultArt = "/pictograms/digo-controls/categorias.webp";
const localArt = (item?: Pictogram) => /^\/(pictograms|mascotes)\//.test(item?.imageUrl ?? "") ? item!.imageUrl : undefined;

export function categoryArtUrl(categoryId: string, catalog: readonly Pictogram[] = CATALOG_PICTOGRAMS) {
  const id = representatives[categoryId];
  const preferred = id ? homeArt.get(id) ?? localArt(CATALOG_PICTOGRAMS.find(item => item.id === id)) ?? digoArtFor(id) ?? digoArtFor("core-" + id) : undefined;
  const representative = catalog.find(item => localArt(item) && (item.categories ?? [item.category]).some(label => toCategoryId(label) === categoryId));
  return preferred ?? localArt(representative) ?? defaultArt;
}

export function CategoryPicture({ categoryId, override, catalog = CATALOG_PICTOGRAMS }: { categoryId: string; override?: number; catalog?: readonly Pictogram[] }) {
  const art = <img src={categoryArtUrl(categoryId, catalog)} alt="" className="size-full object-contain" decoding="async" />;
  return <span aria-hidden="true" className="category-picture flex size-16 max-w-full shrink-0 items-center justify-center overflow-hidden rounded-xl">
    {override ? <ArasaacImage id={override} alt="" className="size-full object-contain" fallback={art} /> : art}
  </span>;
}
