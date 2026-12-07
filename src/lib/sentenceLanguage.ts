import { getPictogramSpeech, normalizeVocabularyText as fold, type Pictogram } from '../data/pictograms';
import { destinations, categoryWords } from '../data/coreVocabulary';
import type { BoardSettings } from './patientBoardModel';

const actions: Record<string, string[]> = {
  eu: ['Quero', 'Gosto', 'Preciso', 'Estou', 'Tenho', 'Vou'],
  quero: ['Comer', 'Beber', 'Brincar', 'Dormir', 'Ir', 'Conversar', 'Descansar'],
  'nao quero': ['Comer', 'Beber', 'Brincar', 'Dormir', 'Ir', 'Conversar', 'Descansar'],
  'não quero': ['Comer', 'Beber', 'Brincar', 'Dormir', 'Ir', 'Conversar', 'Descansar'],
  preciso: ['Ajuda', 'Hospital', 'Banheiro', 'Água', 'Comer', 'Descansar'],
  estou: ['Feliz', 'Triste', 'Bravo', 'Cansado', 'Com dor', 'Com fome', 'Com sede', 'Calmo'],
  vou: ['Escola', 'Casa', 'Banheiro', 'Hospital', 'Praia', 'Mercado', 'Brincar', 'Comer'],
  beber: ['Água', 'Suco', 'Leite', 'Café', 'Vitamina', 'Água de coco'],
  comer: ['Pão', 'Arroz', 'Feijão', 'Macarrão', 'Frango', 'Queijo', 'Iogurte', 'Banana', 'Maçã'],
  gosto: ['Comer', 'Brincar', 'Ouvir', 'Assistir'],
};

/** Suggestions never reorder the main vocabulary or insert category names. */
export function nextWords(sentence: readonly Pictogram[], catalog: readonly Pictogram[], settings: BoardSettings): Pictogram[] {
  const last = sentence.at(-1);
  if (!last || settings.contextMode === 'off') return [];
  const labels = actions[fold(last.label)] ?? [];
  const groups = destinations(last, settings);
  const preferred = labels.flatMap(label => catalog.filter(item => fold(item.label) === fold(label)));
  const candidates = groups.flatMap(group => categoryWords(catalog, group, settings));
  const seen = new Set<string>();
  return [...preferred, ...candidates].filter(item => {
    if (seen.has(item.id) || item.hidden || settings.hidden.includes(item.id)) return false;
    seen.add(item.id); return true;
  }).slice(0, 12);
}

/** Conservative Portuguese rules; explicit speech and custom names remain verbatim. */
export function composeSentence(sentence: readonly Pictogram[], settings: BoardSettings): string[] {
  return sentence.map((item, index) => {
    const explicit = settings.speech[item.id] || (item.spokenText !== item.label ? item.spokenText : undefined);
    let text = explicit || getPictogramSpeech(item);
    const previous = fold(sentence[index - 1]?.label ?? '');
    const current = fold(item.label);
    if (index && !explicit && item.source !== 'custom' && !item.id.startsWith('phrase-')) text = text.toLocaleLowerCase('pt-BR');
    if (explicit && settings.speech[item.id]) return text;
    if ((previous === 'gosto' || previous === 'preciso') && !/^(de |do |da )/i.test(text)) text = 'de ' + text;
    if (previous === 'brincar' && (item.categories?.includes('Brinquedos') || ['bola', 'boneca', 'carrinho'].includes(current))) text = 'com ' + text;
    if (['vou', 'ir'].includes(previous)) {
      if (current === 'escola') text = 'para a ' + text;
      else if (current === 'casa') text = 'para ' + text;
      else if (item.categories?.includes('Lugares')) text = 'para ' + text;
    }
    if (previous === 'estou' && current === 'dor') text = 'com ' + text;
    return text;
  });
}
