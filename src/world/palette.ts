import * as THREE from 'three';
import type { Region, StageData } from '../data/stages';

/** Cores e luz de uma região. */
export interface Palette {
  ground: string[]; // pela ordem das superfícies
  groundAlt: string[];
  mark: string;
  slope: string;
  skyTop: string;
  skyLow: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  dust: string;
  /** Rumo e altura do sol em graus. */
  sunAzimuth: number;
  sunElevation: number;
  haze: [number, number];
  grass: string;
  bush: string;
  stone: string;
  /** Nuvens (0 a 1) e altura das montanhas ao longe (0 a 1). */
  clouds: number;
  peaks: number;
}

export const TRAINING_PALETTE: Palette = {
  ground: ['#a98562', '#8a7b6d', '#cf9a5c', '#dd9148', '#d98742', '#5d7f82'],
  groundAlt: ['#8f7156', '#6f635a', '#c08a50', '#e6a45c', '#cc7434', '#5d7f82'],
  mark: '#d3b48b',
  slope: '#6e5747',
  skyTop: '#2a78c4',
  skyLow: '#f3dcb0',
  fog: '#e3c9a2',
  sun: '#ffdca6',
  sunIntensity: 3.3,
  hemiSky: '#c3cfdd',
  hemiGround: '#a8764a',
  hemiIntensity: 1.5,
  dust: '#dcb98c',
  sunAzimuth: 245,
  sunElevation: 24,
  haze: [260, 1500],
  grass: '#b5a86f',
  bush: '#8b8f62',
  stone: '#a08d7c',
  clouds: 0.35,
  peaks: 0.5,
};

const T = TRAINING_PALETTE;
/** Uma paleta por região; o rumo e a altura do sol vêm da etapa. */
export const REGIONS: Record<Region, Palette> = {
  algarve: {
    ...T, ground: ['#a4643f', '#9a8a72', '#b4764a', '#b87a4c', '#b87a4c', '#5b7f7c'], groundAlt: ['#7d7c42', '#7f7a5c', '#8b8248', '#a06a42', '#a06a42', '#4a6f70'],
    mark: '#c08258', slope: '#7b4a31', skyTop: '#2f7fd0', skyLow: '#e6e8dc', fog: '#d5dccb', sun: '#fff0d0', sunIntensity: 3.3,
    hemiSky: '#c6d6e6', hemiGround: '#6f6a3c', hemiIntensity: 1.6, dust: '#c58c66', haze: [240, 1350], grass: '#7f8a3c', bush: '#4d6a2e', stone: '#a79a85', clouds: 0.75, peaks: 0.55,
  },
  rekkam: {
    ...T, ground: ['#948b7e', '#7d776f', '#a89a83', '#b5a282', '#b5a282', '#6b8286'], groundAlt: ['#7f786e', '#67625c', '#968a76', '#a39276', '#a39276', '#5d7478'],
    mark: '#aea18c', slope: '#5e5954', skyTop: '#4f86b8', skyLow: '#e3e1da', fog: '#cfccc4', sun: '#fff1da', sunIntensity: 3,
    hemiSky: '#c8d4de', hemiGround: '#7d766b', hemiIntensity: 1.5, dust: '#bdb09b', haze: [300, 1600], grass: '#8f8a5c', bush: '#6a6c48', stone: '#857d73', clouds: 0.6, peaks: 0.85,
  },
  merzouga: {
    ...T, ground: ['#7f6a5b', '#5f544e', '#cf9058', '#df8c42', '#dc7c33', '#5d7f82'], groundAlt: ['#695749', '#4b4340', '#bd7f4b', '#e89c52', '#c9642a', '#5d7f82'],
    mark: '#c79c70', skyTop: '#2a74c4', skyLow: '#f6dcb0', fog: '#ecc99a', sun: '#ffdca4', dust: '#dda066', haze: [280, 1500], grass: '#9b8f4a', bush: '#6f7038', stone: '#5a4c44', clouds: 0.3, peaks: 0.55,
  },
  chegaga: {
    ...T, ground: ['#9c8163', '#77685a', '#d3a56b', '#e0a059', '#dc8a45', '#5d7f82'], groundAlt: ['#86694f', '#5f554c', '#c1925c', '#e9b06c', '#cd7437', '#5d7f82'],
    mark: '#e2c79c', skyTop: '#2f7dc6', skyLow: '#f4e2bd', fog: '#e9d3ab', sun: '#ffe6bb', sunIntensity: 3.4, haze: [280, 1550], clouds: 0.35, peaks: 0.8,
  },
  sahara: {
    ...T, ground: ['#b9a88a', '#968672', '#dcc79c', '#e6d1a4', '#e4c793', '#4f8ea6'], groundAlt: ['#a29277', '#82745f', '#cfb88a', '#eddcb4', '#d6b47e', '#6ba7b6'],
    mark: '#eadbb8', slope: '#8d7a60', skyTop: '#3288cf', skyLow: '#f3ecd8', fog: '#e8dfc6', sun: '#fff2d6', sunIntensity: 3.3,
    hemiSky: '#c9dcea', hemiGround: '#b8a47c', hemiIntensity: 1.6, dust: '#e6d6b2', haze: [300, 1650], grass: '#a09a58', bush: '#7c8050', stone: '#9b8b74', clouds: 0.5, peaks: 0,
  },
  marraquexe: {
    ...T, ground: ['#b5694a', '#8d6350', '#c47c55', '#c98459', '#c98459', '#5d7f82'], groundAlt: ['#9a573e', '#754f41', '#ae6a48', '#b9734c', '#b9734c', '#5d7f82'],
    mark: '#d59a74', slope: '#75402e', skyTop: '#3a83cb', skyLow: '#f3dcc4', fog: '#e3c2a8', sun: '#ffe6c4', dust: '#d59c78', haze: [260, 1450], grass: '#8c8a48', bush: '#5a6d36', stone: '#8a5d4a', clouds: 0.45, peaks: 1.5,
  },
};

/** Paleta da etapa: região mais hora do dia. Sol baixo aquece a luz. */
export function stagePalette(s: StageData): Palette {
  const g = s.gen!, base = REGIONS[g.regiao], [az, el] = g.sol;
  const warm = Math.max(0, Math.min(1, (34 - el) / 18));
  const mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
  return {
    ...base, sunAzimuth: az, sunElevation: el,
    sun: mix(base.sun, '#ffb766', warm * 0.55), skyLow: mix(base.skyLow, '#f5c48c', warm * 0.5), fog: mix(base.fog, '#e9bd8c', warm * 0.3),
    sunIntensity: base.sunIntensity * (1 - warm * 0.08),
  };
}

export function sunDirection(p: Palette): THREE.Vector3 {
  const a = (p.sunAzimuth * Math.PI) / 180, e = (p.sunElevation * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
