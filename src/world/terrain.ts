import type { Weights } from '../data/surfaces';
import type { Nearest, Track } from './track';

export const CHUNK = 64;
export const CHUNK_CELLS = 32;

export interface Lane { lat: number; nx: number; nz: number }

/** Lugar na faixa de rodagem de uma linha de pista. */
export function laneOf(t: Track, q: Nearest, out: Lane): Lane {
  if (q.dist === Infinity) return Object.assign(out, { lat: 99, nx: 0, nz: 0 });
  const p = t.pointAt(q.s);
  return Object.assign(out, { lat: q.dist * (q.side || 1), nx: -p.dz, nz: p.dx });
}

/** Contrato entre o gerador de terreno e o resto do jogo (física, desenho, navegação). */
export interface Terrain {
  readonly seed: number;
  readonly track: Track;
  height(x: number, z: number): number;
  /** Preenche os pesos de cada superfície (somam 1). */
  weights(x: number, z: number, out: Weights): Weights;
  /** Presença da pista marcada no chão, 0 a 1. */
  trackMark(x: number, z: number): number;
  /** Afastamento com sinal ao eixo da pista mais próxima (m) e direção em que cresce; 99 = longe. */
  lane?(x: number, z: number, out: Lane): Lane;
  boulders(cx: number, cz: number): Boulder[];
  trees(cx: number, cz: number): Tree[];
  readonly houses: House[];
  readonly palms: Palm[];
}

/**
 * Grelha de alturas (n+3)² com uma célula de margem, para as normais.
 * Física e desenho próximo usam a mesma grelha: as rodas assentam no que se vê.
 */
export function heightGrid(t: Terrain, x0: number, z0: number, size: number, n: number): Float32Array {
  const w = n + 3, step = size / n;
  const g = new Float32Array(w * w);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) g[j * w + i] = t.height(x0 + (i - 1) * step, z0 + (j - 1) * step);
  return g;
}

/** Casa de adobe: caixa com colisão. */
export interface House { x: number; z: number; w: number; d: number; h: number; rot: number; tint: number; tower?: boolean }
/** Árvore com tronco sólido. */
export type TreeKind = 'sobreiro' | 'acacia' | 'palmeira';
export interface Tree { x: number; z: number; h: number; rot: number; kind: TreeKind }
export interface Palm { x: number; z: number; h: number; rot: number }
export interface Boulder { x: number; y: number; z: number; r: number; rot: number }
