/** Percurso do rali (dados reais) e parâmetros de geração de cada especial. */
export type Biome = 'vale' | 'erg' | 'reg';

export interface StageGen {
  seed: number;
  forma: 'circuito' | 'linha';
  /** Rumo inicial em graus. */
  rumo: number;
  /** Biomas por fração do percurso. Em circuito, o primeiro e o último devem coincidir. */
  biomas: { ate: number; tipo: Biome }[];
  /** Altura das dunas (m). */
  dunas: number;
  /** Fração do percurso onde há aldeias com velocidade controlada. */
  aldeias: { t: number; nome: string }[];
}

export interface StageData {
  id: string;
  nome: string;
  data: string;
  percurso: string;
  especialKm: number;
  totalKm: number;
  terreno: string;
  tipo: 'prologo' | 'etapa' | 'ligacao' | 'descanso';
  maratona?: boolean;
  gen?: StageGen;
}

export const STAGES: StageData[] = [
  { id: 'P', nome: 'Prólogo', data: '9 jan', percurso: 'Loulé/Faro (circular)', especialKm: 29, totalKm: 129, terreno: 'Caminhos estreitos entre árvores, técnico', tipo: 'prologo' },
  { id: '1', nome: 'Etapa 1', data: '10 jan', percurso: 'Loulé/Faro (circular)', especialKm: 100, totalKm: 300, terreno: 'Gravilha, pedra, árvores, passagens de água', tipo: 'etapa' },
  { id: 'L', nome: 'Ligação', data: '11 jan', percurso: 'Ferry para Nador → Bouarfa', especialKm: 0, totalKm: 590, terreno: 'Sem especial', tipo: 'ligacao' },
  { id: '2', nome: 'Etapa 2', data: '12 jan', percurso: 'Bouarfa (circular)', especialKm: 390, totalKm: 490, terreno: 'Planalto do Rekkam, rochoso, pistas quase invisíveis', tipo: 'etapa' },
  { id: '3', nome: 'Etapa 3', data: '13 jan', percurso: 'Bouarfa (circular)', especialKm: 410, totalKm: 490, terreno: 'Planaltos rápidos, depois técnico e pedregoso', tipo: 'etapa' },
  { id: '4', nome: 'Etapa 4', data: '14 jan', percurso: 'Bouarfa → Zagora', especialKm: 490, totalKm: 750, terreno: 'Dunas de Merzouga, erva-camelo, Gara Medouar', tipo: 'etapa' },
  {
    id: '5', nome: 'Etapa 5', data: '15 jan', percurso: 'Zagora (circular)', especialKm: 365, totalKm: 540, terreno: 'Dunas do Erg Chegaga, vale arenoso do Drâa', tipo: 'etapa',
    gen: {
      seed: 5015, forma: 'circuito', rumo: 215, dunas: 15,
      biomas: [{ ate: 0.27, tipo: 'vale' }, { ate: 0.36, tipo: 'reg' }, { ate: 0.64, tipo: 'erg' }, { ate: 0.76, tipo: 'reg' }, { ate: 1, tipo: 'vale' }],
      aldeias: [{ t: 0.16, nome: 'Tagounite' }, { t: 0.84, nome: 'Oulad Driss' }],
    },
  },
  { id: '6', nome: 'Etapa 6', data: '16 jan', percurso: 'Zagora → Agadir', especialKm: 365, totalKm: 760, terreno: 'Dunas do Chegaga, depois pistas tradicionais', tipo: 'etapa' },
  { id: 'D', nome: 'Descanso', data: '17 jan', percurso: 'Agadir', especialKm: 0, totalKm: 0, terreno: 'Reparação completa', tipo: 'descanso' },
  { id: '7', nome: 'Etapa 7', data: '18 jan', percurso: 'Agadir → Smara', especialKm: 500, totalKm: 790, terreno: 'A mais longa: rápida, navegação difícil', tipo: 'etapa' },
  { id: '8', nome: 'Etapa 8', data: '19 jan', percurso: 'Smara → bivouac-refúgio', especialKm: 355, totalKm: 525, terreno: 'Pistas de areia, pequenas dunas, planaltos', tipo: 'etapa', maratona: true },
  { id: '9', nome: 'Etapa 9', data: '20 jan', percurso: 'Bivouac-refúgio → Smara', especialKm: 390, totalKm: 625, terreno: 'Dunas e labirinto de pistas', tipo: 'etapa', maratona: true },
  { id: '10', nome: 'Etapa 10', data: '21 jan', percurso: 'Smara (circular)', especialKm: 470, totalKm: 560, terreno: 'Planaltos, pequenas dunas, oueds, desfiladeiros de areia', tipo: 'etapa' },
  { id: '11', nome: 'Etapa 11', data: '22 jan', percurso: 'Smara → Marraquexe', especialKm: 455, totalKm: 1035, terreno: 'Rápida, pista costeira, 20 km de areia na Plage Blanche', tipo: 'etapa' },
  { id: '12', nome: 'Etapa 12', data: '23 jan', percurso: 'Marraquexe (circular)', especialKm: 22, totalKm: 240, terreno: 'Sprint final curto', tipo: 'etapa' },
];

/** Duração-alvo (s) e comprimento da pista de jogo (m). */
export const targetSeconds = (s: StageData) => (1.5 + s.especialKm / 100) * 60;
export const trackLength = (s: StageData) => targetSeconds(s) * 25;
