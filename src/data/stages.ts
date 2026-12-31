/** Percurso do rali (dados reais) e parâmetros de geração de cada especial. */
export const BIOMES = ['vale', 'erg', 'reg', 'algarve', 'rekkam', 'planalto', 'dunetas', 'desfiladeiro', 'costa'] as const;
export type Biome = (typeof BIOMES)[number];
export type Region = 'algarve' | 'rekkam' | 'merzouga' | 'chegaga' | 'sahara' | 'marraquexe';

export interface StageGen {
  seed: number;
  forma: 'circuito' | 'linha';
  /** Rumo inicial em graus. */
  rumo: number;
  /** Biomas por fração do percurso. Em circuito, o primeiro e o último devem coincidir. */
  biomas: { ate: number; tipo: Biome }[];
  regiao: Region;
  /** Hora do dia: rumo e altura do sol (graus). */
  sol: [number, number];
  /** Distância média entre cruzamentos (m) e desvio lateral máximo (m). */
  troco?: number;
  curva?: number;
  /** Meia largura da pista (m) e nitidez das marcas no chão (0 a 1). */
  largura?: number;
  marca?: number;
  /** Pistas falsas longas e bem marcadas. */
  falsas?: boolean;
  /** Passagens de água. */
  agua?: boolean;
  /** Formação rochosa em ferradura junto ao percurso. */
  mesa?: number;
  /** Tempestade de areia, em fração do percurso. */
  tempestade?: [number, number];
  /** Tempo do piloto de referência num Ultimate (s), medido pelo teste do piloto automático. */
  ref: number;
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
  { id: 'P', nome: 'Prólogo', data: '9 jan', percurso: 'Loulé/Faro (circular)', especialKm: 29, totalKm: 129, terreno: 'Caminhos estreitos entre árvores, técnico', tipo: 'prologo',
    gen: { seed: 5001, regiao: 'algarve', sol: [105, 34], forma: 'circuito', rumo: 40, dunas: 0, troco: 120, curva: 42, largura: 3.1, biomas: [{ ate: 1, tipo: 'algarve' }], aldeias: [], ref: 143 } },
  { id: '1', nome: 'Etapa 1', data: '10 jan', percurso: 'Loulé/Faro (circular)', especialKm: 100, totalKm: 300, terreno: 'Gravilha, pedra, árvores, passagens de água', tipo: 'etapa',
    gen: { seed: 5011, regiao: 'algarve', sol: [130, 38], forma: 'circuito', rumo: 330, dunas: 0, troco: 215, curva: 80, largura: 3.8, agua: true, biomas: [{ ate: 1, tipo: 'algarve' }], aldeias: [{ t: 0.55, nome: 'Salir' }], ref: 182 } },
  { id: 'L', nome: 'Ligação', data: '11 jan', percurso: 'Ferry para Nador → Bouarfa', especialKm: 0, totalKm: 590, terreno: 'Sem especial', tipo: 'ligacao' },
  { id: '2', nome: 'Etapa 2', data: '12 jan', percurso: 'Bouarfa (circular)', especialKm: 390, totalKm: 490, terreno: 'Planalto do Rekkam, rochoso, pistas quase invisíveis', tipo: 'etapa',
    gen: { seed: 5012, regiao: 'rekkam', sol: [115, 27], forma: 'circuito', rumo: 250, dunas: 0, troco: 400, marca: 0.32, falsas: true, biomas: [{ ate: 0.4, tipo: 'rekkam' }, { ate: 0.62, tipo: 'planalto' }, { ate: 1, tipo: 'rekkam' }], aldeias: [{ t: 0.5, nome: 'Tendrara' }], ref: 362 } },
  { id: '3', nome: 'Etapa 3', data: '13 jan', percurso: 'Bouarfa (circular)', especialKm: 410, totalKm: 490, terreno: 'Planaltos rápidos, depois técnico e pedregoso', tipo: 'etapa',
    gen: { seed: 5013, regiao: 'rekkam', sol: [140, 36], forma: 'circuito', rumo: 160, dunas: 0, troco: 430, marca: 0.6, biomas: [{ ate: 0.5, tipo: 'planalto' }, { ate: 1, tipo: 'rekkam' }], aldeias: [{ t: 0.3, nome: 'Mengoub' }], ref: 360 } },
  { id: '4', nome: 'Etapa 4', data: '14 jan', percurso: 'Bouarfa → Zagora', especialKm: 490, totalKm: 750, terreno: 'Dunas de Merzouga, erva-camelo, Gara Medouar', tipo: 'etapa',
    gen: { seed: 5014, regiao: 'merzouga', sol: [225, 30], forma: 'linha', rumo: 235, dunas: 18, troco: 420, mesa: 0.72, biomas: [{ ate: 0.22, tipo: 'reg' }, { ate: 0.48, tipo: 'erg' }, { ate: 0.66, tipo: 'vale' }, { ate: 1, tipo: 'reg' }], aldeias: [{ t: 0.55, nome: 'Rissani' }], ref: 407 } },
  {
    id: '5', nome: 'Etapa 5', data: '15 jan', percurso: 'Zagora (circular)', especialKm: 365, totalKm: 540, terreno: 'Dunas do Erg Chegaga, vale arenoso do Drâa', tipo: 'etapa',
    gen: { seed: 5015, regiao: 'chegaga', sol: [128, 31], forma: 'circuito', rumo: 215, dunas: 15,
      biomas: [{ ate: 0.27, tipo: 'vale' }, { ate: 0.36, tipo: 'reg' }, { ate: 0.64, tipo: 'erg' }, { ate: 0.76, tipo: 'reg' }, { ate: 1, tipo: 'vale' }],
      aldeias: [{ t: 0.16, nome: 'Tagounite' }, { t: 0.84, nome: 'Oulad Driss' }], ref: 343 },
  },
  { id: '6', nome: 'Etapa 6', data: '16 jan', percurso: 'Zagora → Agadir', especialKm: 365, totalKm: 760, terreno: 'Dunas do Chegaga, depois pistas tradicionais', tipo: 'etapa',
    gen: { seed: 5016, regiao: 'chegaga', sol: [240, 24], forma: 'linha', rumo: 285, dunas: 16, troco: 390, tempestade: [0.12, 0.42], biomas: [{ ate: 0.4, tipo: 'erg' }, { ate: 0.58, tipo: 'vale' }, { ate: 1, tipo: 'planalto' }], aldeias: [{ t: 0.75, nome: 'Foum Zguid' }], ref: 332 } },
  { id: 'D', nome: 'Descanso', data: '17 jan', percurso: 'Agadir', especialKm: 0, totalKm: 0, terreno: 'Reparação completa', tipo: 'descanso' },
  { id: '7', nome: 'Etapa 7', data: '18 jan', percurso: 'Agadir → Smara', especialKm: 500, totalKm: 790, terreno: 'A mais longa: rápida, navegação difícil', tipo: 'etapa',
    gen: { seed: 5017, regiao: 'sahara', sol: [150, 42], forma: 'linha', rumo: 205, dunas: 0, troco: 520, curva: 150, marca: 0.6, falsas: true, biomas: [{ ate: 0.3, tipo: 'reg' }, { ate: 0.55, tipo: 'planalto' }, { ate: 0.7, tipo: 'vale' }, { ate: 1, tipo: 'planalto' }], aldeias: [{ t: 0.35, nome: 'Assa' }], ref: 408 } },
  { id: '8', nome: 'Etapa 8', data: '19 jan', percurso: 'Smara → bivouac-refúgio', especialKm: 355, totalKm: 525, terreno: 'Pistas de areia, pequenas dunas, planaltos', tipo: 'etapa', maratona: true,
    gen: { seed: 5018, regiao: 'sahara', sol: [235, 28], forma: 'linha', rumo: 80, dunas: 6, troco: 410, biomas: [{ ate: 0.3, tipo: 'vale' }, { ate: 0.55, tipo: 'dunetas' }, { ate: 1, tipo: 'planalto' }], aldeias: [], ref: 318 } },
  { id: '9', nome: 'Etapa 9', data: '20 jan', percurso: 'Bivouac-refúgio → Smara', especialKm: 390, totalKm: 625, terreno: 'Dunas e labirinto de pistas', tipo: 'etapa', maratona: true,
    gen: { seed: 5019, regiao: 'sahara', sol: [110, 22], forma: 'linha', rumo: 260, dunas: 13, troco: 350, falsas: true, tempestade: [0.5, 0.75], biomas: [{ ate: 0.25, tipo: 'planalto' }, { ate: 0.48, tipo: 'erg' }, { ate: 0.7, tipo: 'vale' }, { ate: 0.85, tipo: 'dunetas' }, { ate: 1, tipo: 'vale' }], aldeias: [{ t: 0.93, nome: 'Smara' }], ref: 357 } },
  { id: '10', nome: 'Etapa 10', data: '21 jan', percurso: 'Smara (circular)', especialKm: 470, totalKm: 560, terreno: 'Planaltos, pequenas dunas, oueds, desfiladeiros de areia', tipo: 'etapa',
    gen: { seed: 5020, regiao: 'sahara', sol: [170, 46], forma: 'circuito', rumo: 10, dunas: 6, troco: 430, biomas: [{ ate: 0.22, tipo: 'planalto' }, { ate: 0.4, tipo: 'dunetas' }, { ate: 0.58, tipo: 'vale' }, { ate: 0.78, tipo: 'desfiladeiro' }, { ate: 1, tipo: 'planalto' }], aldeias: [], ref: 380 } },
  { id: '11', nome: 'Etapa 11', data: '22 jan', percurso: 'Smara → Marraquexe', especialKm: 455, totalKm: 1035, terreno: 'Rápida, pista costeira, 20 km de areia na Plage Blanche', tipo: 'etapa',
    gen: { seed: 5021, regiao: 'sahara', sol: [250, 20], forma: 'linha', rumo: 25, dunas: 0, troco: 520, curva: 95, biomas: [{ ate: 0.3, tipo: 'planalto' }, { ate: 0.66, tipo: 'costa' }, { ate: 1, tipo: 'reg' }], aldeias: [{ t: 0.85, nome: 'Guelmim' }], ref: 357 } },
  { id: '12', nome: 'Etapa 12', data: '23 jan', percurso: 'Marraquexe (circular)', especialKm: 22, totalKm: 240, terreno: 'Sprint final curto', tipo: 'etapa',
    gen: { seed: 5022, regiao: 'marraquexe', sol: [120, 30], forma: 'circuito', rumo: 60, dunas: 0, troco: 200, curva: 75, biomas: [{ ate: 1, tipo: 'reg' }], aldeias: [], ref: 133 } },
];

/** Duração-alvo (s) e comprimento da pista de jogo (m). */
export const targetSeconds = (s: StageData) => (1.5 + s.especialKm / 100) * 60;
export const trackLength = (s: StageData) => targetSeconds(s) * 25;
