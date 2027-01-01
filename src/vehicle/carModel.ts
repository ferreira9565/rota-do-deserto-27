import * as THREE from 'three';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import type { VehicleSpec } from '../data/vehicles';
import { assetUrl, type Assets } from '../gfx/assets';
import { movingMrt } from '../gfx/motion';
import { noiseTexture } from '../gfx/noise';
import { screenLevel } from '../gfx/post';
import { T, type N } from '../gfx/tsl';
import type { Sim } from '../physics/sim';
import { screenMaterial, type Livery } from './vehicleModel';

/** Posições dos decalques no atlas de 4 × 2, iguais às do modelo. */
const ATLAS = ['numero', 'kharif', 'alisio', 'duna', 'rota27', 'mare', 'xistral', 'rali'];
/** Chapa clara por trás das marcas escuras que vão sobre fundo escuro. */
const PLATE = new Set(['kharif', 'duna', 'mare']);
/** Peças que se repetem ou se mexem: entram por canto, não com a carroçaria. */
const LOOSE = new Set(['roda', 'roda_longe', 'travao', 'braco_inf', 'braco_sup', 'amort_corpo', 'amort_haste', 'mola', 'semieixo', 'tirante', 'volante', 'braco_cima', 'antebraco', 'mao', 'longe1', 'longe2']);
const INSIDE = new Set(['interior', 'bancos', 'navegador', 'piloto', 'piloto_cabeca', 'ecra_dados', 'ecra_roadbook', 'ecra_nav']);
/** Peças pequenas ou interiores cuja sombra não se vê. */
const NO_SHADOW = new Set(['dentro', 'piloto_cabeca', 'volante', 'mao', 'braco_cima', 'antebraco', 'amort_haste', 'mola', 'tirante', 'travao']);
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
/** Pontos da suspensão no chassis, lado direito (m). */
const SUSP = { low: [0.36, -0.02], top: [0.44, 0.2], damper: [0.58, 0.6], shaft: [0.18, 0.02], rack: [0.36, 0.05] };
const ARM = [0.3, 0.27];

/** Classe de desenho: tudo o que é simples partilha um só material, com a cor escolhida por vértice. */
type Kind = 'simples' | 'pintura' | 'decalque' | 'vidro' | 'ecra';
type Part = { geometry: THREE.BufferGeometry; kind: Kind }[];
let parts: Map<string, Part> | null = null;
let svgs: Map<string, HTMLImageElement> | null = null;

const kindOf = (m: string): Kind => (m.startsWith('ecra_') ? 'ecra' : m === 'pintura' || m === 'decalque' || m === 'vidro' ? m : 'simples');

/** Junta malhas com os mesmos atributos numa só. */
function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  const out = new THREE.BufferGeometry(), nv = list.reduce((n, g) => n + g.attributes.position.count, 0), ni = list.reduce((n, g) => n + g.index!.count, 0);
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['aAo', 1], ['aMat', 1]] as const) {
    const d = new Float32Array(nv * w);
    let o = 0;
    for (const g of list) {
      d.set(g.attributes[k].array as Float32Array, o);
      o += g.attributes.position.count * w;
    }
    out.setAttribute(k, new THREE.BufferAttribute(d, w));
  }
  const idx = new Uint32Array(ni);
  let o = 0, base = 0;
  for (const g of list) {
    const s = g.index!.array;
    for (let i = 0; i < s.length; i++) idx[o++] = s[i] + base;
    base += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** Lê o GLB uma vez: posições em metros, já com a transformação de cada nó. As peças fixas juntam-se em `fora` e `dentro`. */
function readParts(a: Assets): Map<string, Part> {
  if (parts) return parts;
  const bins = new Map<string, Map<Kind, THREE.BufferGeometry[]>>();
  const root = a.car!.scene;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // o carregador parte cada nó por material: o nome do nó é o do pai
    let n: THREE.Object3D = m;
    while (n.parent && n.parent !== root) n = n.parent;
    const g = new THREE.BufferGeometry(), count = m.geometry.attributes.position.count, name = (m.material as THREE.Material).name, kind = kindOf(name);
    for (const [k, to, w] of [['position', 'position', 3], ['normal', 'normal', 3], ['uv', 'uv', 2], ['color', 'aAo', 1]] as const) {
      const s = m.geometry.attributes[k], d = new Float32Array(count * w);
      if (k === 'color' && (!s || name === 'espelho')) d.fill(1);
      else if (s) for (let i = 0; i < count; i++) for (let j = 0; j < w; j++) d[i * w + j] = s.getComponent(i, j);
      if (k === 'uv') for (let i = 1; i < d.length; i += 2) d[i] = 1 - d[i];
      g.setAttribute(to, new THREE.BufferAttribute(d, w));
    }
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(count).fill(Math.max(0, SIMPLE.indexOf(name))), 1));
    g.setIndex(m.geometry.index);
    g.applyMatrix4(m.matrixWorld);
    const node = LOOSE.has(n.name) || n.name === 'piloto_cabeca' || n.name.startsWith('ecra_') ? n.name : INSIDE.has(n.name) ? 'dentro' : 'fora';
    const bin = bins.get(node) ?? new Map<Kind, THREE.BufferGeometry[]>();
    bin.set(kind, [...(bin.get(kind) ?? []), g]);
    bins.set(node, bin);
  });
  parts = new Map([...bins].map(([n, b]) => [n, [...b].map(([kind, l]) => ({ kind, geometry: merge(l) }))]));
  return parts;
}

/** Marcas originais em SVG, lidas antes do primeiro carro. */
export async function loadBrands() {
  svgs = new Map();
  await Promise.all(
    [...ATLAS.slice(1), 'nortada', 'tamarix', 'penedal'].map(async (n) => {
      const i = new Image();
      i.src = assetUrl(`marcas/${n}.svg`, 'image/svg+xml');
      await i.decode().catch(() => undefined);
      svgs!.set(n, i);
    }),
  );
}

function atlas(num: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = 2048;
  c.height = 1024;
  ATLAS.forEach((n, i) => {
    const ox = (i % 4) * 512, oy = (i >> 2) * 512, img = svgs?.get(n);
    if (n === 'numero') {
      x.fillStyle = '#fbf8ef';
      x.fillRect(ox, oy, 512, 512);
      x.fillStyle = '#16130f';
      x.fillRect(ox, oy + 430, 512, 82);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = '900 420px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif';
      x.fillText(String(num), ox + 256, oy + 232, 480);
      x.fillStyle = '#fbf8ef';
      x.font = '900 54px "Arial Narrow", Arial, sans-serif';
      x.fillText('RALI 2027', ox + 256, oy + 474, 470);
    } else if (img?.width) {
      if (PLATE.has(n)) {
        x.fillStyle = '#f4ecd9';
        x.beginPath();
        x.roundRect(ox + 6, oy + 6, 500, 500, 34);
        x.fill();
      }
      x.drawImage(img, 0, n === 'rali' ? 72 : 40, 512, n === 'rali' ? 112 : 176, ox, oy, 512, 512);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Cor, rugosidade, metal e verniz de cada material simples. */
const LOOK: Record<string, [string, number, number, number?]> = {
  carbono: ['#17181a', 0.42, 0, 0.6], plastico: ['#1b1b1b', 0.62, 0], borracha: ['#1a1917', 0.93, 0], aluminio: ['#b9b8b2', 0.38, 1], aco: ['#7d7c78', 0.34, 1],
  jante: ['#26272a', 0.38, 0.85, 0.5], anel: ['#c8431c', 0.36, 0.7], laranja: ['#d9541c', 0.55, 0], mola_cor: ['#d9541c', 0.4, 0, 0.6], disco: ['#8d8b86', 0.3, 1],
  fato: ['#1f3c46', 0.92, 0], cinto: ['#a8281a', 0.85, 0], capacete: ['#efe5cf', 0.3, 0, 1], viseira: ['#0c0e10', 0.06, 0.6, 1], luva: ['#1d1c1b', 0.9, 0], painel: ['#181716', 0.95, 0], tecido: ['#232326', 1, 0],
  espuma: ['#46443f', 1, 0], gaiola: ['#b9b3a4', 0.45, 0], camurca: ['#151414', 1, 0], branco: ['#e9e4d6', 0.5, 0], espelho: ['#f2f2f2', 0.03, 1], azul: ['#2352a0', 0.5, 0], verde: ['#2e8b4a', 0.5, 0], vermelho: ['#b52218', 0.4, 0, 0.6],
  mostrador: ['#e9e4d6', 0.5, 0], luz_aviso: ['#1c6b35', 0.3, 0], farol: ['#d5d8da', 0.08, 0.6, 1], luz_travao: ['#8c0f0a', 0.15, 0, 1], luz_presenca: ['#8c0f0a', 0.15, 0, 1],
};
const SIMPLE = Object.keys(LOOK);
const CLOTH = new Set(['painel', 'tecido', 'espuma', 'gaiola', 'camurca', 'fato', 'luva', 'cinto', 'mostrador']);

/** Carro importado do Blender: peças animadas pela física, pintura por equipa, pó, vidro e ecrãs. */
export class CarModel {
  readonly root = new THREE.Group();
  readonly dirt = { value: 0.15 };
  readonly dirtColor = { value: new THREE.Color('#b79a78') };
  readonly lean = 0;
  private uDirt: N = T.uniform(0.15);
  private uDirtCol: N = T.uniform(this.dirtColor.value);
  private uBrake: N = T.uniform(0);
  private near = new THREE.Group();
  private far: THREE.Group[] = [];
  private inside = new THREE.Group();
  private interior = false;
  private mats = new Map<Kind, THREE.Material>();
  private corners: { q: number; z: number; i: number; hub: THREE.Group; wheel: THREE.Group; wheelFar: THREE.Group; y: number; low: THREE.Group; top: THREE.Group; shaft: THREE.Group; rod: THREE.Group | null; dampers: { body: THREE.Group; spring: THREE.Group; rod: THREE.Group; z: number }[] }[] = [];
  private column = new THREE.Group();
  private wheelSpin = new THREE.Group();
  private grip = new THREE.Group();
  private arms: { q: number; upper: THREE.Group; fore: THREE.Group; wrist: THREE.Object3D }[] = [];
  private head: THREE.Object3D | null = null;
  private screens: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }[] = [];
  private lastScreen = '';
  private decals: THREE.CanvasTexture;

  constructor(readonly spec: VehicleSpec, private hardpointY: number, private livery: Livery, private a: Assets) {
    this.decals = atlas(livery.num);
    const all = readParts(a), make = (n: string, to: THREE.Object3D) => {
      const g = new THREE.Group();
      for (const p of all.get(n) ?? []) {
        const m = new THREE.Mesh(p.geometry, this.material(p.kind)), see = p.kind === 'vidro';
        m.castShadow = (p.kind === 'simples' || p.kind === 'pintura') && !NO_SHADOW.has(n);
        m.receiveShadow = !see;
        if (see) m.renderOrder = 3;
        if (p.kind === 'decalque') m.renderOrder = 1;
        g.add(m);
      }
      to.add(g);
      return g;
    };
    this.root.add(this.near);
    this.near.add(this.inside);
    make('fora', this.near);
    make('dentro', this.inside);
    this.head = make('piloto_cabeca', this.inside);
    for (const n of ['longe1', 'longe2']) {
      const g = make(n, this.root);
      g.visible = false;
      this.far.push(g);
    }
    for (const [i, x, z] of [[0, -1, spec.frontZ], [1, 1, spec.frontZ], [2, -1, spec.rearZ], [3, 1, spec.rearZ]]) {
      const hub = new THREE.Group(), side = new THREE.Group();
      hub.position.set(x * spec.halfTrack, 0, z);
      if (x < 0) side.rotation.y = Math.PI;
      hub.add(side);
      make('travao', side);
      const wheel = make('roda', side), wheelFar = make('roda_longe', side);
      wheelFar.visible = false;
      this.root.add(hub);
      const arm = (n: string) => make(n, this.near);
      this.corners.push({
        q: x, z, i, hub, wheel, wheelFar, y: 0, low: arm('braco_inf'), top: arm('braco_sup'), shaft: arm('semieixo'), rod: i < 2 ? arm('tirante') : null,
        dampers: [-0.13, 0.13].map((d) => ({ body: arm('amort_corpo'), spring: arm('mola'), rod: arm('amort_haste'), z: d })),
      });
    }
    // volante, mãos e braços
    this.column.position.set(-0.36, 0.93, -0.335);
    this.column.rotation.x = -0.35;
    this.column.add(this.wheelSpin, this.grip);
    make('volante', this.wheelSpin);
    this.inside.add(this.column);
    for (const q of [-1, 1]) {
      const hand = make('mao', this.grip);
      hand.position.set(q * 0.168, 0.02, 0);
      hand.scale.x = q;
      const wrist = new THREE.Object3D();
      wrist.position.set(q * 0.222, -0.022, 0.066);
      this.grip.add(wrist);
      this.arms.push({ q, upper: make('braco_cima', this.inside), fore: make('antebraco', this.inside), wrist });
    }
    for (const [n, w, h] of [['ecra_dados', 360, 226], ['ecra_nav', 360, 244]] as const) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.screens.push({ ctx: c.getContext('2d')!, tex });
      for (const p of all.get(n) ?? []) this.inside.add(new THREE.Mesh(p.geometry, screenMaterial(tex)));
    }
    this.drawScreen(0, 0, 'N', true);
    this.linkAll();
    this.reach();
  }

  // ------------------------------------------------------------------ materiais

  /** Pó acumulado: em baixo, atrás das rodas e no que está virado para cima. */
  private film(amount: N): N {
    const P: N = T.positionGeometry, n = T.normalGeometry, tx = noiseTexture();
    const a = T.texture(tx, P.xz.mul(0.37)).x.mul(T.abs(n.y)).add(T.texture(tx, P.zy.mul(0.37)).x.mul(T.abs(n.x))).add(T.texture(tx, P.xy.mul(0.37)).x.mul(T.abs(n.z)));
    const f = T.texture(tx, P.zy.add(P.x).mul(1.9)).y;
    const low = T.smoothstep(0.75, -0.1, P.y), wake = T.smoothstep(0.95, 0.1, T.abs(P.z.abs().sub(1.5)).sub(0.45)).mul(T.smoothstep(0.9, 0, P.y)), rear = T.smoothstep(1.7, 2.1, P.z);
    const k = low.mul(0.55).add(wake.mul(0.35)).add(rear.mul(0.55)).add(n.y.max(0).mul(0.42)).add(0.14);
    return this.uDirt.mul(k).mul(a.mul(0.7).add(f.mul(0.3)).add(0.5)).mul(amount).clamp(0, 0.9);
  }

  private material(name: Kind): THREE.Material {
    const old = this.mats.get(name);
    if (old) return old;
    const m = this.makeMaterial(name);
    m.name = name;
    m.mrtNode = movingMrt();
    this.mats.set(name, m);
    return m;
  }

  private makeMaterial(name: Kind): MeshStandardNodeMaterial {
    const ao = T.attribute('aAo', 'float'), m = new MeshPhysicalNodeMaterial();
    m.aoNode = ao;
    m.side = THREE.DoubleSide;
    if (name === 'vidro') {
      const P: N = T.positionGeometry, f = this.film(0.75);
      // a escova deixa um leque limpo no para-brisas
      const d = P.sub(T.vec3(-0.14, 0.96, -0.94)).length(), swept = T.smoothstep(0.02, -0.02, T.abs(d.sub(0.36)).sub(0.24)).mul(T.step(P.z, -0.1)).mul(T.smoothstep(0.62, 0.6, P.x.abs()));
      const dust = f.mul(T.mix(T.float(1), T.float(0.12), swept)).mul(0.8);
      m.transparent = true;
      m.depthWrite = false;
      m.side = THREE.DoubleSide;
      m.colorNode = T.mix(T.vec3(0.012, 0.016, 0.017), this.uDirtCol, T.smoothstep(0.02, 0.4, dust));
      m.roughnessNode = T.mix(0.03, 0.9, dust);
      const fres = T.pow(T.normalView.dot(T.positionViewDirection).abs().oneMinus(), 4);
      m.opacityNode = T.float(0.16).add(fres.mul(0.55)).add(dust).clamp(0, 0.95);
      m.aoNode = null;
      return m;
    }
    const wear = (base: N, rough: N, metal: N, coat: N, much: N, tone: N, grain: N) => {
      const g = this.film(much).toVar();
      m.colorNode = T.mix(base.mul(grain.mul(tone).add(1)), this.uDirtCol, g).mul(ao.mul(0.55).add(0.45));
      m.roughnessNode = T.mix(rough.add(grain.mul(0.12)), 0.95, g).clamp(0.03, 1);
      m.metalnessNode = metal.mul(g.oneMinus());
      m.clearcoatNode = coat.mul(g.mul(1.6).oneMinus().clamp(0, 1));
      m.clearcoatRoughnessNode = T.float(0.1).add(g.mul(0.5));
    };
    const P: N = T.positionGeometry, speck = T.texture(noiseTexture(), P.xy.add(P.z).mul(3.7)).z.sub(0.5), F = T.float;
    if (name === 'pintura') {
      wear(this.paint(), F(0.4), F(0), F(1), F(1), F(0.03), speck);
      return m;
    }
    if (name === 'decalque') {
      m.side = THREE.FrontSide;
      const t = T.texture(this.decals);
      wear(t.rgb, F(0.4), F(0), F(0.8), F(1), F(0.03), speck);
      m.opacityNode = t.a;
      m.transparent = true;
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
      return m;
    }
    // materiais simples: duas tabelas lidas pelo índice do vértice
    const L = this.livery, own: Record<string, string> = { anel: L.accent, mola_cor: L.accent, laranja: L.accent, fato: L.trim, capacete: L.base };
    const k = T.attribute('aMat', 'float').add(0.5).toInt().toVar();
    const cols = T.uniformArray(SIMPLE.map((n) => { const c = new THREE.Color(own[n] ?? LOOK[n][0]); return new THREE.Vector4(c.r, c.g, c.b, CLOTH.has(n) ? 0.5 : 0.18); }), 'vec4').element(k).toVar();
    const props = T.uniformArray(SIMPLE.map((n) => new THREE.Vector4(LOOK[n][1], LOOK[n][2], LOOK[n][3] ?? 0, CLOTH.has(n) ? 0.15 : n === 'borracha' ? 1.25 : n === 'espelho' ? 0.1 : 1.1)), 'vec4').element(k).toVar();
    wear(cols.rgb, props.x, props.y, props.z, props.w, cols.w, speck);
    const is = (n: string) => T.select(k.equal(SIMPLE.indexOf(n)), 1, 0);
    m.emissiveNode = T.vec3(1, 0.95, 0.84).mul(1.4).mul(is('farol'))
      .add(T.vec3(1, 0.05, 0.02).mul(is('luz_travao').mul(this.uBrake.mul(7).add(0.05)).add(is('luz_presenca').mul(0.7))))
      .add(T.vec3(0.1, 1, 0.3).mul(screenLevel).mul(is('luz_aviso')));
    return m;
  }

  /** Pintura desenhada por funções da posição: arestas nítidas a qualquer distância. */
  private paint(): N {
    const P: N = T.positionGeometry, u = P.z.negate(), ax = P.x.abs(), y = P.y, col = (h: string) => { const c = new THREE.Color(h); return T.vec3(c.r, c.g, c.b); };
    const aa = (d: N) => T.smoothstep(T.fwidth(d).negate(), T.fwidth(d), d), band = (d: N, a: number, b: number) => aa(d.sub(a)).mul(aa(d.negate().add(b)));
    const A = col(this.livery.accent), Z = col(this.livery.trim), v = this.livery.num % 3;
    let c: N = col(this.livery.base);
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
    c = T.mix(c, Z, aa(u.sub(1.99)).mul(aa(y.sub(0.62))));
    return c;
  }

  // ------------------------------------------------------------------ animação

  /** Peça com o eixo +x entre dois pontos, esticada ao comprimento. */
  private stretch(g: THREE.Group, ax: number, ay: number, bx: number, by: number, z: number) {
    g.position.set(ax, ay, z);
    g.rotation.z = Math.atan2(by - ay, bx - ax);
    g.scale.x = Math.hypot(bx - ax, by - ay);
  }

  private v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  private linkAll() {
    const [a, b, d] = this.v;
    for (const c of this.corners) {
      const { q, z } = c, y = c.hub.position.y, hx = q * (this.spec.halfTrack - 0.13);
      this.stretch(c.low, q * SUSP.low[0], SUSP.low[1], hx, y - 0.12, z);
      this.stretch(c.top, q * SUSP.top[0], SUSP.top[1], hx, y + 0.13, z);
      this.stretch(c.shaft, q * SUSP.shaft[0], SUSP.shaft[1], q * (this.spec.halfTrack - 0.1), y, z);
      if (c.rod) this.stretch(c.rod, q * SUSP.rack[0], SUSP.rack[1], hx, y + 0.02, z + 0.17);
      for (const k of c.dampers) {
        a.set(q * SUSP.damper[0], SUSP.damper[1], z + k.z);
        b.set(q * 0.74, y - 0.07, z + k.z * 0.8);
        d.copy(b).sub(a);
        const l = d.length();
        d.divideScalar(l);
        k.body.position.copy(a);
        k.spring.position.copy(a).addScaledVector(d, 0.02);
        k.body.quaternion.setFromUnitVectors(DOWN, d);
        k.spring.quaternion.copy(k.body.quaternion);
        k.spring.scale.y = l - 0.08;
        k.rod.position.copy(b);
        k.rod.quaternion.setFromUnitVectors(UP, d.negate());
      }
    }
  }

  /** Braços do piloto: dois ossos entre o ombro e o pulso, cotovelo para baixo e para fora. */
  private reach() {
    const [s, w, d, e, p] = this.v;
    this.column.updateMatrix();
    this.grip.updateMatrix();
    for (const o of this.arms) {
      s.set(-0.36 + o.q * 0.205, 0.95, 0.17);
      w.copy(o.wrist.position).applyMatrix4(this.grip.matrix).applyMatrix4(this.column.matrix);
      d.copy(w).sub(s);
      const l = Math.min(d.length(), ARM[0] + ARM[1] - 0.004);
      d.normalize();
      const x = (l * l + ARM[0] ** 2 - ARM[1] ** 2) / (2 * l), h = Math.sqrt(Math.max(0, ARM[0] ** 2 - x * x));
      p.set(o.q * 0.75, -1, 0.1);
      p.addScaledVector(d, -p.dot(d)).normalize();
      e.copy(s).addScaledVector(d, x).addScaledVector(p, h);
      this.bone(o.upper, s, e);
      this.bone(o.fore, e, w);
    }
  }

  private bone(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a), l = d.length();
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.divideScalar(l));
    g.scale.x = l;
  }

  update(sim: Sim, dt: number) {
    this.uDirt.value = this.dirt.value;
    const k = Math.min(1, dt * 60);
    for (const c of this.corners) {
      const w = sim.wheels[c.i];
      this.pose(c, this.hardpointY - w.len, w.steer, w.spin, k);
    }
    const turn = sim.steerAngle * 4;
    this.wheelSpin.rotation.z = -turn;
    // passado um quarto de volta, as mãos deslizam no aro
    this.grip.rotation.z = -Math.max(-1.45, Math.min(1.45, turn));
    this.linkAll();
    if (this.near.visible) this.reach();
  }

  updateGhost(spin: number, steer: number, _lean: number) {
    this.uDirt.value = this.dirt.value;
    for (const c of this.corners) this.pose(c, 0, c.i < 2 ? steer : 0, spin, 1);
    this.grip.rotation.z = this.wheelSpin.rotation.z = -steer * 4;
    this.linkAll();
    this.reach();
  }

  private pose(c: (typeof this.corners)[number], y: number, steer: number, spin: number, k: number) {
    c.hub.position.y += (y - c.hub.position.y) * k;
    c.hub.rotation.y = -steer;
    c.wheel.rotation.x = c.wheelFar.rotation.x = -spin * c.q;
  }

  /** Nível de detalhe conforme a distância à câmara. */
  lod(d: number) {
    const l = d < 32 ? 0 : d < 110 ? 1 : 2;
    this.near.visible = l === 0;
    this.far.forEach((g, i) => (g.visible = l === i + 1));
    for (const c of this.corners) {
      c.wheel.visible = l === 0;
      c.wheelFar.visible = l > 0;
    }
  }

  setInterior(on: boolean) {
    // com o painel do carro à frente, o do ecrã só repetia e tapava o volante
    document.body.classList.toggle('cabina', on);
    this.interior = on;
    if (this.head) this.head.visible = !on;
  }

  setBrake(on: boolean) {
    this.uBrake.value = on ? 1 : 0;
  }

  mountRoadbook(tex: THREE.Texture) {
    for (const p of readParts(this.a).get('ecra_roadbook') ?? []) this.inside.add(new THREE.Mesh(p.geometry, screenMaterial(tex)));
  }

  drawScreen(speed: number, cap: number, gear: string, force = false) {
    const id = `${speed}|${cap}|${gear}`;
    if (!force && (!this.interior || id === this.lastScreen)) return;
    this.lastScreen = id;
    const [a, b] = this.screens, big = '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif';
    const text = (x: CanvasRenderingContext2D, t: string, px: number, py: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
      x.fillStyle = color;
      x.textAlign = align;
      x.font = `900 ${size}px ${big}`;
      x.fillText(t, px, py);
    };
    let x = a.ctx;
    x.fillStyle = '#0d0f10';
    x.fillRect(0, 0, 360, 226);
    // barra de velocidade por cima, mudança ao centro
    const n = Math.round(Math.min(1, speed / 170) * 20);
    for (let i = 0; i < 20; i++) {
      x.fillStyle = i < n ? (i > 16 ? '#e2452a' : i > 11 ? '#f0b429' : '#5fd17a') : '#23282a';
      x.fillRect(12 + i * 17, 12, 13, 26);
    }
    text(x, gear, 180, 168, 140, '#f7f3e8', 'center');
    text(x, String(speed), 104, 122, 62, '#f7f3e8', 'right');
    text(x, 'km/h', 104, 152, 26, '#9fb0b3', 'right');
    text(x, String(cap).padStart(3, '0'), 346, 122, 62, '#f0b429', 'right');
    text(x, 'CAP', 346, 152, 26, '#9fb0b3', 'right');
    text(x, 'KHARIF K1', 180, 210, 24, '#9fb0b3', 'center');
    a.tex.needsUpdate = true;
    x = b.ctx;
    x.fillStyle = '#f4ecd9';
    x.fillRect(0, 0, 360, 244);
    text(x, 'CAP', 18, 48, 34, '#1a1611');
    text(x, String(cap).padStart(3, '0') + '°', 346, 104, 104, '#1a1611', 'right');
    x.fillStyle = '#1a1611';
    x.fillRect(0, 122, 360, 5);
    text(x, 'km/h', 18, 168, 34, '#1a1611');
    text(x, String(speed), 346, 224, 104, '#1a1611', 'right');
    b.tex.needsUpdate = true;
  }

  dispose() {
    if (this.interior) document.body.classList.remove('cabina');
    for (const m of this.mats.values()) m.dispose();
    for (const s of this.screens) s.tex.dispose();
    this.decals.dispose();
  }
}
