import { makeRng } from '../core/rng';
import { VEHICLES, type VehicleId } from './vehicles';

/** Adversário fictício. Aptidões de 0 (fraco) a 1 (excelente). */
export interface Rival {
  id: string;
  nome: string;
  num: number;
  skill: number;
  dunas: number;
  pedra: number;
  pista: number;
  nav: number;
  /** Gosto pelo risco: mais rápido, mais erros. */
  risco: number;
  /** Cores do veículo. */
  cor: [string, string];
}

const NOMES = [
  'Tomé Valadares', 'Ilda Montenegro', 'Brás Quintela', 'Yanis Belkadi', 'Oona Lindqvist', 'Rutger Vandael', 'Salomé Arriaga', 'Matteo Brunelli', 'Kenji Morisawa',
  'Duarte Penalva', 'Aicha Benhaddou', 'Piotr Zawadka', 'Lea Hohenfels', 'Nuno Escarpa', 'Cédric Montval', 'Inés Caldevilla', 'Tarek Oussaid', 'Gwen Pritchard',
  'Vasco Lobeira', 'Marit Solheim', 'Bruno Tavarede', 'Hamza Tazarine', 'Zita Falperra', 'Joost Kerkhoven', 'Pilar Olmedo', 'Anselmo Ruivães', 'Radek Horavsky',
  'Celeste Amieiro', 'Idris Ouarzaz', 'Fausto Bellincioni', 'Noémie Castagnac', 'Lourenço Vilarinho', 'Astrid Bergdal', 'Simão Trancoso', 'Rafiq Amellal', 'Clara Weissbach',
  'Baltasar Minde', 'Elio Santacroce', 'Maud Verbruggen', 'Gaspar Outeiro', 'Yuki Hanabara', 'Leandro Souto', 'Siham Tafraout', 'Otto Ruhland', 'Beatriz Carregosa',
  'Milan Dvorecky', 'Afonso Barrocas', 'Karim Zagouri', 'Tessa Oakhurst', 'Rui Castelejo', 'Emeric Vaudreuil', 'Olalla Freixeiro', 'Jonas Ekelund', 'Adil Merzoug',
  'Graça Monfortinho', 'Pavel Strnad', 'Helena Arrábida', 'Diego Navascal', 'Freya Halvorsen', 'Zeca Portelinha', 'Marius Teodorescu', 'Samira Bouzid', 'Isaac Trevelyan',
  'Constança Meirinho', 'Hugo Alcaria', 'Bastien Lacombrade', 'Ewa Krasnicka', 'Mirco Valsesia', 'Telma Sobreiro', 'Younes Akhfenir', 'Sander Hoekema', 'Lina Aguergour',
  'Amadeu Fragoso', 'Rosa Trigueiros', 'Kasper Nyborg', 'Vera Cansado', 'Omar Tissint', 'Edgar Nabais', 'Chiara Montesano', 'Levi Aardema', 'Jacinto Moreira Alva',
  'Nadia Ighrem', 'Filipa Carvalhosa', 'Dario Pescarolo Vento', 'Birgit Sandmark', 'Xavier Monclar', 'Teodoro Azinhal', 'Rania Foumti', 'Corentin Abeillard', 'Alma Riscado',
];
const CORES: [string, string][] = [
  ['#e8e4da', '#1f5f8b'], ['#23313c', '#e0a421'], ['#c7432b', '#f0ead9'], ['#e3b130', '#2a2622'], ['#4c7a3f', '#efe8d4'], ['#d9d6cf', '#8a2b4d'], ['#2f6d73', '#e9dfc4'], ['#ece7dc', '#c26a1c'],
];

export function rivalsFor(cat: VehicleId): Rival[] {
  const k = VEHICLES.findIndex((v) => v.id === cat), rng = makeRng(9100 + k);
  return Array.from({ length: 15 }, (_, i) => ({
    id: `r${i}`,
    nome: NOMES[(k * 15 + i) % NOMES.length],
    num: 100 * (k + 1) + i + 1 + (i >= 6 ? 1 : 0),
    skill: Math.max(0, 1 - i * 0.066 + (rng() - 0.5) * 0.08),
    dunas: rng(), pedra: rng(), pista: rng(), nav: 0.35 + rng() * 0.65, risco: rng(),
    cor: CORES[(i + k * 3) % CORES.length],
  }));
}
