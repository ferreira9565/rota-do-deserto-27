import * as THREE from 'three';
import type { Region, StageData } from '../data/stages';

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
  /** Poeira no ar (1 = dia normal de deserto) e alcance da vista em metros. */
  dustiness: number;
  visibility: number;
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
  peaks: 0.5,
  dustiness: 1,
  visibility: 5200,
};

const T = TRAINING_PALETTE;
/** Uma paleta por região; o rumo e a altura do sol vêm da etapa. */
export const REGIONS: Record<Region, Palette> = {
  algarve: {
    ...T, ground: ['#a4643f', '#9a8a72', '#b4764a', '#b87a4c', '#b87a4c', '#5b7f7c'], groundAlt: ['#7d7c42', '#7f7a5c', '#8b8248', '#a06a42', '#a06a42', '#4a6f70'],
    mark: '#c08258', slope: '#7b4a31', 
    dust: '#c58c66', grass: '#7f8a3c', bush: '#4d6a2e', stone: '#a79a85', clouds: 0.75, peaks: 0.55, dustiness: 0.35, visibility: 9000,
  },
  rekkam: {
    ...T, ground: ['#948b7e', '#7d776f', '#a89a83', '#b5a282', '#b5a282', '#6b8286'], groundAlt: ['#7f786e', '#67625c', '#968a76', '#a39276', '#a39276', '#5d7478'],
    mark: '#aea18c', slope: '#5e5954', 
    dust: '#bdb09b', grass: '#8f8a5c', bush: '#6a6c48', stone: '#857d73', clouds: 0.6, peaks: 0.85, dustiness: 0.5, visibility: 8000,
  },
  merzouga: {
    ...T, ground: ['#7f6a5b', '#5f544e', '#cf9058', '#df8c42', '#dc7c33', '#5d7f82'], groundAlt: ['#695749', '#4b4340', '#bd7f4b', '#e89c52', '#c9642a', '#5d7f82'],
    mark: '#c79c70', dust: '#dda066', grass: '#9b8f4a', bush: '#6f7038', stone: '#5a4c44', clouds: 0.3, peaks: 0.55,
  },
  chegaga: {
    ...T, ground: ['#8d7a66', '#6d6056', '#b3926d', '#c09a70', '#c29a6e', '#5d7f82'], groundAlt: ['#7b6a5a', '#574d45', '#a38465', '#cba67c', '#b48a60', '#5d7f82'],
    mark: '#b89c7a', slope: '#6b594a', dust: '#c9ab86', grass: '#a3966a', stone: '#8d7a68', clouds: 0.4, peaks: 0.8, dustiness: 0.9, visibility: 6000,
  },
  sahara: {
    ...T, ground: ['#b9a88a', '#968672', '#dcc79c', '#e6d1a4', '#e4c793', '#4f8ea6'], groundAlt: ['#a29277', '#82745f', '#cfb88a', '#eddcb4', '#d6b47e', '#6ba7b6'],
    mark: '#eadbb8', slope: '#8d7a60', 
    dust: '#e6d6b2', grass: '#a09a58', bush: '#7c8050', stone: '#9b8b74', clouds: 0.5, peaks: 0, dustiness: 0.8, visibility: 4200,
  },
  marraquexe: {
    ...T, ground: ['#b5694a', '#8d6350', '#c47c55', '#c98459', '#c98459', '#5d7f82'], groundAlt: ['#9a573e', '#754f41', '#ae6a48', '#b9734c', '#b9734c', '#5d7f82'],
    mark: '#d59a74', slope: '#75402e', dust: '#d59c78', grass: '#8c8a48', bush: '#5a6d36', stone: '#8a5d4a', clouds: 0.45, peaks: 1.5,
  },
};

/** Paleta da etapa: região mais rumo e altura do sol. */
export function stagePalette(s: StageData): Palette {
  const g = s.gen!, [az, el] = g.sol;
  return { ...REGIONS[g.regiao], sunAzimuth: az, sunElevation: el };
}

export function sunDirection(p: Palette): THREE.Vector3 {
  const a = (p.sunAzimuth * Math.PI) / 180, e = (p.sunElevation * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
