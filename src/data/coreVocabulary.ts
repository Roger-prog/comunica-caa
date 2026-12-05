import {
  CATALOG_PICTOGRAMS,
  DEFAULT_HOME_SYMBOL_IDS,
  normalizeVocabularyText as fold,
  toCategoryId as slug,
  type Pictogram,
} from "./pictograms";
import type { BoardSettings } from "../lib/patientBoardModel";

const words = (list: string) => list.split("|");
const grammar = {
  Pessoas: words("Eu|Você|Ele|Ela|Nós|Vocês|Meu|Minha|Seu|Sua"),
  Ações: words(
    "Quero|Gosto|Preciso|Posso|Tenho|Estou|Fazer|Ir|Vir|Brincar|Comer|Beber|Dormir|Falar|Ouvir|Ver|Sentir|Ajudar|Esperar|Parar|Terminar",
  ),
  Perguntas: words("Quem|O quê|Onde|Quando|Como|Por quê|Quanto"),
  Conectivos: words(
    "Sim|Não|Talvez|Mais|Menos|Muito|Pouco|Tudo|Nada|Outro|E|Mas|Porque|Com|Sem|Para|Depois",
  ),
  Descritores: words(
    "Grande|Pequeno|Bonito|Bom|Ruim|Quente|Frio|Fácil|Difícil|Rápido|Devagar|Feliz|Triste|Bravo|Assustado|Cansado|Preocupado|Animado|Com dor|Com fome|Com sede",
  ),
};
export const tones = {
  Pessoas: "#ffe39b",
  Ações: "#b9e8cb",
  Perguntas: "#badcff",
  Conectivos: "#ffd1a5",
  Descritores: "#dfccff",
  Substantivos: "#f8c8de",
};
const classes = new Map(
  Object.entries(grammar).flatMap(([key, labels]) =>
    labels.map((label) => [fold(label), key as keyof typeof tones] as const),
  ),
);
export function grammarClass(item: Pictogram): keyof typeof tones {
  return (
    classes.get(fold(item.label)) ??
    (item.category.startsWith("Verbos")
      ? "Ações"
      : ["Pessoas", "Família", "Pronomes", "Pessoas e Famílias"].includes(
            item.category,
          )
        ? "Pessoas"
        : ["Sentimentos", "Descrição"].includes(item.category)
          ? "Descritores"
          : "Substantivos")
  );
}

const groups: Record<string, string> = {
  Bebidas: "Água|Suco|Leite|Chá|Água de coco|Outras bebidas|Café|Vitamina",
  Alimentação:
    "Comer|Beber|Pão|Arroz|Feijão|Ovo|Macarrão|Carne|Frango|Queijo|Iogurte",
  Frutas: "Banana|Maçã|Uva|Manga|Melancia",
  Legumes: "Cenoura|Batata|Abóbora|Tomate",
  Refeições: "Café da manhã|Almoço|Lanche|Jantar",
  Brinquedos: "Bola|Boneca|Carrinho|Blocos",
  Jogos: "Cartas|Dominó|Quebra-cabeça|Videogame",
  Família: "Mãe|Pai|Família|Irmão/Irmã|Vovó/Vovô",
  Escola: "Escola|Professor|Sala de aula|Caderno|Lápis",
  Casa: "Casa|Sala|Cozinha|Quarto|Banheiro",
  Lugares: "Escola|Banheiro|Hospital|Outros destinos",
  Transportes: "Carro|Ônibus|Bicicleta|Trem",
  Emoções: "Feliz|Triste|Bravo|Assustado|Preocupado|Animado|Medo|Calmo",
  "Sensações físicas": "Com dor|Com fome|Com sede|Quente|Frio|Cansado",
  Estados: "Cansado|Calmo|Bem|Animado",
  Higiene: "Banheiro|Banho|Escovar os dentes|Lavar as mãos",
  Saúde: "Hospital|Médico|Dor|Medicamento|Consulta|Febre",
  Roupas: "Camiseta|Calça|Vestido|Sapato",
  Natureza: "Árvore|Flor|Sol|Chuva|Praia",
  Esportes: "Futebol|Natação|Vôlei|Correr",
  Música: "Música|Cantar|Dançar|Violão|Ouvir",
  Números: "Zero|Um|Dois|Três|Quatro|Cinco|Seis|Sete|Oito|Nove|Dez",
  Formas: "Círculo|Quadrado|Triângulo",
  Tempo: "Hoje|Ontem|Amanhã|Agora|Depois|Antes",
  Rotina: "Acordar|Comer|Banho|Escola|Dormir",
  "Segurança pessoal":
    "Pare|Socorro|Não toque em mim|Não me sinto seguro|Quero sair|Preciso de ajuda",
  "Objetos pessoais": "Celular|Mochila|Óculos|Chave",
  Ajuda: "Ajuda|Preciso de ajuda|Socorro|Pode repetir?",
  Descanso: "Descansar|Pausa|Dormir",
  "Cuidados pessoais": "Banho|Banheiro|Trocar de roupa",
  "Outras bebidas": "Café|Vitamina|Refrigerante",
  "Outros destinos": "Praia|Jardim|Mercado|Rua",
  Conversar:
    "Eu acho|Ontem eu fui|Aconteceu|Gostei|Não gostei|Prefiro|Não quero|Quero escolher|E você?",
};
groups.Alimentos = [
  groups.Alimentação,
  groups.Frutas,
  groups.Legumes,
  groups.Refeições,
].join("|");
groups.Alimentação = groups.Alimentos;
export const contexts: Record<string, string[]> = {
  quero: words(
    "Bebidas|Alimentos|Brinquedos|Ações|Pessoas|Lugares|Atividades|Objetos pessoais",
  ),
  gosto: words(
    "Alimentos|Animais|Brinquedos|Pessoas|Atividades|Música|Esportes",
  ),
  preciso: words("Ajuda|Higiene|Alimentação|Saúde|Descanso|Cuidados pessoais"),
  estou: words("Emoções|Sensações físicas|Estados|Lugares"),
  ir: ["Lugares"],
  brincar: words("Brinquedos|Jogos|Pessoas|Atividades|Lugares"),
  comer: ["Alimentos"],
  beber: ["Bebidas"],
};
const aliases: Record<string, string[]> = {
  água: ["água potável", "aguinha"],
  banheiro: ["toalete", "xixi", "sanitário"],
  cachorro: ["cão", "cachorrinho"],
  ajuda: ["socorro", "auxílio"],
  ônibus: ["busão", "coletivo"],
  brincar: ["brincadeira"],
  médico: ["doutor"],
  suco: ["sumo"],
};
const forms: Record<string, string> = {
  Quero: "querer",
  Gosto: "gostar",
  Preciso: "precisar",
};
const byLabel = new Map<string, Pictogram>();
for (const item of CATALOG_PICTOGRAMS)
  if (!byLabel.has(item.label)) byLabel.set(item.label, item);
byLabel.set("O quê", byLabel.get("O que")!);
const memberships = new Map<string, Set<string>>();
for (const [group, labels] of Object.entries({
  ...grammar,
  ...Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, words(v)])),
})) {
  for (const label of labels) {
    const id = byLabel.get(label)?.id ?? "core-" + slug(label);
    if (!byLabel.has(label))
      byLabel.set(label, {
        id,
        label,
        category: group,
        color: "#fff",
        symbol: "",
        source: "text",
        reviewStatus: "pending",
      });
    if (!memberships.has(id)) memberships.set(id, new Set());
    memberships.get(id)!.add(group);
  }
}
const first = words(
  "Eu|Quero|Gosto|Preciso|Você|Estou|Mais|Ajuda|Sim|Não|Água|Parar",
);
export const coreIds = [
  ...new Set(
    [...first, ...Object.values(grammar).flat()].map(
      (label) => byLabel.get(label)!.id,
    ),
  ),
];
export function homeIdsFor(settings: BoardSettings) {
  return (
    settings.homeSymbols ??
    (settings.coreHome ? coreIds : DEFAULT_HOME_SYMBOL_IDS)
  );
}
const originalContexts = new Map(
  Array.from(
    byLabel,
    ([label, item]) => [item.id, contexts[slug(label)]] as const,
  ),
);
for (const [label, id] of Object.entries(forms))
  originalContexts.set(id, contexts[slug(label)]);
export function destinations(item: Pictogram, settings: BoardSettings) {
  return (
    settings.contexts[item.id] ??
    originalContexts.get(item.id) ??
    contexts[slug(item.label)] ??
    []
  );
}
export function vocabulary(
  base: readonly Pictogram[],
  settings: BoardSettings,
): Pictogram[] {
  const source = new Map(base.map((item) => [item.id, item]));
  const extra = source.has("querer")
    ? [...new Set(byLabel.values())].filter(
        (item) => item.id.startsWith("core-") && !source.has(item.id),
      )
    : [];
  return [...base, ...extra].map((item) => {
    const art = source.get(forms[item.label]);
    const label =
      settings.labels[item.id] ||
      (item.label === "O que" ? "O quê" : item.label);
    const categories = [
      ...new Set([
        ...(item.categories ?? [item.category]),
        ...(memberships.get(item.id) ?? []),
        ...(settings.memberships[item.id] ?? []),
      ]),
    ];
    const terms = aliases[item.label.toLocaleLowerCase("pt-BR")] ?? [];
    return {
      ...item,
      label,
      categories,
      spokenText: settings.speech[item.id] || item.spokenText,
      ...(art && { imageUrl: art.imageUrl, arasaacId: art.arasaacId }),
      relatedTerms: [
        ...(item.relatedTerms ?? []),
        ...terms,
        ...(label !== item.label ? [item.label] : []),
      ],
      privateSpeech:
        item.privateSpeech ||
        !!settings.speech[item.id] ||
        item.id.startsWith("core-"),
    };
  });
}
export function categoryWords(
  catalog: readonly Pictogram[],
  category: string,
  settings: BoardSettings,
) {
  const matching = catalog.filter(
    (item) => item.category === category || item.categories?.includes(category),
  );
  const order = settings.symbolOrder[slug(category)] ?? [];
  const defaults =
    category === "Lugares"
      ? words("Casa|Escola|Banheiro|Parque|Hospital|Outros destinos")
      : words(groups[category] ?? "");
  const rank = (item: Pictogram) =>
    order.includes(item.id)
      ? order.indexOf(item.id)
      : order.length +
        (defaults.includes(item.label)
          ? defaults.indexOf(item.label)
          : defaults.length);
  return matching.sort((a, b) => rank(a) - rank(b));
}
