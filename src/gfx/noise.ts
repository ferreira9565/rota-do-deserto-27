import * as THREE from 'three';
import { Noise2 } from '../core/noise';

let shared: THREE.DataTexture | null = null;

/** Ruído repetível partilhado por céu, chão e água: quatro canais independentes com várias oitavas. */
export function noiseTexture(): THREE.DataTexture {
  if (shared) return shared;
  const SZ = 256, data = new Uint8Array(SZ * SZ * 4), n = new Noise2(404);
  const tile = (x: number, y: number, f: number, o: number) => {
    // mistura de quatro cópias deslocadas, com peso suave, para fechar as margens
    const u = x / SZ, v = y / SZ, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), g = (a: number, b: number) => n.get(a * f + o, b * f + o * 1.7);
    const k = [(1 - su) * (1 - sv), su * (1 - sv), (1 - su) * sv, su * sv];
    return (g(u, v) * k[0] + g(u - 1, v) * k[1] + g(u, v - 1) * k[2] + g(u - 1, v - 1) * k[3]) / Math.hypot(...k);
  };
  for (let y = 0; y < SZ; y++)
    for (let x = 0; x < SZ; x++)
      for (let c = 0; c < 4; c++) {
        let s = 0, a = 1;
        for (let o = 0; o < 4; o++, a *= 0.5) s += tile(x, y, 6 * 2 ** o, 3.3 + c * 17.1 + o * 5.7) * a;
        data[(y * SZ + x) * 4 + c] = Math.max(0, Math.min(255, 128 + s * 92));
      }
  const t = (shared = new THREE.DataTexture(data, SZ, SZ, THREE.RGBAFormat));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
