import { smoothstep } from '../core/math';
import { Noise2 } from '../core/noise';
import { N_SURF, S, type Weights } from '../data/surfaces';
import type { Boulder, Terrain } from './terrain';
import { Track } from './track';

/** Zonas da pista de testes: ponto de partida e direção de cada ensaio. */
export const STATIONS = {
  reta: { nome: 'Reta: 0–100 e travagem', x: 0, z: 420, dx: 0, dz: -1 },
  circulo: { nome: 'Círculo de 50 m', x: 170, z: 250, dx: 0, dz: -1 },
  rampa: { nome: 'Rampa de 15°', x: -120, z: 262, dx: 0, dz: -1 },
  lombas: { nome: 'Ondulação e salto', x: -60, z: 420, dx: 0, dz: -1 },
  duna: { nome: 'Duna mole', x: -260, z: 330, dx: 0, dz: -1 },
} as const;
export type StationId = keyof typeof STATIONS;
export const CIRCLE = { x: 120, z: 250, r: 50 };
const TAN15 = Math.tan((15 * Math.PI) / 180);

/** Recinto plano de gravilha com uma zona por ensaio. Os testes automáticos correm aqui. */
export class TestTrack implements Terrain {
  readonly seed = 15;
  readonly track = new Track([[0, 420], [0, 200], [0, -60], [0, -330], [-50, -440], [-150, -440], [-200, -330], [-200, 0], [-200, 420], [-150, 500], [-50, 500]], true);
  readonly houses = [];
  readonly palms = [];
  private n = new Noise2(this.seed);

  height(x: number, z: number): number {
    // rampa de 15° com 90 m, a subir para norte
    if (x < -96 && x > -144) {
      const k = smoothstep(-96, -102, x) * smoothstep(-144, -138, x);
      const up = Math.min(Math.max(0, 280 - z), 90);
      return k * up * TAN15 * (1 - smoothstep(120, 40, z));
    }
    if (x < -44 && x > -76) {
      const k = smoothstep(-44, -50, x) * smoothstep(-76, -70, x);
      // ondulação curta, depois uma mesa com salto de 1 m
      const a = smoothstep(380, 370, z) * smoothstep(270, 280, z), w = Math.sin((z / 9) * Math.PI * 2) * 0.16 * a;
      const ramp = z < 180 && z > 140 ? smoothstep(180, 150, z) * 1.0 : 0;
      return k * (w + ramp);
    }
    if (x < -210 && x > -310) {
      // barlavento com 15° no meio, sotavento a cerca de 32°
      const k = smoothstep(-210, -228, x) * smoothstep(-310, -292, x), d = 290 - z;
      if (d < 0 || d > 96) return 0;
      const up = d < 72 ? 11.5 * smoothstep(0, 72, d) : 11.5 * (1 - (d - 72) / 18.4);
      return k * Math.max(0, up);
    }
    return 0;
  }

  weights(x: number, z: number, out: Weights): Weights {
    for (let i = 0; i < N_SURF; i++) out[i] = 0;
    const sand = smoothstep(-205, -215, x) * smoothstep(345, 335, z) * smoothstep(150, 160, z);
    out[S.gravilha] = 1 - sand;
    out[S.areiaMole] = sand;
    return out;
  }
  trackMark(x: number, z: number): number {
    const d = Math.abs(Math.hypot(x - CIRCLE.x, z - CIRCLE.z) - CIRCLE.r);
    return Math.max(1 - smoothstep(0.4, 1, d), (1 - smoothstep(3.4, 5, Math.abs(x))) * (0.7 + 0.3 * this.n.get(x / 5, z / 5)));
  }
  boulders(): Boulder[] {
    return [];
  }
  trees() {
    return [];
  }
}
