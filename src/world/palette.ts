import * as THREE from 'three';
import type { Region, StageData } from '../data/stages';
import type { TreeKind } from './terrain';

/** Cores e luz de uma região. */
export interface Palette {
  ground: string[]; // pela ordem das superfícies
  groundAlt: string[];
  mark: string;
  slope: string;
  dust: string;
  /** Rumo e altura do sol em graus. */
  sunAzimuth: number;
  sunElevation: number;
  grass: string;
  bush: string;
  stone: string;
  /** Nuvens (0 a 1) e altura das montanhas ao longe (0 a 1). */
  clouds: number;
  peaks: number;
  /** Nuvens baixas e carregadas, 0 a 1. */
  heavy: number;
  /** Erva seca que fecha o chão, 0 a 1, e a sua cor. Só onde a há mesmo: barrocal algarvio, estepe de alfa do Rekkam, planície do Haouz. */
  meadow: number;
  meadowTint: string;
  /** Poeira no ar (1 = dia normal de deserto) e alcance da vista em metros. */
  dustiness: number;
  visibility: number;
  /** As cinco camadas de chão, por número de `texturas/cor*.ktx2`: gravilha, pedra, areia dura, areia fina, pista. */
  layers: number[];
  /** Cor própria de uma camada (por exemplo, erva seca no Algarve); o resto usa a cor do chão. */
  layerTint?: { layer: number; color: string; amount: number };
  /** Estratos da rocha nas encostas, 0 a 1. */
  strata: number;
  /** Claridade pretendida da imagem (1 = normal) e calor da revelação, 0 a 1. */
  light?: number;
  warm?: number;
  /** Neve nas montanhas ao longe, só para sul, onde está o Alto Atlas. */
  snow?: boolean;
  flora: Flora;
}

/** Vegetação e pedra solta de uma região: quantas plantas por célula de 32 m. */
export interface Flora {
  tree: TreeKind | null;
  esteva: number;
  moita: number;
  moitaTint: string;
  /** Multiplicadores da erva, dos matos secos e das pedras. */
  grass: number;
  dry: number;
  stones: number;
}

export const TRAINING_PALETTE: Palette = {
  ground: ['#a98562', '#8a7b6d', '#cf9a5c', '#dd9148', '#d98742', '#5d7f82'],
  groundAlt: ['#8f7156', '#6f635a', '#c08a50', '#e6a45c', '#cc7434', '#5d7f82'],
  mark: '#d3b48b',
  slope: '#6e5747',
  dust: '#dcb98c',
  sunAzimuth: 245,
  sunElevation: 24,
  grass: '#b5a86f',
  bush: '#8b8f62',
  stone: '#a08d7c',
  clouds: 0.35,
  heavy: 0.3,
  meadow: 0,
  meadowTint: '#c9a468',
  peaks: 0.5,
  dustiness: 1,
  visibility: 5200,
  layers: [0, 1, 2, 3, 4],
  strata: 0.5,
  flora: { tree: null, esteva: 0, moita: 0.3, moitaTint: '#b9ae86', grass: 1, dry: 1, stones: 1 },
};

const T = TRAINING_PALETTE;
/** Uma paleta por região; o rumo e a altura do sol vêm da etapa. */
export const REGIONS: Record<Region, Palette> = {
  // barro vermelho, erva seca do inverno, sobreiros e estevas
  algarve: {
    ...T, ground: ['#895b47', '#8e7a64', '#98664a', '#a06f51', '#a06f51', '#7f5e44'], groundAlt: ['#774a39', '#78654e', '#845d44', '#8e6347', '#8e6347', '#6c523a'],
    mark: '#a9775a', slope: '#704836',
    dust: '#b88f73', grass: '#9a9148', bush: '#4d6a2e', stone: '#a79a85', clouds: 0.75, peaks: 0.5, heavy: 0.72, meadow: 0.95, meadowTint: '#ab9a66', dustiness: 0.35, visibility: 9000,
    layers: [5, 1, 10, 3, 8], layerTint: { layer: 2, color: '#77734a', amount: 0.85 }, strata: 0.15,
    flora: { tree: 'sobreiro', esteva: 9, moita: 4, moitaTint: '#a9b07c', grass: 2.4, dry: 0.5, stones: 0.6 },
  },
  // planalto de pedra escura, quase sem areia
  rekkam: {
    ...T, ground: ['#6f675d', '#4f4a46', '#8f8370', '#a3937a', '#a3937a', '#4d463f'], groundAlt: ['#5c554d', '#3f3b39', '#7d7263', '#918269', '#918269', '#443e39'],
    mark: '#a2927b', slope: '#4b4542',
    dust: '#b3a48d', grass: '#a59a62', bush: '#6a6c48', stone: '#5c5651', clouds: 0.6, peaks: 0.85, heavy: 0.68, light: 0.9, warm: 0.7, meadow: 0.6, meadowTint: '#b8a67c', dustiness: 0.5, visibility: 8000,
    layers: [6, 7, 2, 3, 0], strata: 0.45,
    flora: { tree: null, esteva: 0, moita: 1.2, moitaTint: '#a8a283', grass: 1.5, dry: 1, stones: 2.2 },
  },
  // dunas alaranjadas sobre o reg negro
  merzouga: {
    ...T, ground: ['#6e5949', '#4c433e', '#c28a5b', '#d9965a', '#d68c50', '#5c4a3c'], groundAlt: ['#5a4a3f', '#3c3633', '#af7a4f', '#e2a66c', '#c0774a', '#4e3e33'],
    mark: '#bd9066', slope: '#6b4b3c', dust: '#d9a26c', grass: '#9b8f4a', bush: '#6f7038', stone: '#4c413b', clouds: 0.3, peaks: 0.55, heavy: 0.3, warm: 0.55, meadow: 0.08, meadowTint: '#c9a25c',
    layers: [6, 1, 2, 3, 4], strata: 0.9,
    flora: { tree: 'acacia', esteva: 0, moita: 0.5, moitaTint: '#b3a877', grass: 1, dry: 1, stones: 1.5 },
  },
  // vale do Drâa e Erg Chegaga: bege rosado, serras castanhas
  chegaga: {
    ...T, ground: ['#8d7a66', '#6d6056', '#b3926d', '#c09a70', '#c29a6e', '#5f4f41'], groundAlt: ['#7b6a5a', '#574d45', '#a38465', '#cba67c', '#b48a60', '#54463a'],
    mark: '#b89c7a', slope: '#6b594a', dust: '#c9ab86', grass: '#a3966a', stone: '#8d7a68', clouds: 0.4, peaks: 0.8, heavy: 0.42, warm: 0.7, meadow: 0.16, meadowTint: '#c7a468', dustiness: 0.9, visibility: 6000,
    strata: 0.7,
    flora: { tree: 'acacia', esteva: 0, moita: 0.5, moitaTint: '#b6ab84', grass: 1, dry: 1, stones: 1 },
  },
  // hamada clara até ao mar, com neblina do Atlântico
  sahara: {
    ...T, ground: ['#b9a88a', '#968672', '#dcc79c', '#e6d1a4', '#e4c793', '#cdb88e'], groundAlt: ['#a29277', '#82745f', '#cfb88a', '#eddcb4', '#d6b47e', '#c2ab80'],
    mark: '#eadbb8', slope: '#8d7a60',
    dust: '#e6d6b2', grass: '#a09a58', bush: '#7c8050', stone: '#9b8b74', clouds: 0.5, peaks: 0, heavy: 0.5, light: 1.2, warm: 0.4, meadow: 0.2, meadowTint: '#c8b384', dustiness: 0.8, visibility: 4200,
    layers: [0, 1, 9, 3, 4], strata: 0.35,
    flora: { tree: 'acacia', esteva: 0, moita: 1.6, moitaTint: '#b7b894', grass: 0.9, dry: 0.8, stones: 1 },
  },
  // terra ocre, palmeiral e o Alto Atlas com neve
  marraquexe: {
    ...T, ground: ['#a07a52', '#87694c', '#b08a5f', '#b69167', '#b69167', '#5f4b3a'], groundAlt: ['#8a6644', '#735840', '#9d7850', '#a98259', '#a98259', '#523f31'],
    mark: '#c69c6e', slope: '#74503a', dust: '#d0ac82', grass: '#9c9550', bush: '#5a6d36', stone: '#8a5d4a', clouds: 0.45, peaks: 1.5, heavy: 0.55, meadow: 0.5, meadowTint: '#b89c68', visibility: 9000, dustiness: 0.55,
    layers: [5, 1, 2, 3, 8], strata: 0.4, snow: true,
    flora: { tree: 'palmeira', esteva: 0, moita: 2.2, moitaTint: '#a8a878', grass: 1.6, dry: 0.8, stones: 0.9 },
  },
};

/** O que distingue cada etapa do Saara Ocidental: todas têm a mesma região e, sem isto, confundiam-se. */
const STAGE: Record<string, Partial<Omit<Palette, 'flora'>> & { flora?: Partial<Flora> }> = {
  // hamada de Assa: laje e pedra solta escurecida pelo sol, céu a abrir
  '7': { ground: ['#a8967c', '#82735f', '#bfab86', '#d8c298', '#d6ba88', '#bda981'], groundAlt: ['#8f7f69', '#6f6353', '#a89673', '#cfb88a', '#c9ad7c', '#b09c76'], slope: '#7a6852', heavy: 0.62, light: 1.1, layers: [0, 7, 2, 3, 4], flora: { stones: 4, moita: 1 } },
  // areia clara em toda a volta, céu quase limpo
  '8': { ground: ['#d3c4a0', '#b3a389', '#e6d4ab', '#eddbb2', '#ead0a0', '#d3c096'], groundAlt: ['#c6b690', '#a8987e', '#dccaa0', '#f0e0bb', '#dfc493', '#cbb78c'], heavy: 0.24, clouds: 0.35, light: 1.3, flora: { stones: 0.6, moita: 0.9 } },
  // dunas e pistas; o sol de lado é que desenha a ondulação da areia
  '9': { ground: ['#b7a78c', '#92836f', '#ddc9a0', '#e8d5ab', '#e6cb9a', '#cfbb92'], sunAzimuth: 178, sunElevation: 15, light: 1.1, warm: 0.3, heavy: 0.4, clouds: 0.4, dustiness: 1.1, visibility: 3600, flora: { stones: 1.5 } },
  // manhã de neblina no planalto de Smara, chão mais cinzento
  '10': { ground: ['#b3a48c', '#8f8270', '#d3c3a0', '#e2cfa8', '#dec59a', '#c6b591'], heavy: 0.3, clouds: 0.25, dustiness: 1.5, visibility: 3000, light: 1.15, warm: 0.3, flora: { stones: 1.6, moita: 2.2 } },
  // costa: luz fria do Atlântico
  '11': { heavy: 0.56, warm: 0.3, light: 1.15, dust: '#e6cfa2' },
};

/** Paleta da etapa: região mais rumo e altura do sol. */
export function stagePalette(s: StageData): Palette {
  const g = s.gen!, [az, el] = g.sol;
  // luz de princípio e fim de dia, a que dá volume ao terreno: o rumo é o da etapa, a altura fica entre 14° e 22°
  const p: Palette = { ...REGIONS[g.regiao], sunAzimuth: az, sunElevation: 8 + el * 0.3 }, own = STAGE[s.id];
  return own ? { ...p, ...own, flora: { ...p.flora, ...own.flora } } : p;
}

export function sunDirection(p: Palette): THREE.Vector3 {
  const a = (p.sunAzimuth * Math.PI) / 180, e = (p.sunElevation * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
