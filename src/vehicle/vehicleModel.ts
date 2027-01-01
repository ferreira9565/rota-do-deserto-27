import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { screenLevel } from '../gfx/post';
import { movingMrt } from '../gfx/motion';
import { T, type N } from '../gfx/tsl';
import type { VehicleSpec } from '../data/vehicles';
import type { Sim } from '../physics/sim';

export interface Livery { base: string; accent: string; trim: string; num: number }
export const PLAYER_LIVERY: Livery = { base: '#efe5cf', accent: '#d3401d', trim: '#143c46', num: 27 };
const DARK = '#1d1c1b', METAL = '#8b8a86', GLASS = '#0f1a1e', LAMP = '#fff4d2', RUBBER = '#262421';
type Pt = [number, number];
type V = [number, number, number];

/** Rugosidade, metal e luz própria de cada cor de peça; o resto é tinta. */
const FINISH: Record<string, V> = { [DARK]: [0.72, 0, 0], [METAL]: [0.34, 0.85, 0], [GLASS]: [0.05, 0.2, 0], [LAMP]: [0.15, 0, 1], [RUBBER]: [0.93, 0, 0], '#c9c4b8': [0.36, 0.7, 0], '#6f6a52': [0.95, 0, 0] };
const PAINT: V = [0.3, 0, 0];

/** Material simples de uma peça do veículo. */
function still(o: THREE.MeshStandardMaterialParameters) {
  const m = new MeshStandardNodeMaterial(o);
  m.mrtNode = movingMrt();
  return m;
}
/** Ecrã ou papel iluminado: lê-se com qualquer exposição. */
export function screenMaterial(map: THREE.Texture) {
  const m = new MeshBasicNodeMaterial({ fog: false });
  m.mrtNode = movingMrt();
  m.colorNode = T.texture(map).rgb.mul(screenLevel);
  return m;
}

/** Tinta, vidro, metal e borracha num só material, com o pó que se vai acumulando. */
function carMaterial(dirt: { value: number }, dirtCol: { value: THREE.Color }): MeshPhysicalNodeMaterial {
  const m = new MeshPhysicalNodeMaterial({ vertexColors: true });
  m.mrtNode = movingMrt();
  const mat = T.attribute('aMat', 'vec3'), P: N = T.positionGeometry, q = P.mul(3.1);
  const n = T.sin(q.x.mul(2.3).add(T.sin(q.z.mul(1.7)))).mul(T.sin(q.y.mul(3.1).add(T.sin(q.x.mul(1.3))))).mul(T.sin(q.z.mul(2.1).add(q.y))).mul(0.5).add(0.5);
  const k = T.reference('value', 'float', dirt), col = T.reference('value', 'color', dirtCol);
  const g = k.mul(T.smoothstep(0.85, 0, P.y).mul(0.95).add(T.normalWorldGeometry.y.max(0).mul(0.45)).add(0.12)).mul(n.mul(0.8).add(0.6)).clamp(0, 0.86);
  m.colorNode = T.mix(T.attribute('color', 'vec3').mul(0.85), col, g);
  m.roughnessNode = T.mix(mat.x, 0.95, g);
  m.metalnessNode = mat.y.mul(g.oneMinus());
  m.emissiveNode = T.vec3(1, 0.9, 0.7).mul(mat.z).mul(1.1);
  return m;
}

/** Junta peças coloridas numa só malha. */
class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private mat: number[] = [];

  add(g: THREE.BufferGeometry, color: string, p: V = [0, 0, 0], r: V = [0, 0, 0]): this {
    // arestas vivas ficam vivas, curvas ficam lisas
    const f = toCreasedNormals(g, 0.72), fin = FINISH[color] ?? PAINT;
    f.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(...p));
    const c = new THREE.Color(color), a = f.attributes.position.array, n = f.attributes.normal.array;
    for (let i = 0; i < a.length; i++) {
      this.pos.push(a[i]);
      this.nor.push(n[i]);
    }
    for (let i = 0; i < a.length / 3; i++) {
      this.col.push(c.r, c.g, c.b);
      this.mat.push(...fin);
    }
    f.dispose();
    g.dispose();
    return this;
  }
  box(w: number, h: number, d: number, color: string, p: V, r?: V) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, p, r);
  }
  /** Tubo entre dois pontos. */
  bar(a: V, b: V, radius: number, color: string) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const g = new THREE.CylinderGeometry(radius, radius, A.distanceTo(B), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    return this.add(g, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  /** Tubo repetido dos dois lados. */
  bars(a: V, b: V, radius: number, color: string) {
    this.bar(a, b, radius, color);
    return this.bar([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], radius, color);
  }
  /** Extrusão do perfil lateral: pontos (para a frente, altura). */
  side(shape: THREE.Shape | Pt[], width: number, color: string, x = 0, bevel = 0) {
    const s = Array.isArray(shape) ? new THREE.Shape(shape.map(([a, b]) => new THREE.Vector2(a, b))) : shape;
    const d = width - bevel * 2;
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 });
    g.translate(0, 0, -d / 2);
    g.rotateY(Math.PI / 2);
    return this.add(g, color, [x, 0, 0]);
  }
  /** Tronco de pirâmide: [x½, z frente, z trás, y] da base e do topo. */
  frustum(b: [number, number, number, number], t: [number, number, number, number], color: string) {
    const P = [[-b[0], b[3], b[1]], [b[0], b[3], b[1]], [b[0], b[3], b[2]], [-b[0], b[3], b[2]], [-t[0], t[3], t[1]], [t[0], t[3], t[1]], [t[0], t[3], t[2]], [-t[0], t[3], t[2]]];
    const pos: number[] = [];
    for (const [a, c, d, e] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) for (const i of [a, d, c, a, e, d]) pos.push(...P[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return this.add(g, color);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 3));
    return g;
  }
}

const cyl = (r: number, w: number, n = 12) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2);

function wheelKit(r: number, w: number, accent: string, bike: boolean, k = new Kit(), at: V = [0, 0, 0], rot: V = [0, 0, 0]): Kit {
  const place = (g: THREE.BufferGeometry, c: string) => {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at));
    k.add(g, c);
  };
  if (bike) {
    place(new THREE.TorusGeometry(r * 0.86, w * 0.5, 7, 22).rotateY(Math.PI / 2), RUBBER);
    place(new THREE.TorusGeometry(r * 0.7, w * 0.12, 4, 18).rotateY(Math.PI / 2), accent);
    for (let i = 0; i < 6; i++) place(new THREE.BoxGeometry(0.012, r * 1.4, 0.012).rotateX((i / 6) * Math.PI), METAL);
    place(cyl(0.05, w * 1.2, 8), METAL);
    return k;
  }
  place(cyl(r * 0.95, w * 0.9, 28), RUBBER);
  place(cyl(r * 0.86, w, 28), RUBBER);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2, s = i % 2 ? 1 : -1;
    place(new THREE.BoxGeometry(w * 0.46, r * 0.1, r * 0.16).rotateX(a).translate(s * w * 0.27, Math.cos(a) * r * 0.955, Math.sin(a) * r * 0.955), RUBBER);
  }
  place(cyl(r * 0.6, w * 1.02, 28), '#c9c4b8');
  place(cyl(r * 0.17, w * 1.12, 6), accent);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    place(new THREE.BoxGeometry(w * 1.035, r * 0.24, r * 0.15).rotateX(a).translate(0, Math.cos(a) * r * 0.39, Math.sin(a) * r * 0.39), DARK);
  }
  return k;
}

/** Perfil de carroçaria com cavas das rodas. */
function bodySide(s: VehicleSpec, arch: number, low: number, line: Pt[]): THREE.Shape {
  const f = -s.frontZ, r = -s.rearZ, q = new THREE.Shape(), y = 0.05, a = Math.asin(Math.min(0.95, (low - y) / arch));
  q.moveTo(r + Math.cos(a) * arch, low);
  q.lineTo(f - Math.cos(a) * arch, low);
  q.absarc(f, y, arch, Math.PI - a, 0.4, true);
  for (const [x, h] of line) q.lineTo(x, h);
  q.absarc(r, y, arch, Math.PI - 0.4, a, true);
  return q;
}

function flares(k: Kit, s: VehicleSpec, arch: number, x: number, w: number, color: string) {
  for (const z of [-s.frontZ, -s.rearZ]) {
    const f = new THREE.Shape();
    f.absarc(z, 0.05, arch + 0.13, 0.12, Math.PI - 0.12, false);
    f.absarc(z, 0.05, arch, Math.PI - 0.12, 0.12, true);
    for (const q of [-1, 1]) k.side(f, w, color, q * x, 0.02);
  }
}

interface Plates { side: { x: number; y: number; z: number; w: number } | null; rear: { y: number; z: number; w: number } | null; brakes: { x: number; y: number; z: number; w: number } }

/** Carroçaria de cada categoria; devolve onde colar números e luzes de travão. */
function shell(k: Kit, s: VehicleSpec, L: Livery): Plates {
  const { base, accent, trim } = L, R = s.wheelRadius, W = s.halfTrack;
  switch (s.id) {
    case 'ultimate': {
      k.side([[-1.72, 0], [1.5, 0], [2.02, 0.26], [1.95, 0.5], [-1.85, 0.55], [-2, 0.3]], 1.24, DARK);
      k.side(bodySide(s, 0.63, 0.1, [[2.16, 0.32], [2.14, 0.52], [1.86, 0.7], [0.86, 0.86], [-1.25, 0.93], [-1.98, 0.86], [-2.08, 0.5], [-2.1, 0.3]]), 1.86, base, 0, 0.05);
      flares(k, s, 0.63, 1.03, 0.24, accent);
      for (const q of [-1, 1]) {
        k.side([[-0.75, 0.42], [0.72, 0.42], [0.78, 0.62], [-0.95, 0.76]], 0.02, trim, q * 0.935);
        k.box(0.1, 0.12, 1.55, DARK, [q * 0.95, 0.12, 0]);
        k.box(0.2, 0.05, 0.3, DARK, [q * 0.52, 0.835, -1.3], [-0.158, 0, 0]);
        for (const z of [-0.8, 2.18]) k.box(0.3, 0.34, 0.03, DARK, [q * 0.98, 0.02, z]);
        k.box(0.32, 0.1, 0.05, LAMP, [q * 0.68, 0.55, -2.13]);
        k.add(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 10).rotateX(Math.PI / 2), LAMP, [q * 0.2, 0.69, -2.04]);
        k.add(new THREE.CylinderGeometry(0.115, 0.1, 0.09, 10).rotateX(Math.PI / 2), trim, [q * 0.2, 0.69, -2]);
        k.box(0.2, 0.13, 0.08, accent, [q * 1, 1, -0.72]);
        k.box(0.04, 0.5, 0.3, trim, [q * 0.74, 1.12, 1.86]);
      }
      k.box(0.62, 0.03, 1, trim, [0, 0.835, -1.36], [-0.158, 0, 0]);
      k.frustum([0.84, -1, 1, 0.86], [0.63, -0.26, 0.72, 1.33], GLASS);
      k.frustum([0.655, -0.3, 0.78, 1.32], [0.6, -0.22, 0.7, 1.39], base);
      k.frustum([0.2, -0.26, 0.6, 1.38], [0.15, -0.05, 0.6, 1.56], accent);
      k.box(0.3, 0.12, 0.02, DARK, [0, 1.45, -0.2]);
      k.bars([0.84, 0.86, -1], [0.635, 1.34, -0.27], 0.034, base).bars([0.85, 0.88, 0.12], [0.64, 1.34, 0.12], 0.045, base).bars([0.84, 0.88, 1], [0.635, 1.34, 0.73], 0.045, base);
      wheelKit(R * 0.96, 0.28, accent, false, k, [0, 1, 1.52], [0, 0, Math.PI / 2]);
      k.box(1.56, 0.04, 0.32, accent, [0, 1.36, 1.86], [0.12, 0, 0]);
      k.box(0.9, 0.15, 0.05, DARK, [0, 0.45, -2.17]);
      k.bar([-0.75, 0.3, -2.18], [0.75, 0.3, -2.18], 0.035, METAL);
      return { side: { x: 0.965, y: 0.6, z: 0.02, w: 0.5 }, rear: { y: 0.62, z: 2.12, w: 0.44 }, brakes: { x: 0.68, y: 0.72, z: 2.1, w: 0.34 } };
    }
    case 'stock': {
      k.side([[-1.9, 0.05], [1.6, 0.05], [2.1, 0.3], [2.05, 0.6], [-2.1, 0.6], [-2.15, 0.3]], 1.1, DARK);
      k.side(bodySide(s, 0.56, 0.16, [[2.24, 0.24], [2.24, 0.72], [2.12, 0.86], [0.95, 0.97], [-2.18, 0.99], [-2.24, 0.4], [-2.22, 0.24]]), 1.68, base, 0, 0.04);
      flares(k, s, 0.56, 0.86, 0.16, DARK);
      // habitáculo direito, de jipe
      k.frustum([0.82, -0.95, 2.12, 0.97], [0.72, -0.42, 2.02, 1.55], GLASS);
      k.frustum([0.75, -0.47, 2.06, 1.54], [0.72, -0.42, 2.02, 1.62], base);
      k.bars([0.82, 0.97, -0.95], [0.72, 1.56, -0.42], 0.04, base).bars([0.83, 0.97, 0.22], [0.73, 1.56, 0.22], 0.05, base).bars([0.83, 0.97, 1.15], [0.73, 1.56, 1.15], 0.05, base).bars([0.82, 0.97, 2.1], [0.72, 1.56, 2], 0.07, base);
      for (const q of [-1, 1]) {
        k.box(0.02, 0.2, 3.4, accent, [q * 0.85, 0.72, 0.1]);
        k.box(0.02, 0.06, 3.4, trim, [q * 0.852, 0.57, 0.1]);
        k.add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12).rotateX(Math.PI / 2), LAMP, [q * 0.62, 0.66, -2.26]);
        k.box(0.18, 0.15, 0.08, DARK, [q * 0.95, 1.08, -0.72]);
        k.bar([q * 0.88, 0.95, -0.9], [q * 0.88, 1.7, -0.5], 0.035, q > 0 ? DARK : base);
      }
      k.box(0.86, 0.22, 0.05, DARK, [0, 0.64, -2.26]);
      k.box(1.7, 0.16, 0.18, DARK, [0, 0.3, -2.28]);
      k.box(1.2, 0.05, 1.7, DARK, [0, 1.72, 0.9]);
      for (const x of [-0.55, 0.55]) k.box(0.04, 0.12, 1.7, METAL, [x, 1.68, 0.9]);
      wheelKit(R * 0.94, 0.24, accent, false, k, [0, 1.86, 1.05], [0, 0, Math.PI / 2]);
      for (let i = -1.5; i <= 1.5; i++) k.add(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 10).rotateX(Math.PI / 2), LAMP, [i * 0.24, 1.74, -0.36]);
      return { side: { x: 0.868, y: 0.55, z: 0.06, w: 0.5 }, rear: { y: 0.7, z: 2.24, w: 0.44 }, brakes: { x: 0.72, y: 0.72, z: 2.23, w: 0.16 } };
    }
    case 'challenger': {
      k.side([[-1.45, 0], [1.3, 0], [1.85, 0.28], [1.8, 0.42], [-1.5, 0.5], [-1.6, 0.25]], 0.98, DARK);
      k.side([[-0.95, 0.12], [0.9, 0.12], [1.86, 0.34], [1.84, 0.46], [0.8, 0.72], [-0.35, 0.8], [-1.5, 0.74], [-1.58, 0.42], [-1.05, 0.3]], 1.12, base, 0, 0.04);
      for (const q of [-1, 1]) {
        // guarda-lamas soltos sobre cada roda
        for (const z of [-s.frontZ, -s.rearZ]) {
          const f = new THREE.Shape();
          f.absarc(z, 0.08, 0.6, 0.35, Math.PI - 0.5, false);
          f.absarc(z, 0.08, 0.52, Math.PI - 0.5, 0.35, true);
          k.side(f, 0.34, accent, q * W);
        }
        k.side([[-0.85, 0.2], [0.75, 0.2], [0.7, 0.6], [-0.9, 0.68]], 0.03, trim, q * 0.6);
        k.box(0.24, 0.09, 0.05, LAMP, [q * 0.38, 0.44, -1.86], [0.3, 0, 0]);
        k.box(0.03, 0.42, 0.26, trim, [q * 0.55, 1.1, 1.48]);
      }
      k.frustum([0.6, -0.86, 0.62, 0.73], [0.46, -0.2, 0.42, 1.2], GLASS);
      k.frustum([0.48, -0.22, 0.48, 1.19], [0.44, -0.15, 0.42, 1.25], base);
      k.bars([0.6, 0.74, -0.86], [0.46, 1.21, -0.2], 0.032, DARK).bars([0.62, 0.76, 0.6], [0.47, 1.21, 0.42], 0.04, base).bars([0.47, 1.2, 0.42], [0.42, 0.78, 1.45], 0.035, DARK);
      k.box(1.3, 0.04, 0.3, accent, [0, 1.32, 1.5], [0.14, 0, 0]);
      k.box(0.34, 0.24, 0.5, accent, [0, 1.02, 0.72]);
      wheelKit(R * 0.95, 0.24, accent, false, k, [0, 0.9, 1.22], [0, 0, Math.PI / 2]);
      return { side: { x: 0.63, y: 0.44, z: 0.08, w: 0.44 }, rear: { y: 0.56, z: 1.6, w: 0.4 }, brakes: { x: 0.4, y: 0.66, z: 1.58, w: 0.2 } };
    }
    case 'ssv': {
      k.side([[-1.25, 0.02], [1.1, 0.02], [1.55, 0.3], [1.5, 0.46], [0.6, 0.5], [-1.3, 0.5]], 0.9, DARK);
      k.side([[0.55, 0.24], [1.5, 0.32], [1.52, 0.5], [0.7, 0.8], [0.45, 0.72]], 1, base, 0, 0.04);
      k.side([[-1.4, 0.42], [-0.55, 0.3], [-0.5, 0.72], [-1.38, 0.78]], 1.04, base, 0, 0.03);
      for (const q of [-1, 1]) {
        k.side([[-0.6, 0.12], [0.55, 0.12], [0.62, 0.5], [0.1, 0.42], [-0.55, 0.62]], 0.05, accent, q * 0.62);
        for (const z of [-s.frontZ, -s.rearZ]) {
          const f = new THREE.Shape();
          f.absarc(z, 0.1, 0.55, 0.5, Math.PI - 0.6, false);
          f.absarc(z, 0.1, 0.49, Math.PI - 0.6, 0.5, true);
          k.side(f, 0.28, trim, q * W);
        }
        k.box(0.26, 0.1, 0.05, LAMP, [q * 0.34, 0.6, -1.4], [0.5, 0, 0]);
        // bancos e capacetes
        k.box(0.36, 0.6, 0.12, DARK, [q * 0.27, 0.6, 0.42], [-0.18, 0, 0]);
        k.box(0.34, 0.42, 0.24, trim, [q * 0.27, 0.62, 0.24]);
        k.add(new THREE.IcosahedronGeometry(0.155, 3), q < 0 ? accent : base, [q * 0.27, 0.98, 0.2]);
        k.box(0.2, 0.08, 0.05, GLASS, [q * 0.27, 0.99, 0.06]);
      }
      const c = trim;
      k.bars([0.56, 0.74, -0.62], [0.5, 1.4, -0.02], 0.035, c).bars([0.5, 1.4, -0.02], [0.5, 1.42, 0.62], 0.035, c).bars([0.5, 1.42, 0.62], [0.54, 0.74, 1.2], 0.035, c).bars([0.5, 1.42, 0.62], [0.58, 0.5, 0.6], 0.035, c);
      k.bar([-0.5, 1.4, -0.02], [0.5, 1.4, -0.02], 0.035, c).bar([-0.5, 1.42, 0.62], [0.5, 1.42, 0.62], 0.035, c);
      k.box(1.02, 0.03, 0.66, accent, [0, 1.45, 0.3]);
      k.box(0.7, 0.08, 0.06, LAMP, [0, 1.45, -0.06]);
      wheelKit(R * 0.95, 0.22, accent, false, k, [0, 0.92, 1.05], [0, 0, Math.PI / 2]);
      return { side: { x: 0.66, y: 0.36, z: 0.0, w: 0.36 }, rear: { y: 0.6, z: 1.43, w: 0.36 }, brakes: { x: 0.42, y: 0.68, z: 1.42, w: 0.16 } };
    }
    case 'camiao': {
      for (const q of [-1, 1]) k.box(0.18, 0.28, 5.9, DARK, [q * 0.5, 0.42, 0.1]);
      // cabina avançada
      k.side([[1.35, 0.5], [2.95, 0.5], [3.08, 0.8], [3.06, 1.6], [2.86, 2.62], [2.7, 2.72], [1.4, 2.72], [1.35, 2.5]], 2.3, base, 0, 0.05);
      k.box(2.02, 0.78, 0.04, GLASS, [0, 2.1, -3.0], [0.19, 0, 0]);
      k.box(2.36, 0.62, 0.8, GLASS, [0, 2.12, -2.2]);
      k.box(2.34, 0.34, 0.06, accent, [0, 1.42, -3.09]);
      k.box(1.5, 0.3, 0.06, DARK, [0, 1.0, -3.1]);
      k.box(2.3, 0.3, 0.3, DARK, [0, 0.52, -3.02]);
      for (const q of [-1, 1]) {
        k.box(0.36, 0.16, 0.05, LAMP, [q * 0.88, 0.98, -3.12]);
        k.box(0.14, 0.42, 0.24, DARK, [q * 1.34, 2.1, -2.72]);
        k.box(0.36, 0.1, 1.5, accent, [q * 1.12, 1.02, -2.15]);
        k.box(0.36, 0.1, 1.6, DARK, [q * 1.12, 0.98, 2.05]);
        k.box(0.34, 0.5, 0.04, DARK, [q * 1.12, 0.3, 2.9]);
        k.add(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 12).rotateX(Math.PI / 2), METAL, [q * 0.92, 0.42, -0.35]);
        k.box(0.03, 0.4, 3.2, trim, [q * 1.17, 1.4, 1.3]);
        k.box(0.03, 0.12, 3.2, accent, [q * 1.17, 1.72, 1.3]);
      }
      for (let i = -1.5; i <= 1.5; i++) k.add(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10).rotateX(Math.PI / 2), LAMP, [i * 0.36, 2.86, -2.7]);
      // caixa de carga com lona
      k.box(2.3, 0.7, 3.9, base, [0, 1.3, 1.2]);
      k.side([[0.75, 1.65], [-3.15, 1.65], [-3.15, 2.72], [-2.95, 2.86], [0.55, 2.86], [0.75, 2.72]], 2.24, '#6f6a52');
      wheelKit(R * 0.94, 0.36, accent, false, k, [0, 1.45, -0.98], [0, Math.PI / 2, 0]);
      return { side: { x: 1.2, y: 1.32, z: 0.6, w: 0.9 }, rear: { y: 1.34, z: 3.17, w: 0.9 }, brakes: { x: 0.95, y: 0.86, z: 3.16, w: 0.3 } };
    }
    default: {
      // mota com piloto; o conjunto inclina-se nas curvas
      k.side([[-0.35, 0.18], [0.28, 0.12], [0.36, 0.4], [0.1, 0.55], [-0.3, 0.5]], 0.24, DARK);
      k.box(0.3, 0.2, 0.26, METAL, [0, 0.24, 0.02]);
      k.side([[-0.2, 0.52], [0.42, 0.5], [0.56, 0.78], [0.3, 0.92], [-0.18, 0.76]], 0.34, base, 0, 0.03);
      k.side([[-0.98, 0.78], [-0.16, 0.7], [-0.14, 0.78], [-0.98, 0.86]], 0.26, DARK);
      k.side([[-1.12, 0.74], [-0.3, 0.52], [-0.3, 0.7], [-1.1, 0.8]], 0.22, accent);
      k.side([[0.5, 0.74], [0.62, 0.72], [0.74, 1.12], [0.6, 1.3], [0.5, 1.2]], 0.24, base);
      k.box(0.2, 0.2, 0.04, LAMP, [0, 0.98, -0.72], [0.3, 0, 0]);
      k.side([[0.42, 0.42], [1.12, 0.36], [1.1, 0.42], [0.5, 0.5]], 0.17, accent);
      k.bars([0.1, 1.02, -0.52], [0.1, 0.0, -0.76], 0.03, METAL).bars([0.09, 0.2, 0.15], [0.09, 0, 0.74], 0.035, METAL);
      k.bar([-0.42, 1.1, -0.42], [0.42, 1.1, -0.42], 0.018, DARK).bar([0.2, 0.42, 0.1], [0.2, 0.72, 0.85], 0.045, METAL);
      for (const q of [-1, 1]) {
        k.box(0.12, 0.1, 0.05, DARK, [q * 0.4, 1.12, -0.48]);
        k.bar([q * 0.13, 0.9, 0.18], [q * 0.24, 0.72, -0.2], 0.085, trim);
        k.bar([q * 0.24, 0.72, -0.2], [q * 0.2, 0.26, 0.06], 0.065, DARK);
        k.box(0.12, 0.1, 0.28, DARK, [q * 0.21, 0.2, 0]);
        k.bar([q * 0.2, 1.42, 0.0], [q * 0.4, 1.2, -0.14], 0.06, accent);
        k.bar([q * 0.4, 1.2, -0.14], [q * 0.37, 1.13, -0.4], 0.05, trim);
      }
      k.box(0.4, 0.56, 0.26, accent, [0, 1.22, 0.1], [0.28, 0, 0]);
      k.box(0.3, 0.36, 0.14, DARK, [0, 1.3, 0.28], [0.28, 0, 0]);
      k.add(new THREE.IcosahedronGeometry(0.16, 3), base, [0, 1.66, -0.08]);
      k.box(0.22, 0.09, 0.06, GLASS, [0, 1.67, -0.22]);
      k.box(0.24, 0.03, 0.16, accent, [0, 1.78, -0.2], [0.2, 0, 0]);
      return { side: null, rear: { y: 1.3, z: 0.38, w: 0.26 }, brakes: { x: 0.05, y: 0.78, z: 1.12, w: 0.08 } };
    }
  }
}

function numberTexture(n: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fffaf0';
  x.fillRect(0, 0, 256, 160);
  x.fillStyle = '#181513';
  x.font = '900 132px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(n), 128, 88);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Modelo de um veículo: carroçaria fundida, quatro rodas (duas na mota) e braços de suspensão. */
export class VehicleModel {
  readonly root = new THREE.Group();
  /** Parte que se inclina (mota). */
  private readonly tilt = new THREE.Group();
  private readonly shell = new THREE.Group();
  private readonly cockpit = new THREE.Group();
  private readonly wheels: { yaw: THREE.Group; spin: THREE.Mesh; i: number }[] = [];
  private arms: THREE.InstancedMesh | null = null;
  private readonly steering = new THREE.Group();
  private readonly brakeMat = new THREE.MeshBasicMaterial({ color: '#5b120a' });
  private screen: CanvasRenderingContext2D | null = null;
  private screenTex: THREE.CanvasTexture | null = null;
  private speedScreen: THREE.Object3D[] = [];
  private lastScreen = '';
  /** Pó acumulado na carroçaria, 0 a 1. */
  readonly dirt = { value: 0.12 };
  readonly dirtColor = { value: new THREE.Color('#b08a62') };

  constructor(readonly spec: VehicleSpec, private readonly hardpointY: number, livery: Livery, withCockpit: boolean) {
    const mat = carMaterial(this.dirt, this.dirtColor);
    const mesh = (g: THREE.BufferGeometry, parent: THREE.Object3D, m: THREE.Material = mat) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    this.root.add(this.tilt);
    this.tilt.add(this.shell);
    const kit = new Kit(), plates = shell(kit, spec, livery);
    mesh(kit.geometry(), this.shell);
    const num = still({ roughness: 0.4, map: numberTexture(livery.num) });
    const plate = (w: number, p: V, ry: number) => {
      const o = mesh(new THREE.PlaneGeometry(w, w * 0.62), this.shell, num);
      o.position.set(...p);
      o.rotation.y = ry;
      o.castShadow = false;
    };
    if (plates.side) for (const q of [-1, 1]) plate(plates.side.w, [q * plates.side.x, plates.side.y, plates.side.z], (q * Math.PI) / 2);
    if (plates.rear) plate(plates.rear.w, [0, plates.rear.y, plates.rear.z], 0);
    const b = plates.brakes, lights = new Kit();
    for (const q of [-1, 1]) lights.box(b.w, 0.09, 0.05, '#ffffff', [q * b.x, b.y, b.z]);
    mesh(lights.geometry(), this.shell, this.brakeMat).castShadow = false;

    const wg = wheelKit(spec.wheelRadius, spec.wheelWidth, livery.accent, !!spec.bike).geometry();
    const spots: [number, number, number][] = spec.bike
      ? [[0, spec.frontZ, 0], [0, spec.rearZ, 2]]
      : [[-spec.halfTrack, spec.frontZ, 0], [spec.halfTrack, spec.frontZ, 1], [-spec.halfTrack, spec.rearZ, 2], [spec.halfTrack, spec.rearZ, 3]];
    for (const [x, z, i] of spots) {
      const yaw = new THREE.Group();
      yaw.position.set(x, 0, z);
      this.tilt.add(yaw);
      this.wheels.push({ yaw, spin: mesh(wg, yaw), i });
    }
    if (!spec.bike) {
      this.arms = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8), still({ color: '#ffffff', roughness: 0.45, metalness: 0.5 }), 12);
      const metal = new THREE.Color(METAL), acc = new THREE.Color(livery.accent);
      for (let i = 0; i < 12; i++) this.arms.setColorAt(i, i % 3 === 2 ? acc : metal);
      this.arms.castShadow = true;
      this.arms.frustumCulled = false;
      this.root.add(this.arms);
    }
    if (withCockpit) this.buildCockpit(livery, mesh);
  }

  private buildCockpit(L: Livery, mesh: (g: THREE.BufferGeometry, p: THREE.Object3D, m?: THREE.Material) => THREE.Mesh) {
    const s = this.spec, cp = this.cockpit, soft = '#5b554d', frame = '#48433c';
    const mat = still({ vertexColors: true, emissive: '#1a1713' });
    this.tilt.add(cp);
    cp.visible = false;
    // o interior foi desenhado para os olhos do Ultimate; os outros deslocam-no
    const eye = s.camera.eye, off: V = [0, eye[1] - 1.2, eye[2] - 0.14], k = new Kit(), wheel = new Kit();
    const column = new THREE.Group();
    if (s.bike) {
      k.bar([-0.44, 1.12, -0.42], [0.44, 1.12, -0.42], 0.02, frame).box(0.32, 0.05, 0.3, DARK, [0, 1.02, -0.52]).side([[0.42, 0.7], [0.7, 0.7], [0.76, 1.08], [0.56, 1.12]], 0.36, L.base);
      for (const q of [-1, 1]) {
        k.box(0.15, 0.05, 0.05, DARK, [q * 0.38, 1.12, -0.42]).box(0.16, 0.12, 0.05, L.accent, [q * 0.4, 1.13, -0.5]);
        k.bar([q * 0.38, 1.12, -0.38], [q * 0.44, 1.24, 0.02], 0.055, L.accent);
      }
    } else {
      const hood = s.id !== 'camiao' && s.id !== 'ssv';
      k.box(1.7, 0.8, 0.5, soft, [0, 0.55, -0.67]).box(0.7, 0.07, 0.4, frame, [-0.36, 0.97, -0.62]).box(1.7, 0.05, 1.6, DARK, [0, 0.15, 0.2]);
      k.box(1.7, 0.05, 1.2, frame, [0, 1.52, 0.22]);
      if (hood) k.side([[0.92, 0.84], [1.95, 0.7], [1.95, 0.5], [0.92, 0.5]], 1.7, L.base, 0).box(0.62, 0.02, 1, L.trim, [0, 0.79, -1.42], [-0.14, 0, 0]);
      k.bars([0.88, 0.84, -1], [0.76, 1.52, -0.36], 0.032, frame).bars([0.88, 0.9, 0.35], [0.76, 1.52, 0.35], 0.04, frame);
      for (const q of [-1, 1]) k.box(0.05, 0.42, 1.5, soft, [q * 0.86, 0.66, 0]);
      wheel.add(new THREE.TorusGeometry(0.17, 0.017, 6, 24), frame).box(0.33, 0.04, 0.02, METAL, [0, 0, 0]).box(0.025, 0.036, 0.037, L.accent, [0, 0.17, 0]);
      column.position.set(-0.34, 0.93, -0.32);
      column.rotation.x = -0.35;
      mesh(wheel.geometry(), this.steering, mat);
      column.add(this.steering);
      cp.add(column);
    }
    mesh(k.geometry(), cp, mat).castShadow = false;
    if (!s.bike) cp.position.set(...off);
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    this.screen = c.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(c);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const scr = mesh(new THREE.PlaneGeometry(0.3, 0.19), cp, screenMaterial(this.screenTex));
    const back = mesh(new THREE.BoxGeometry(0.33, 0.22, 0.03), cp, still({ color: DARK }));
    this.speedScreen = [scr, back];
    if (s.bike) {
      this.speedScreen.forEach((o, i) => {
        o.position.set(0, 1.05, -0.4 - i * 0.02);
        o.rotation.x = -0.9;
        o.scale.setScalar(0.62);
      });
    } else {
      scr.position.set(0.1, 1.1, -0.42);
      back.position.set(0.103, 1.098, -0.44);
      for (const o of this.speedScreen) o.rotation.set(-0.2, -0.22, 0);
    }
  }

  /** Suporte do roadbook: à direita do volante ou, na mota, por cima do guiador. */
  mountRoadbook(tex: THREE.Texture) {
    const h = this.spec.bike ? 0.34 : 0.4, w = (h * 720) / 860;
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMaterial(tex));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, h + 0.025, 0.02), still({ color: DARK }));
    b.position.z = -0.012;
    g.add(p, b);
    if (this.spec.bike) {
      g.position.set(0, 1.27, -0.52);
      g.rotation.x = -0.35;
    } else {
      g.position.set(0.07, 1.06, -0.38);
      g.rotation.set(-0.12, -0.3, 0);
      for (const o of this.speedScreen) o.position.x = 0.5;
    }
    this.cockpit.add(g);
  }

  dispose() {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const k = m.material as THREE.MeshStandardMaterial | undefined;
      k?.map?.dispose();
      k?.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }

  get lean() {
    return this.tilt.rotation.z;
  }

  setInterior(on: boolean) {
    this.cockpit.visible = on;
    this.shell.visible = !on;
    for (const w of this.wheels) w.spin.visible = !on || !this.spec.bike;
  }

  update(sim: Sim, dt: number) {
    for (const o of this.wheels) {
      const w = sim.wheels[o.i], len = this.spec.bike ? (w.len + sim.wheels[o.i + 1].len) / 2 : w.len;
      this.placeWheel(o, this.hardpointY - len, w.steer * (this.spec.bike ? 1.6 : 1), w.spin, Math.min(1, dt * 40));
    }
    this.tilt.rotation.z += (-sim.lean * (this.spec.bike ? 1 : 0) - this.tilt.rotation.z) * Math.min(1, dt * 9);
    this.steering.rotation.z = -sim.steerAngle * 4;
    this.linkArms();
  }

  /** Pose simplificada para os adversários: rodas no chão e a rodar. */
  updateGhost(spin: number, steer: number, lean: number) {
    for (const o of this.wheels) this.placeWheel(o, 0, o.i < 2 ? steer : 0, spin, 1);
    if (this.spec.bike) this.tilt.rotation.z = -lean;
    this.linkArms();
  }

  private placeWheel(o: { yaw: THREE.Group; spin: THREE.Mesh }, y: number, steer: number, spin: number, k: number) {
    o.yaw.position.y += (y - o.yaw.position.y) * k;
    o.yaw.rotation.y = -steer;
    o.spin.rotation.x = -spin;
  }

  private linkArms() {
    if (!this.arms) return;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), mid = new THREE.Vector3();
    const t = this.spec.halfTrack, n = t * 0.51, big = this.spec.wheelRadius / 0.47;
    let i = 0;
    const link = (r: number) => {
      const l = a.distanceTo(b);
      q.setFromUnitVectors(UP, s.copy(b).sub(a).divideScalar(l));
      m.compose(mid.copy(a).lerp(b, 0.5), q, s.set(r * big, l, r * big));
      this.arms!.setMatrixAt(i++, m);
    };
    for (const o of this.wheels) {
      const { x, y, z } = o.yaw.position, k = Math.sign(x);
      for (const dz of [-0.2, 0.2]) {
        a.set(k * n, 0.1, z + dz);
        b.set(x - k * 0.12, y - 0.03, z);
        link(0.032);
      }
      a.set(k * (n + 0.02), 0.6 * big, z + 0.12);
      b.set(x - k * 0.24, y, z + 0.04);
      link(0.05);
    }
    this.arms.instanceMatrix.needsUpdate = true;
  }

  setBrake(on: boolean) {
    this.brakeMat.color.set(on ? '#ff2a12' : '#5b120a');
    if (on) this.brakeMat.color.multiplyScalar(3); // acende o brilho do pós-processamento
  }

  drawScreen(speed: number, cap: number, gear: string) {
    const id = `${speed}|${cap}|${gear}`, x = this.screen;
    if (!x || !this.cockpit.visible || id === this.lastScreen) return;
    this.lastScreen = id;
    x.fillStyle = '#f4ecd9';
    x.fillRect(0, 0, 320, 200);
    x.fillStyle = '#1a1611';
    x.textBaseline = 'alphabetic';
    x.textAlign = 'left';
    x.font = '700 24px Arial, sans-serif';
    x.fillText('CAP', 16, 34);
    x.fillText('km/h', 16, 122);
    x.textAlign = 'right';
    x.font = '900 82px "Arial Narrow", Arial, sans-serif';
    x.fillText(String(cap).padStart(3, '0') + '°', 306, 82);
    x.fillText(String(speed), 306, 182);
    x.fillStyle = '#cf2f12';
    x.font = '900 48px Arial, sans-serif';
    x.textAlign = 'left';
    x.fillText(gear, 16, 182);
    x.fillStyle = '#1a1611';
    x.fillRect(0, 95, 320, 4);
    this.screenTex!.needsUpdate = true;
  }
}

/** O que a sessão pede a qualquer modelo de veículo. */
export type VehicleView = Pick<VehicleModel, 'root' | 'spec' | 'dirt' | 'dirtColor' | 'lean' | 'dispose' | 'setInterior' | 'update' | 'updateGhost' | 'setBrake' | 'drawScreen' | 'mountRoadbook'> & { lod?(d: number): void };
