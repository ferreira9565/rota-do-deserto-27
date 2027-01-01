import * as THREE from 'three';
import type { VehicleId, VehicleSpec } from '../data/vehicles';
import { T, type N } from '../gfx/tsl';
import type { Livery } from './livery';

/** Ferramentas de desenho: arestas nítidas a qualquer distância, pela derivada no ecrã. */
function tools(L: Livery) {
  const P: N = T.positionGeometry, col = (h: string) => { const c = new THREE.Color(h); return T.vec3(c.r, c.g, c.b); };
  /* numa chapa plana a derivada é zero: a soma evita dividir por zero */
  const aa = (d: N): N => { const w = T.fwidth(d).add(1e-4); return T.smoothstep(w.negate(), w, d); }, band = (d: N, a: number, b: number): N => aa(d.sub(a)).mul(aa(d.negate().add(b)));
  return { u: P.z.negate() as N, ax: P.x.abs() as N, y: P.y as N, aa, band, A: col(L.accent) as N, Z: col(L.trim) as N, B: col(L.base) as N, v: L.num % 3 };
}
type Paint = (L: Livery, s: VehicleSpec) => N;

const ultimate: Paint = (L) => {
  const { u, ax, y, aa, band, A, Z, B, v } = tools(L);
  let c = B;
  const flank = T.smoothstep(0.5, 0.56, ax).mul(T.smoothstep(0.93, 0.9, y));
  // flancos: faixa que sobe da roda da frente até à cauda
  const s = y.sub(T.float(0.36).sub(u.mul(v === 1 ? 0.1 : 0.2)));
  if (v === 2) {
    const d = y.add(u.mul(0.55));
    c = T.mix(c, A, aa(d.negate().add(-0.25)).mul(flank));
    c = T.mix(c, Z, band(d, -0.2, -0.13).mul(flank));
  } else {
    c = T.mix(c, A, band(s, -0.06, 0.1).mul(flank));
    c = T.mix(c, Z, aa(s.negate().sub(0.1)).mul(flank));
  }
  // topo: faixa central do nariz à asa, com filete
  const top = aa(y.sub(0.78)).mul(T.smoothstep(0.62, 0.58, ax));
  c = T.mix(c, A, band(ax, -1, 0.19).mul(top));
  c = T.mix(c, Z, band(ax, 0.215, 0.245).mul(top));
  return T.mix(c, Z, aa(u.sub(1.99)).mul(aa(y.sub(0.62))));
};

/** De série: uma cor só, com um filete fino na cintura e a parte de baixo um pouco mais escura. */
const stock: Paint = (L) => {
  const { u, ax, y, aa, band, A, Z, B, v } = tools(L);
  const flank = T.smoothstep(0.7, 0.76, ax), low = y.sub(0.335);
  let c = T.mix(B, Z, aa(low.negate()).mul(flank).mul(0.55));
  if (v) c = T.mix(c, A, band(y.add(u.mul(0.06)), 0.5, 0.58).mul(flank).mul(aa(u.negate().add(0.9))));
  return c;
};

const challenger: Paint = (L) => {
  const { u, ax, y, aa, band, A, Z, B, v } = tools(L);
  // corte em cunha: nariz de uma cor, cauda da outra
  const d = u.mul(v === 1 ? -0.9 : 0.9).add(y.mul(1.3)).sub(v === 2 ? 0.75 : 0.35);
  let c = T.mix(B, A, aa(d.negate()));
  c = T.mix(c, Z, band(d, 0, 0.09));
  const top = aa(y.sub(0.52)).mul(aa(u.sub(0.6)));
  return T.mix(c, Z, band(ax, 0.16, 0.24).mul(top));
};

const ssv: Paint = (L) => {
  const { u, ax, y, aa, band, A, Z, B, v } = tools(L);
  const d = ax.mul(1.5).add(u.mul(v === 1 ? 0.5 : -0.55)).add(y.mul(0.8));
  let c = T.mix(B, A, aa(d.sub(v === 2 ? 1.2 : 1.45)));
  c = T.mix(c, Z, band(d, v === 2 ? 1.1 : 1.35, v === 2 ? 1.2 : 1.45));
  return T.mix(c, Z, aa(y.negate().add(0.12)));
};

const camiao: Paint = (L) => {
  const { u, ax, y, aa, band, A, Z, B, v } = tools(L);
  // os flancos acabam a meio do canto da cabina, com uma aresta limpa
  const flank = aa(ax.sub(1)).mul(aa(u.negate().add(3.2))), s = y.sub(u.mul(v === 1 ? 0.12 : 0.3)).sub(0.95);
  let c = T.mix(B, Z, aa(s.negate()).mul(flank));
  c = T.mix(c, A, band(s, 0, v === 2 ? 0.5 : 0.28).mul(flank));
  const face = aa(u.sub(3.0));
  c = T.mix(c, A, band(y, 0.78, 1.02).mul(face));
  return T.mix(c, Z, aa(y.negate().add(0.5)));
};

const mota: Paint = (L) => {
  const { u, y, aa, band, A, Z, B, v } = tools(L);
  // faixa que sobe do fundo do depósito para a cauda; nariz e guarda-lamas ficam da cor de base
  const d = y.add(u.mul(v === 1 ? 0.35 : 0.75)).sub(0.56), rear = aa(u.negate().add(0.52));
  let c = T.mix(B, A, aa(d.negate()).mul(rear));
  c = T.mix(c, Z, band(d, 0, 0.03).mul(rear));
  if (v === 2) c = T.mix(c, A, band(y, 0.86, 0.92).mul(aa(u.sub(0.52))));
  return T.mix(c, Z, aa(y.negate().add(0.27)).mul(rear.oneMinus()));
};

/** Esquema de pintura de cada classe; a variante sai do número do carro. */
export const PAINT: Record<VehicleId, Paint> = { ultimate, stock, challenger, ssv, camiao, mota };
