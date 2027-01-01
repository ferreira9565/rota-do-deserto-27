import * as THREE from 'three';

export type RGB = [number, number, number];
/** Irradiância do sol fora da atmosfera, em unidades do jogo. */
const E0 = 6;
const R0 = 6360e3, R1 = 6440e3, HR = 8000;
const RAY: RGB = [5.8e-6, 13.5e-6, 33.1e-6], OZ: RGB = [0.65e-6, 1.88e-6, 0.085e-6];
const AZ = 128, EL = 128;

/**
 * Dispersão simples de Rayleigh e de poeira, integrada uma vez por etapa no processador.
 * O sol, o céu, a luz ambiente e a perspetiva aérea saem todos daqui: uma só luz por cena.
 */
export class Atmosphere {
  readonly sunlight: RGB;
  /** Céu por azimute relativo ao sol (x) e altura (y, com mais detalhe junto ao horizonte). */
  readonly texture: THREE.DataTexture;
  private readonly mie: RGB;
  private readonly hm = 1500;
  private readonly data = new Float32Array(AZ * EL * 4);

  /** `dust` = 1 é um dia normal no deserto; `tint` é a cor da poeira em suspensão. */
  constructor(private sun: THREE.Vector3, dust: number, private tint: THREE.Color, private ground: THREE.Color) {
    const b = 1.15e-5 * dust;
    this.mie = [b, b * 1.02, b * 1.06];
    this.sunlight = this.through(0, sun.y).map((t) => t * E0) as RGB;
    const half = new Uint16Array(AZ * EL * 4), c: RGB = [0, 0, 0];
    for (let j = 0; j < EL; j++)
      for (let i = 0; i < AZ; i++) {
        this.integrate((i / (AZ - 1)) * Math.PI, elevation(j / (EL - 1)), c);
        const q = (j * AZ + i) * 4;
        for (let k = 0; k < 3; k++) half[q + k] = THREE.DataUtils.toHalfFloat((this.data[q + k] = c[k]));
        half[q + 3] = THREE.DataUtils.toHalfFloat(1);
      }
    const t = (this.texture = new THREE.DataTexture(half, AZ, EL, THREE.RGBAFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
  }

  /** Céu médio visto do chão, para estimar a exposição de partida. */
  mean(): RGB {
    const o: RGB = [0, 0, 0];
    let w = 0;
    for (let j = 0; j < EL; j++) {
      const e = elevation(j / (EL - 1)), k = Math.cos(e) * Math.sin(e) * Math.sqrt(j / EL);
      for (let i = 0; i < AZ; i++) {
        for (let q = 0; q < 3; q++) o[q] += this.data[(j * AZ + i) * 4 + q] * k;
        w += k;
      }
    }
    return o.map((v) => v / w) as RGB;
  }

  private through(h: number, sinE: number): RGB {
    // profundidade ótica até ao topo, com a curvatura da Terra
    const r = R0 + h, b = r * sinE, len = -b + Math.sqrt(b * b - r * r + R1 * R1), n = 8;
    let dr = 0, dm = 0, doz = 0, t0 = 0;
    for (let i = 1; i <= n; i++) {
      const t1 = len * (i / n) ** 2, t = (t0 + t1) / 2, a = Math.sqrt(r * r + t * t + 2 * r * t * sinE) - R0, d = t1 - t0;
      dr += Math.exp(-a / HR) * d;
      dm += Math.exp(-a / this.hm) * d;
      doz += Math.max(0, 1 - Math.abs(a - 25000) / 15000) * d;
      t0 = t1;
    }
    return [0, 1, 2].map((k) => Math.exp(-(RAY[k] * dr + OZ[k] * doz + this.mie[k] * 1.1 * dm))) as RGB;
  }

  private integrate(az: number, el: number, out: RGB) {
    const sinE = Math.sin(el), r = R0 + 2, b = r * sinE, sunEl = Math.asin(this.sun.y);
    const mu = Math.cos(el) * Math.cos(az) * Math.cos(sunEl) + sinE * this.sun.y;
    const pr = (3 / (16 * Math.PI)) * (1 + mu * mu), g = 0.72, pm = (3 / (8 * Math.PI)) * (((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)));
    const len = Math.min(-b + Math.sqrt(b * b - r * r + R1 * R1), 500e3), n = 20, iso = 1 / (4 * Math.PI);
    const dust = [this.tint.r, this.tint.g, this.tint.b], m = Math.max(...dust), gr = [this.ground.r, this.ground.g, this.ground.b];
    let t0 = 0, dr = 0, dm = 0;
    out[0] = out[1] = out[2] = 0;
    for (let i = 1; i <= n; i++) {
      const t1 = len * (i / n) ** 2.2, t = (t0 + t1) / 2, d = t1 - t0, a = Math.sqrt(r * r + t * t + 2 * r * t * sinE) - R0;
      const er = Math.exp(-a / HR) * d, em = Math.exp(-a / this.hm) * d, s = this.through(a, this.sun.y);
      for (let k = 0; k < 3; k++) {
        const T = Math.exp(-(RAY[k] * (dr + er / 2) + this.mie[k] * 1.1 * (dm + em / 2)));
        const alb = 0.72 + 0.26 * (dust[k] / m), sr = RAY[k] * er, sm = this.mie[k] * em * alb;
        // luz já dispersa e refletida pelo chão, tratada como uniforme
        const amb = iso * s[k] * (0.42 + gr[k] * 0.55);
        out[k] += T * (s[k] * (sr * pr + sm * pm) + (sr + sm) * amb) * E0;
      }
      dr += er;
      dm += em;
      t0 = t1;
    }
  }

  dispose() {
    this.texture.dispose();
  }
}

const elevation = (v: number) => (v * v * Math.PI) / 2;
