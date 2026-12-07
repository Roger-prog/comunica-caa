import { expect, it } from 'vitest';
import { composeSentence, nextWords } from './sentenceLanguage';
import { vocabulary } from '../data/coreVocabulary';
import { CATALOG_PICTOGRAMS, type Pictogram } from '../data/pictograms';
import { DEFAULT_BOARD_SETTINGS as settings } from './patientBoardModel';
const catalog = vocabulary(CATALOG_PICTOGRAMS, settings);
const word = (label: string): Pictogram => catalog.find(x => x.label === label) ?? { id: label, label, category: 'Ações', symbol: '', color: '#fff' };
it.each([
  [['Eu', 'Quero', 'Beber', 'Água'], 'Eu quero beber água'],
  [['Eu', 'Gosto', 'Brincar', 'Bola'], 'Eu gosto de brincar com bola'],
  [['Eu', 'Preciso', 'Ajuda'], 'Eu preciso de ajuda'],
  [['Eu', 'Estou', 'Com dor'], 'Eu estou com dor'],
  [['Eu', 'Vou', 'Escola'], 'Eu vou para a escola'],
  [['Eu', 'Não quero', 'Comer'], 'Eu não quero comer'],
])('composes %j without external services', (labels, result) => {
  expect(composeSentence(labels.map(word), settings).join(' ')).toBe(result);
});
it('preserves explicit speech and custom proper names', () => {
  const thor = { ...word('Cachorro'), source: 'custom' as const, label: 'Thor', spokenText: 'Thor' };
  expect(composeSentence([word('Eu'), word('Gosto'), thor], settings).join(' ')).toBe('Eu gosto de Thor');
  expect(composeSentence([word('Quero')], {...settings, speech: {[word('Quero').id]: 'Me dá'}})).toEqual(['Me dá']);
});
it('suggests actions, honors hidden words, and includes customized category members', () => {
  expect(nextWords([word('Eu')], catalog, settings).map(x => x.label)).toContain('Quero');
  expect(nextWords([word('Quero')], catalog, settings).map(x => x.label)).toContain('Beber');
  const drink = {...word('Água'), id:'custom-drink', label:'Meu suco', source:'custom' as const, categories:['Bebidas']};
  expect(nextWords([word('Beber')], [...catalog,drink], settings)).toContain(drink);
  expect(nextWords([word('Eu')], catalog, {...settings, hidden:[word('Quero').id]}).map(x=>x.label)).not.toContain('Quero');
  expect(nextWords([word('Eu')], catalog, {...settings, contextMode:'off'})).toEqual([]);
});
it('suggests contextual words for Preciso, Estou, Vou, Beber and Comer', () => {
  expect(nextWords([word('Preciso')], catalog, settings).map(x => x.label)).toContain('Ajuda');
  expect(nextWords([word('Estou')], catalog, settings).map(x => x.label)).toContain('Com dor');
  expect(nextWords([word('Vou')], catalog, settings).map(x => x.label)).toContain('Escola');
  expect(nextWords([word('Beber')], catalog, settings).map(x => x.label)).toContain('Água');
  expect(nextWords([word('Comer')], catalog, settings).map(x => x.label)).toEqual(expect.arrayContaining(['Pão', 'Arroz']));
});
