import * as THREE from 'three';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { clamp } from '../core/math';
import { Noise2 } from '../core/noise';
import { hashCell, makeRng } from '../core/rng';
import { N_SURF, S } from '../data/surfaces';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Assets } from '../gfx/assets';
import { T, type N } from '../gfx/tsl';
import type { Flora, Palette } from './palette';
import { CHUNK, type Terrain, type TreeKind } from './terrain';
import type { Nearest } from './track';

const CELL = 32, RAD = Math.ceil(520 / CELL);
/** Células à volta, da mais próxima para a mais afastada: se um limite encher, falta só ao longe. */
const RING: [number, number, number][] = [];
for (let x = -RAD; x <= RAD; x++) for (let z = -RAD; z <= RAD; z++) if (Math.hypot(x, z) * CELL <= 520) RING.push([x, z, Math.hypot(x, z) * CELL]);
RING.sort((a, b) => a[2] - b[2]);
/** Passo com que se segue a rotação da câmara (rad), e raio dentro do qual nada se corta: as sombras de trás entram na imagem. */
const SECTOR = Math.PI / 12, ROUND = 70;

interface Kind { mesh: THREE.InstancedMesh; radius: number; cap: number; from: number }
interface CellData { m: Float32Array[]; c: Float32Array[] }

/** Tufo de lâminas curvas, escuras no pé e claras na ponta, algumas já caídas. */
function tuft(blades: number, h: number, spread: number, width: number, seed: number, seg = 3): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 40.2 + rng() * 0.9, r = rng() ** 0.7 * spread * 0.3, lean = spread * (0.25 + rng() ** 1.5 * 1.15);
    const hh = h * (0.5 + rng() * 0.6) * (1 - lean * 0.25), ca = Math.cos(a), sa = Math.sin(a), t = 0.78 + rng() * 0.44, old = rng() < 0.3 ? 0.55 : 1, tw = (rng() - 0.5) * 1.4;
    const ring = (k: number) => {
      const f = k / seg, d = r + lean * f ** 1.8, y = hh * (1 - (1 - f) ** 1.5) - lean * 0.35 * f ** 3, w = width * (1 - f ** 2.2) * (1 - 0.25 * (1 - f));
      const cb = Math.cos(a + tw * f), sb = Math.sin(a + tw * f);
      return [[ca * d - sb * w, y, sa * d + cb * w], [ca * d + sb * w, y, sa * d - cb * w]];
    };
    for (let k = 0; k < seg; k++) {
      const [A, B] = ring(k), [C, D] = ring(k + 1), tip = k === seg - 1;
      const sh = (q: number) => (0.32 + 0.85 * (q / seg)) * t * old;
      const put = (P: number[], q: number) => {
        pos.push(...P);
        nor.push(ca * 0.45, 0.89, sa * 0.45);
        col.push(sh(q), sh(q) * (old < 1 ? 0.9 : 1), sh(q) * (old < 1 ? 0.75 : 0.94));
      };
      put(A, k); put(B, k); put(C, k + 1);
      if (!tip) { put(C, k + 1); put(B, k); put(D, k + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Malha de um modelo importado, com a escala do nó já aplicada (as posições vêm compactadas). */
function baked(src: GLTF, name: string): { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial } {
  let o: THREE.Mesh | undefined;
  src.scene.updateMatrixWorld(true);
  src.scene.traverse((q) => {
    if ((q as THREE.Mesh).isMesh && (q.name === name || q.parent?.name === name)) o = q as THREE.Mesh;
  });
  if (!o) throw new Error(`Falta ${name} no cenário`);
  const from = o.geometry, g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const at = from.attributes[k];
    if (!at) continue;
    const n = at.itemSize, d = new Float32Array(at.count * n);
    for (let i = 0; i < at.count; i++) for (let j = 0; j < n; j++) d[i * n + j] = at.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(d, n));
  }
  g.setIndex(from.index);
  return { g: g.applyMatrix4(o.matrixWorld), m: o.material as THREE.MeshStandardMaterial };
}

/** Vegetação, pedras soltas e penedos em instâncias, por células em volta da câmara. */
export class Scatter {
  readonly group = new THREE.Group();
  private kinds: Kind[];
  private cells = new Map<string, CellData>();
  private last = '';
  private grass: THREE.Color;
  private moita: THREE.Color;
  private arid: boolean;
  private flora: Flora;
  private stone: THREE.Color;
  private ws = new Float32Array(N_SURF);
  private hit: Nearest = { dist: 0, s: 0, side: 0 };
  private patch: Noise2;

  constructor(private terrain: Terrain, pal: Palette, assets: Assets, quality: number) {
    this.patch = new Noise2(terrain.seed + 21);
    this.grass = new THREE.Color(pal.grass);
    this.flora = pal.flora;
    // a planta digitalizada já traz a cor: a região só lhe dá o tom. No deserto a folha é clara e acinzentada
    this.arid = pal.flora.tree !== 'sobreiro';
    this.moita = new THREE.Color(pal.flora.moitaTint).lerp(new THREE.Color(0.5, 0.5, 0.5), this.arid ? 0.45 : 0);
    this.moita.multiplyScalar((this.arid ? 1.8 : 0.66) / (this.moita.r * 0.2126 + this.moita.g * 0.7152 + this.moita.b * 0.0722));
    this.stone = new THREE.Color(pal.stone);
    // as fotografias já trazem a cor da rocha: a região só lhe muda o tom
    const ref = new THREE.Color('#8f7862');
    this.rockTint = new THREE.Color(this.stone.r / ref.r, this.stone.g / ref.g, this.stone.b / ref.b).lerp(new THREE.Color(1, 1, 1), 0.3);
    const veg = new MeshPhysicalNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, specularIntensity: 0.12 });
    this.sway(veg, 0.16);
    const photo = (n: string) => {
      const { g, m } = baked(assets.props, n);
      const c = new MeshStandardNodeMaterial({ map: m.map, normalMap: m.normalMap, roughness: 0.88, metalness: 0, side: m.side, alphaTest: m.alphaTest });
      if (n.startsWith('arbusto')) {
        // matos secos: menos verde, mais palha
        const t = T.texture(m.map!), l = T.luminance(t.rgb);
        c.colorNode = T.vec4(T.mix(T.vec3(l), t.rgb, 0.35).mul(T.vec3(1.25, 1.12, 0.86)), t.a);
        this.sway(c, 0.05);
      }
      return [g, c] as const;
    };
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, cap: number, radius: number, cast: boolean, from = -1): Kind => {
      const mesh = new THREE.InstancedMesh(g, m, cap);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.frustumCulled = false;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      return { mesh, radius, cap, from };
    };
    const near = quality === 0 ? 0 : 1;
    this.kinds = [
      mk(tuft(64, 0.62, 0.5, 0.0085, 3), veg, 900, 62, near > 0), // erva-camelo ao perto
      mk(tuft(20, 0.62, 0.5, 0.02, 3, 2), veg, 5000, 210, false, 62),
      mk(...photo('arbusto_0'), 120, 40, true), // matos
      mk(...photo('arbusto_1'), 260, 110, true, 40),
      mk(...photo('ramos_0'), 160, 70, true), // ramos secos
      mk(...photo('arbusto_2'), 1500, 250, false, 110),
    ];
    // plantas modeladas: cartões de folhas ao perto, poucos a média distância, fotografia de si próprias ao longe
    const shared = new Map<string, MeshStandardNodeMaterial>();
    const plant = (n: string, sway: number) => {
      const { g, m } = baked(assets.flora, n), key = `${m.name}${sway}`;
      let c = shared.get(key);
      if (!c) shared.set(key, (c = m.name.startsWith('casca') ? this.bark(m.map!) : this.leaves(m.map!, sway, m.name, near ? m.normalMap : null, this.arid && sway !== 0.012)));
      return [g, c] as const;
    };
    const F = pal.flora;
    if (F.tree || terrain.palms.length) {
      const set: [string, TreeKind][] = F.tree === 'sobreiro' ? [['sobreiro0', 'sobreiro'], ['sobreiro1', 'sobreiro']] : F.tree === 'acacia' ? [['acacia0', 'acacia']] : [];
      if (F.tree === 'palmeira' || terrain.palms.length) set.push(['palmeira0', 'palmeira']);
      const R0 = near ? 48 : 24, R1 = near ? 140 : 90;
      for (const [n, kind] of set) {
        (this.trees[kind] ??= []).push(this.kinds.length);
        this.kinds.push(
          mk(...plant(`${n}_0_casca`, 0), 130, R0, true), mk(...plant(`${n}_0_folha`, 0.012), 130, R0, true),
          mk(...plant(`${n}_1_casca`, 0), 700, R1, true, R0), mk(...plant(`${n}_1_folha`, 0.012), 700, R1, true, R0),
          mk(...plant(`${n}_2_longe`, 0), 4200, 520, near > 0, R1),
        );
      }
    }
    // tudo plantas digitalizadas: em Portugal a folha escura da aroeira faz de esteva; a moita mistura-a com espinheiro, que no deserto fica só
    const wet = F.tree === 'sobreiro', bush: [string, 'esteva' | 'moita'][] = [];
    if (F.esteva) bush.push(['aroeira', 'esteva']);
    if (F.moita) for (const n of wet ? ['aroeira', 'espinho'] : ['espinho']) bush.push([n, 'moita']);
    for (const [n, k] of bush) {
      (this.shrubs[k] ??= []).push(this.kinds.length);
      this.kinds.push(mk(...plant(`${n}_0_folha`, 0.05), 420, near ? 34 : 20, near > 0), mk(...plant(`${n}_1_folha`, 0.05), 1600, 105, near > 0, near ? 34 : 20), mk(...plant(`${n}_2_folha`, 0), 7000, 340, false, 105));
    }
    this.firstStone = this.kinds.length;
    for (let i = 0; i < 5; i++) this.kinds.push(mk(...photo(`pedra${i}_0`), 620, 36, near > 0), mk(...photo(`pedra${i}_1`), 2400, 120, false, 36));
    this.firstRock = this.kinds.length;
    // os penedos longe já não lançam sombra: não se distingue e poupa muitos triângulos
    for (let i = 0; i < 3; i++) this.kinds.push(mk(...photo(`penedo${i}_0`), 90, 64, true), mk(...photo(`penedo${i}_1`), 400, 190, true, 64), mk(...photo(`penedo${i}_2`), 900, 520, false, 190));
    // rocha à vista encostada às paredes íngremes: desfiladeiros, mesas e falésias da costa
    this.firstCliff = this.kinds.length;
    for (let i = 0; i < 3; i++) this.kinds.push(mk(...photo(`falesia${i}_0`), 70, near ? 90 : 45, near > 0), mk(...photo(`falesia${i}_1`), 300, 200, near > 0, near ? 90 : 45), mk(...photo(`falesia${i}_1`), 600, 520, false, 200));
  }

  /** Casca: com o sol baixo o vermelho da cortiça tirada ficava forte demais. */
  private bark(map: THREE.Texture): MeshStandardNodeMaterial {
    const m = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), t = T.texture(map).rgb;
    m.colorNode = T.vec4(T.mix(T.vec3(T.luminance(t)), t, 0.62).mul(1.15), 1);
    return m;
  }

  /** Folhas recortadas: normal da copa inteira, luz que atravessa contra o sol e recorte que não rareia ao longe. */
  private leaves(map: THREE.Texture, sway: number, name = 'folha', relief: THREE.Texture | null = null, dry = false): MeshStandardNodeMaterial {
    const m = new MeshPhysicalNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: name === 'folha' ? 0.72 : 0.85, metalness: 0, alphaTest: 0.42, specularIntensity: name === 'folha' ? 0.2 : 0.07 });
    const t = T.texture(map).bias(-0.8), px = T.uv().mul((map.image as { width: number }).width), lod = T.log2(T.max(T.length(T.dFdx(px)), T.length(T.dFdy(px))).max(1));
    // em janeiro as estevas não têm flor: o branco das pétalas passa a folha
    const drawn = name === 'folha', petal = T.smoothstep(0.3, 0.5, T.min(t.r, T.min(t.g, t.b))), leaf = drawn ? T.mix(t.rgb, T.vec3(0.11, 0.14, 0.06), petal) : dry ? T.mix(T.vec3(1.1, 1.02, 0.78).mul(T.luminance(t.rgb)), t.rgb, 0.3) : t.rgb;
    // as desenhadas são mais claras do que as fotografadas
    m.colorNode = T.vec4(drawn ? T.mix(T.vec3(T.luminance(leaf)), leaf, 0.85).mul(T.vec3(0.62, 0.6, 0.55)) : leaf.mul(T.vec3(1.12, 1.06, 1)), 1);
    m.opacityNode = t.a.mul(lod.mul(0.07).add(1));
    // a normal da copa nunca fica de costas para a câmara: senão o reflexo rasante branqueia as folhas
    const bump = relief ? T.normalMap(T.texture(relief), T.vec2(0.55, 0.55)) : T.normalViewGeometry, n = T.normalize(bump), v = T.positionViewDirection;
    m.normalNode = T.normalize(n.add(v.mul(T.float(0.25).sub(n.dot(v)).max(0))));
    // sombra com o mesmo recorte, lida sempre com detalhe
    m.maskShadowNode = T.texture(map).level(1).a.greaterThan(0.42);
    m.emissiveNode = leaf.mul(T.vertexColor().rgb).mul(T.vec3(1.15, 1.2, 0.5)).mul(T.dot(T.normalize(T.positionWorld.sub(T.cameraPosition)), this.uSun).max(0).pow(3).add(drawn ? 0.07 : 0.26)).mul(this.uBack).mul(drawn ? 0.42 : 0.5);
    if (sway) this.sway(m, sway);
    return m;
  }

  /** Direção do sol e força da luz atravessada pelas folhas. */
  readonly uSun: N = T.uniform(new THREE.Vector3(0, 1, 0));
  readonly uBack: N = T.uniform(0);
  private trees: Partial<Record<TreeKind, number[]>> = {};
  private shrubs: { esteva?: number[]; moita?: number[] } = {};
  private firstStone = 0;
  private firstRock = 0;
  private firstCliff = 0;
  private rockTint: THREE.Color;
  readonly uT: N = T.uniform(0);
  /** Balanço ao vento: mais nas pontas. */
  private sway(m: MeshStandardNodeMaterial, k: number) {
    const p: N = T.positionLocal, ph = p.x.mul(0.35).add(p.z.mul(0.27));
    const w = T.sin(this.uT.mul(2.1).add(ph)).add(T.sin(this.uT.mul(5.3).add(ph.mul(2))).mul(0.5)).mul(k).mul(T.positionGeometry.y.max(0));
    m.positionNode = p.add(T.vec3(w, 0, w.mul(0.5)));
  }

  /** Com câmara, só se desenha o que está perto ou à frente dela; refaz-se a cada 15° que ela roda. */
  update(x: number, z: number, cam?: THREE.PerspectiveCamera) {
    const ccx = Math.floor(x / CELL), ccz = Math.floor(z / CELL), e = cam?.matrixWorld.elements;
    const turn = e ? Math.round(Math.atan2(-e[8], -e[10]) / SECTOR) : 0, key = `${ccx},${ccz},${e ? turn : 'tudo'}`;
    if (key === this.last) return;
    this.last = key;
    const counts = this.kinds.map(() => 0), fx = Math.sin(turn * SECTOR), fz = Math.cos(turn * SECTOR);
    // meio ângulo de visão na horizontal, com folga para a rotação e o balanço
    const open = cam ? Math.atan(Math.tan((cam.getEffectiveFOV() * Math.PI) / 360) * cam.aspect) + SECTOR / 2 + 0.1 : Math.PI;
    for (const [dx, dz, d] of RING) {
      const k = `${ccx + dx},${ccz + dz}`;
      let cell = this.cells.get(k);
      if (!cell) this.cells.set(k, (cell = this.fill(ccx + dx, ccz + dz)));
      if (d > ROUND && Math.acos(clamp(((dx * fx + dz * fz) * CELL) / d, -1, 1)) > open + 23 / d) continue;
      for (let q = 0; q < this.kinds.length; q++) {
        const kind = this.kinds[q], n = cell.m[q].length / 16;
        if (d > kind.radius || d <= kind.from || counts[q] + n > kind.cap) continue;
        kind.mesh.instanceMatrix.array.set(cell.m[q], counts[q] * 16);
        kind.mesh.instanceColor!.array.set(cell.c[q], counts[q] * 3);
        counts[q] += n;
      }
    }
    this.kinds.forEach((k, q) => {
      k.mesh.count = counts[q];
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    });
    if (this.cells.size > 2200)
      for (const k of this.cells.keys()) {
        const [a, b] = k.split(',').map(Number);
        if (Math.hypot(a - ccx, b - ccz) > RAD + 3) this.cells.delete(k);
      }
  }

  private fill(cx: number, cz: number): CellData {
    const rng = makeRng(hashCell(this.terrain.seed + 1, cx, cz));
    const m: number[][] = this.kinds.map(() => []), c: number[][] = this.kinds.map(() => []);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    const put = (k: number, x: number, y: number, z: number, sx: number, sy: number, rot: number, r: number, g: number, b: number, tilt = 0) => {
      M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, rot, tilt * 0.6)), Sc.set(sx, sy, sx));
      m[k].push(...M.elements);
      c[k].push(r, g, b);
    };
    const t = this.terrain, ws = this.ws;
    const RT = this.rockTint;
    const stone1 = (x: number, z: number, s: number, rot: number, v: number) => {
      const k = this.firstStone + Math.floor(rng() * 5) * 2, y = t.height(x, z) - s * 0.05, til = (rng() - 0.5) * 0.5, sy = s * (0.7 + rng() * 0.4);
      for (const q of [k, k + 1]) put(q, x, y, z, s, sy, rot, RT.r * v, RT.g * v, RT.b * v, til);
    };
    for (let i = 0; i < 58; i++) {
      const x = (cx + rng()) * CELL, z = (cz + rng()) * CELL;
      const a = rng(), b = rng(), F = this.flora, rot = rng() * 6.283;
      if (t.trackMark(x, z) > 0.05) continue;
      t.weights(x, z, ws);
      if (ws[S.agua] > 0.03) continue;
      const v = 0.8 + b * 0.35;
      const sandy = ws[S.duna] + ws[S.areiaMole], firm = ws[S.areiaDura], grav = ws[S.gravilha], stone = ws[S.pedra];
      const gr = (grav * 0.17 + firm * 0.3 + sandy * 0.02 + stone * 0.05) * F.grass, dr = gr + (grav * 0.035 + firm * 0.03 + stone * 0.01) * F.dry;
      if (a < gr) {
        const s = 0.6 + b * 0.8, y = t.height(x, z) - 0.03, sy = s * (0.8 + rng() * 0.4);
        for (const q of [0, 1]) put(q, x, y, z, s, sy, rot, this.grass.r * v, this.grass.g * v, this.grass.b * v);
      } else if (a < dr) {
        const s = 0.8 + b * 1, y = t.height(x, z) - 0.04, w = v * 1.05;
        for (const q of [2, 3, 5]) put(q, x, y, z, s, s, rot, w, w, w);
      } else if (a < dr + grav * 0.01 + firm * 0.01) put(4, x, t.height(x, z) - 0.02, z, 0.7 + b, 0.7 + b, rot, 1, 0.97, 0.92);
      else if (a > 1 - (grav * 0.4 + stone * 0.8 + firm * 0.05 * Math.max(1, F.stones)) * Math.min(1.2, F.stones)) stone1(x, z, 0.09 + b * b * 0.26, rot, v);
    }
    // estevas e moitas em manchas, fora da areia solta e da pista
    for (const [n, tint] of [['esteva', null], ['moita', this.moita]] as const) {
      const list = this.shrubs[n];
      if (!list) continue;
      const want = this.flora[n] * (1.4 * Math.max(0, 1 + this.patch.get(cx * 0.31 + (tint ? 40 : 0), cz * 0.31) * 1.9)), N = Math.floor(want + rng());
      for (let i = 0; i < N; i++) {
        const gx = (cx + rng()) * CELL, gz = (cz + rng()) * CELL, b = rng(), rot = rng() * 6.283;
        if (t.trackMark(gx, gz) > 0.02 || t.track.nearest(gx, gz, this.hit).dist < 6) continue;
        t.weights(gx, gz, ws);
        if (ws[S.agua] > 0.1 || rng() < (ws[S.duna] + ws[S.areiaMole]) * 1.3) continue;
        const s = tint ? 0.45 + b * 0.7 : 0.4 + b * 0.55, v = 0.82 + rng() * 0.36, low = this.arid ? 0.58 : 1, y = t.height(gx, gz) - (this.arid ? 0.16 * s : 0.06);
        const k0 = list[Math.floor(rot * 53) % list.length];
        for (const q of [k0, k0 + 1, k0 + 2]) put(q, gx, y, gz, s * (this.arid ? 1.15 : 1), s * (0.85 + b * 0.25) * low, rot, (tint?.r ?? 1) * v, (tint?.g ?? 1) * v, (tint?.b ?? 1) * v);
      }
    }
    // bermas: o que os pneus atiram para fora e o que lá cresce. É o que passa depressa ao lado e dá a velocidade
    const mid = t.track.nearest((cx + 0.5) * CELL, (cz + 0.5) * CELL, this.hit);
    if (mid.dist < 26) {
      const s0 = mid.s, F = this.flora;
      for (let i = 0; i < 300; i++) {
        const p = t.track.pointAt(s0 + (rng() - 0.5) * 50), u = rng(), v = rng(), side = rng() < 0.5 ? -1 : 1, lat = side * (2.6 + 6 * rng()), x = p.x - p.dz * lat, z = p.z + p.dx * lat;
        if (Math.floor(x / CELL) !== cx || Math.floor(z / CELL) !== cz) continue;
        const mark = t.trackMark(x, z);
        if (mark > 0.5) continue;
        t.weights(x, z, ws);
        const sand = ws[S.duna] + ws[S.areiaMole];
        if (ws[S.agua] > 0.05 || rng() < sand * 1.4) continue;
        const rot = rng() * 6.283, tone = 0.78 + v * 0.35;
        if (mark < 0.2 && u < 0.3 * F.grass * (ws[S.pedra] * 0.4 + ws[S.gravilha] + ws[S.areiaDura] * 0.8)) {
          const h = 0.35 + v * 0.55, y = t.height(x, z) - 0.03;
          for (const q of [0, 1]) put(q, x, y, z, h, h * (0.8 + rng() * 0.5), rot, this.grass.r * tone, this.grass.g * tone, this.grass.b * tone);
        } else if (u > 0.25) stone1(x, z, 0.03 + v ** 4 * 0.2 * F.stones ** 0.5, rot, tone);
      }
    }
    // pedras em manchas: dezenas juntas e depois chão limpo
    for (let g = 0; g < 7 * this.flora.stones; g++) {
      const gx = (cx + rng()) * CELL, gz = (cz + rng()) * CELL, n = 4 + rng() * 15, r = 1.5 + rng() * 4.5;
      t.weights(gx, gz, ws);
      const many = n * Math.min(1, ws[S.gravilha] * 0.9 + ws[S.pedra] * 1.3 + ws[S.areiaDura] * 0.12);
      for (let i = 0; i < many; i++) {
        const a = rng() * 6.283, d = r * Math.sqrt(rng()), x = gx + Math.cos(a) * d, z = gz + Math.sin(a) * d, b = rng(), mark = t.trackMark(x, z);
        const s = 0.025 + b ** 3 * 0.16;
        if (mark > 0.4 && s > 0.05) continue;
        stone1(x, z, s, rng() * 6.283, 0.8 + rng() * 0.35);
      }
    }
    // cada célula desenha a sua parte dos penedos do bloco de física
    const bx = Math.floor((cx * CELL) / CHUNK), bz = Math.floor((cz * CELL) / CHUNK);
    for (const b of t.boulders(bx, bz)) {
      if (Math.floor(b.x / CELL) !== cx || Math.floor(b.z / CELL) !== cz) continue;
      const v = 0.85 + (b.rot / 6.283) * 0.3;
      const k = this.firstRock + (Math.floor(b.rot * 97) % 3) * 3;
      for (const q of [k, k + 1, k + 2]) put(q, b.x, b.y - b.r * 0.1, b.z, b.r * 1.12, b.r * 1.15, b.rot, RT.r * v, RT.g * v, RT.b * v);
    }
    // só vale a pena procurar nas células com encosta: uma grelha larga diz quais são
    let relief = 0;
    const grid = [0, 1, 2, 3, 4].map((a) => [0, 1, 2, 3, 4].map((b) => t.height((cx + a / 4) * CELL, (cz + b / 4) * CELL)));
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) relief = Math.max(relief, Math.hypot(grid[a + 1][b] - grid[a][b], grid[a][b + 1] - grid[a][b]) / (CELL / 4));
    for (let i = 0, N = relief > 0.3 ? 34 : 0; i < N; i++) {
      const x = (cx + rng()) * CELL, z = (cz + rng()) * CELL, k = Math.floor(rng() * 3), u = rng(), v = 0.85 + rng() * 0.3;
      const gx = (t.height(x + 3, z) - t.height(x - 3, z)) / 6, gz = (t.height(x, z + 3) - t.height(x, z - 3)) / 6, up = Math.hypot(gx, gz);
      if (up < 0.5 || rng() > (up - 0.42) * 3) continue;
      t.weights(x, z, ws);
      if (ws[S.duna] + ws[S.areiaMole] > 0.25 || t.trackMark(x, z) > 0 || t.track.nearest(x, z, this.hit).dist < 16) continue;
      // de costas para a encosta, deitada com ela e com a base enterrada
      const size = [0.62, 1.15, 1.6][k] * (0.7 + u * 0.6), lean = Math.max(0, 1.25 - Math.atan(up)) * 0.55, rot = Math.atan2(-gx, -gz) + (v - 1) * 1.2;
      // a encosta tem de continuar por trás e dos dois lados: no topo ou numa esquina a rocha ficava pendurada
      const y = t.height(x, z), half = [8, 3.4, 2][k] * size, ox = gz / up, oz = -gx / up, back = t.height(x + (gx / up) * 4.5 * size, z + (gz / up) * 4.5 * size) - y;
      if (back < 2.1 * size || Math.max(Math.abs(t.height(x + ox * half, z + oz * half) - y), Math.abs(t.height(x - ox * half, z - oz * half) - y)) > 1.5 * size) continue;
      M.compose(P.set(x, y - size * [2.1, 1.5, 1.1][k], z), Q.setFromEuler(E.set(-lean, rot, (u - 0.5) * 0.12, 'YXZ')), Sc.set(size, size * (0.9 + v * 0.15), size));
      E.order = 'XYZ';
      for (const q of [0, 1, 2]) {
        m[this.firstCliff + k * 3 + q].push(...M.elements);
        c[this.firstCliff + k * 3 + q].push(RT.r * v, RT.g * v, RT.b * v);
      }
    }
    const tree = (kind: TreeKind, x: number, z: number, size: number, rot: number) => {
      if (Math.floor(x / CELL) !== cx || Math.floor(z / CELL) !== cz) return;
      const list = this.trees[kind];
      if (!list) return;
      const k0 = list[Math.floor(rot * 61) % list.length], y = t.height(x, z) - 0.1, v = 0.82 + ((rot * 7) % 1) * 0.34, w = 0.94 + ((rot * 13) % 1) * 0.12;
      for (let q = 0; q < 5; q++) {
        const bark = q === 0 || q === 2, far = q === 4 ? 0.74 : 1, c = bark ? 1 : v * far; // de longe contam as folhas à sombra
        put(k0 + q, x, y, z, size, size * w, rot, bark ? 1 : c * 1.04, c, bark ? 1 : c * 0.9);
      }
    };
    for (const b of t.trees(bx, bz)) tree(b.kind, b.x, b.z, b.kind === 'palmeira' ? 0.35 + b.h / 11 : 0.5 + b.h * 0.13, b.rot);
    for (const p of t.palms) tree('palmeira', p.x, p.z, 0.35 + p.h / 11, p.rot);
    return { m: m.map((a) => new Float32Array(a)), c: c.map((a) => new Float32Array(a)) };
  }
}
