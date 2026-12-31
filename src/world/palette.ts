import * as THREE from 'three';

/** Cores de uma região. Fase 1: só o terreno de treino; as regiões do rali entram na fase 4. */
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
};

export const CHEGAGA: Palette = {
  ...TRAINING_PALETTE,
  ground: ['#9c8163', '#77685a', '#d3a56b', '#e0a059', '#dc8a45', '#5d7f82'],
  groundAlt: ['#86694f', '#5f554c', '#c1925c', '#e9b06c', '#cd7437', '#5d7f82'],
  mark: '#e2c79c',
  skyTop: '#2f7dc6',
  skyLow: '#f4e2bd',
  fog: '#e9d3ab',
  sun: '#ffe6bb',
  sunIntensity: 3.4,
  sunAzimuth: 128,
  sunElevation: 31,
  haze: [280, 1550],
};

export function sunDirection(p: Palette): THREE.Vector3 {
  const a = (p.sunAzimuth * Math.PI) / 180, e = (p.sunElevation * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
