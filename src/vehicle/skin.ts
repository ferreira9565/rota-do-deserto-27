import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import type { VehicleId, VehicleSpec } from '../data/vehicles';
import { assetUrl, type Assets } from '../gfx/assets';
import { movingMrt } from '../gfx/motion';
import { noiseTexture } from '../gfx/noise';
import { screenLevel } from '../gfx/post';
import { T, type N } from '../gfx/tsl';
import type { Livery } from './livery';
import { PAINT } from './paints';
import { PANELS } from './panels';
import type { Rig } from './rigs';

/** Posições dos decalques no atlas de 4 × 2, iguais às do modelo. */
const ATLAS = ['numero', 'marca', 'alisio', 'duna', 'rota27', 'mare', 'xistral', 'rali'];
/** Marca do construtor de cada classe, no segundo lugar do atlas. */
const MAKER: Record<VehicleId, string> = { mota: 'tamarix', ultimate: 'kharif', stock: 'xistral', challenger: 'nortada', ssv: 'alisio', camiao: 'penedal' };
/** Chapa clara por trás das marcas escuras que vão sobre fundo escuro. */
const PLATE = new Set(['kharif', 'nortada', 'penedal', 'tamarix', 'duna', 'mare']);
/** Peças que se repetem ou se mexem: entram por canto, não com a carroçaria. */
const LOOSE = new Set(['roda', 'roda_longe', 'travao', 'braco_inf', 'braco_sup', 'amort_corpo', 'amort_haste', 'mola', 'semieixo', 'tirante', 'volante', 'braco_cima', 'antebraco', 'mao', 'longe1', 'longe2', 'eixo_f', 'eixo_t', 'feixe', 'garfo', 'garfo_baixo', 'balanca', 'guiador', 'perna_cima', 'perna_baixo', 'tronco', 'piloto_longe', ...PANELS]);
const INSIDE = new Set(['interior', 'bancos', 'navegador', 'piloto', 'piloto_cabeca', 'ecra_dados', 'ecra_roadbook', 'ecra_nav']);
/** Peças pequenas ou interiores cuja sombra não se vê. */
/** Peças que levam amolgadelas, todas no referencial do carro. */
const SHELL = new Set(['fora', 'longe1', 'longe2', ...PANELS]);
const NO_SHADOW = new Set(['dentro', 'piloto_cabeca', 'volante', 'mao', 'braco_cima', 'antebraco', 'amort_haste', 'mola', 'tirante', 'travao']);
/** Classe de desenho: tudo o que é simples partilha um só material, com a cor escolhida por vértice. */
type Kind = 'simples' | 'pintura' | 'decalque' | 'vidro' | 'ecra';
type Part = { geometry: THREE.BufferGeometry; kind: Kind }[];
const cache = new Map<VehicleId, Map<string, Part>>();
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

/** Sem ficheiro do modelo, um bloco com as medidas do veículo: joga-se na mesma. */
function block(s: VehicleSpec): THREE.BufferGeometry {
  const b = s.body, g = new THREE.BoxGeometry(b.half * 2, b.top - b.floor, b.rear - b.front).translate(0, (b.top + b.floor) / 2, (b.rear + b.front) / 2), n = g.attributes.position.count;
  g.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

/** Lê o GLB uma vez: posições em metros, já com a transformação de cada nó. As peças fixas juntam-se em `fora` e `dentro`. */
export function readParts(a: Assets, spec: VehicleSpec): Map<string, Part> {
  const old = cache.get(spec.id), file = a.cars.get(spec.id);
  if (old) return old;
  if (!file) return new Map([['fora', [{ kind: 'pintura', geometry: block(spec) }]]]);
  const bins = new Map<string, Map<Kind, THREE.BufferGeometry[]>>();
  const root = file.scene;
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
  const parts = new Map<string, Part>([...bins].map(([n, b]) => [n, [...b].map(([kind, l]) => ({ kind, geometry: merge(l) }))]));
  cache.set(spec.id, parts);
  return parts;
}

/** Ecrã ou papel iluminado: lê-se com qualquer exposição. */
export function screenMaterial(map: THREE.Texture) {
  const m = new MeshBasicNodeMaterial({ fog: false });
  m.mrtNode = movingMrt();
  m.colorNode = T.texture(map).rgb.mul(screenLevel);
  return m;
}

/** Marcas originais em SVG, lidas antes do primeiro carro. */
export async function loadBrands() {
  svgs = new Map();
  await Promise.all(
    [...new Set([...ATLAS.slice(2), ...Object.values(MAKER)])].map(async (n) => {
      const i = new Image();
      i.src = assetUrl(`marcas/${n}.svg`, 'image/svg+xml');
      await i.decode().catch(() => undefined);
      svgs!.set(n, i);
    }),
  );
}

/** Letras e capa da suplente do Stock: nomes inventados. */
const DRAWN: Record<string, (x: CanvasRenderingContext2D) => void> = {
  letras(x) {
    x.fillStyle = '#d6d5cc';
    x.font = 'italic 900 300px "Arial Narrow", Arial, sans-serif';
    x.fillText('XISTRAL 2800', 256, 256, 500);
  },
  capa(x) {
    const gold = '#a8874e';
    x.fillStyle = '#b4452f';
    // três ondas de vento, o emblema da marca
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      for (let i = 0; i <= 40; i++) x.lineTo(196 + k * 10 + i * 2.6, 70 + k * 30 + Math.sin(i * 0.24) * 11);
      for (let i = 40; i >= 0; i--) x.lineTo(196 + k * 10 + i * 2.6, 86 + k * 30 + Math.sin(i * 0.24) * 11);
      x.fill();
    }
    x.fillStyle = gold;
    x.font = '900 64px "Arial Narrow", Arial, sans-serif';
    x.fillText('TRAÇÃO TOTAL', 256, 226, 440);
    x.fillRect(20, 272, 128, 26);
    x.fillRect(364, 272, 128, 26);
    x.font = 'italic 900 92px Arial, sans-serif';
    x.fillText('4×4', 256, 288);
    x.fillStyle = '#b9b7ab';
    x.font = '700 24px Arial, sans-serif';
    x.fillText('FEITO PARA O CAMINHO MAIS LONGO', 256, 366, 380);
    x.font = '900 52px "Arial Narrow", Arial, sans-serif';
    x.fillText('XISTRAL', 256, 430);
  },
};
const SLOTS: Partial<Record<VehicleId, Record<string, string>>> = { stock: { alisio: 'capa', mare: 'letras' } };

function atlas(num: number, id: VehicleId): THREE.CanvasTexture {
  const c = document.createElement('canvas'), x = c.getContext('2d')!;
  c.width = 2048;
  c.height = 1024;
  ATLAS.forEach((slot, i) => {
    const n = slot === 'marca' ? MAKER[id] : SLOTS[id]?.[slot] ?? slot;
    const ox = (i % 4) * 512, oy = (i >> 2) * 512, img = svgs?.get(n);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (DRAWN[n]) {
      x.save();
      x.translate(ox, oy);
      DRAWN[n](x);
      x.restore();
      return;
    }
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
  carbono: ['#17181a', 0.36, 0, 0.95], plastico: ['#1b1b1b', 0.62, 0], borracha: ['#1a1917', 0.93, 0], aluminio: ['#c2c1bb', 0.27, 1], aco: ['#86857f', 0.26, 1],
  jante: ['#2a2b2e', 0.28, 0.9, 0.85], anel: ['#c8431c', 0.28, 0.7, 0.6], laranja: ['#d9541c', 0.55, 0], mola_cor: ['#d9541c', 0.4, 0, 0.6], disco: ['#8d8b86', 0.3, 1],
  fato: ['#1f3c46', 0.92, 0], cinto: ['#a8281a', 0.85, 0], capacete: ['#efe5cf', 0.3, 0, 1], viseira: ['#0c0e10', 0.06, 0.6, 1], luva: ['#1d1c1b', 0.9, 0], painel: ['#181716', 0.95, 0], tecido: ['#232326', 1, 0],
  espuma: ['#46443f', 1, 0], gaiola: ['#b9b3a4', 0.45, 0], camurca: ['#151414', 1, 0], branco: ['#e9e4d6', 0.5, 0], espelho: ['#f2f2f2', 0.03, 1], azul: ['#2352a0', 0.5, 0], verde: ['#2e8b4a', 0.5, 0], vermelho: ['#b52218', 0.4, 0, 0.6],
  mostrador: ['#e9e4d6', 0.5, 0], luz_aviso: ['#1c6b35', 0.3, 0], lona: ['#8d8672', 0.94, 0, 1], farol: ['#d5d8da', 0.05, 0.7, 1], otica: ['#eef1f2', 0.2, 0.55, 1], luz_travao: ['#8c0f0a', 0.15, 0, 1], luz_presenca: ['#8c0f0a', 0.15, 0, 1],
};
/** O que muda de classe para classe. */
const OWN: Partial<Record<VehicleId, Record<string, string>>> = { stock: { anel: '#1c1d1e', jante: '#1b1c1d', mola_cor: '#3a3d3c', painel: '#26272a' } };
const SIMPLE = Object.keys(LOOK);
const CLOTH = new Set(['painel', 'tecido', 'espuma', 'gaiola', 'camurca', 'fato', 'luva', 'cinto', 'mostrador']);

/** Aspeto comum a todos os modelos: peças do GLB, pintura por equipa, pó, vidro, decalques e ecrãs. */
export class Skin {
  readonly dirt = { value: 0.15 };
  readonly dirtColor = { value: new THREE.Color('#b79a78') };
  readonly uDirt: N = T.uniform(0.15);
  private uDirtCol: N = T.uniform(this.dirtColor.value);
  readonly uBrake: N = T.uniform(0);
  private mats = new Map<Kind, THREE.Material>();
  private decals: THREE.CanvasTexture;
  private screens: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture }[] = [];
  private lastScreen = '';
  readonly parts: Map<string, Part>;

  constructor(readonly spec: VehicleSpec, private livery: Livery, readonly rig: Rig, a: Assets, private dents: THREE.Vector4[] = []) {
    this.decals = atlas(livery.num, spec.id);
    this.parts = readParts(a, spec);
  }

  /** Põe um nó do modelo dentro de `to`. Um nó que não exista fica vazio. */
  make(n: string, to: THREE.Object3D): THREE.Group {
    const g = new THREE.Group();
    for (const p of this.parts.get(n) ?? []) {
      const m = new THREE.Mesh(p.geometry, this.material(p.kind)), see = p.kind === 'vidro';
      m.castShadow = (p.kind === 'simples' || p.kind === 'pintura') && !NO_SHADOW.has(n);
      m.receiveShadow = !see;
      if (see) m.renderOrder = 3;
      if (p.kind === 'decalque') m.renderOrder = 1;
      m.userData.chapa = SHELL.has(n);
      m.userData.roda = n === 'roda' || n === 'roda_longe';
      g.add(m);
    }
    to.add(g);
    return g;
  }

  /** Ecrãs de velocidade e de CAP. */
  mountScreens(to: THREE.Object3D) {
    for (const [n, w, h] of [['ecra_dados', 360, 226], ['ecra_nav', 360, 244]] as const) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.screens.push({ ctx: c.getContext('2d')!, tex });
      this.mount(n, tex, to);
    }
    this.drawScreen(0, 0, 'N', true);
  }

  mount(n: string, tex: THREE.Texture, to: THREE.Object3D) {
    for (const p of this.parts.get(n) ?? []) to.add(new THREE.Mesh(p.geometry, screenMaterial(tex)));
  }

  /** Salpicos da última chamada a `film`: a lama fresca é mais escura do que o pó. */
  private mud: N = null;
  /** Pó acumulado: em baixo, atrás das rodas e no que está virado para cima. */
  private film(amount: N): N {
    const P: N = T.positionGeometry, n = T.normalGeometry, tx = noiseTexture();
    const a = T.texture(tx, P.xz.mul(0.37)).x.mul(T.abs(n.y)).add(T.texture(tx, P.zy.mul(0.37)).x.mul(T.abs(n.x))).add(T.texture(tx, P.xy.mul(0.37)).x.mul(T.abs(n.z)));
    const f = T.texture(tx, P.zy.add(P.x).mul(1.9)).y;
    const { frontZ, rearZ, body: { rear: tail }, wheelRadius } = this.spec, s = wheelRadius / 0.47, y = P.y.div(s);
    const low = T.smoothstep(0.75, -0.1, y), wake = T.smoothstep(0.95, 0.1, T.min(P.z.sub(frontZ).abs(), P.z.sub(rearZ).abs()).div(s).sub(0.45)).mul(T.smoothstep(0.9, 0, y)), rear = T.smoothstep(tail - 0.4, tail, P.z);
    // lama e terra projetadas: salpicos de bordo vivo, mais juntos em baixo, atrás e à volta das rodas
    const sp = T.texture(tx, P.zy.add(T.vec2(P.x.mul(0.6), 0)).mul(1.15)).z.mul(0.5).add(T.texture(tx, P.zy.add(T.vec2(P.x, P.x.mul(0.4))).mul(4.3)).x.mul(0.5)), near = low.mul(0.5).add(wake.mul(0.62)).add(rear.mul(0.3)).clamp(0, 1);
    const splat = T.smoothstep(0, 0.2, sp.sub(T.float(0.84).sub(near.mul(0.3)))).mul(T.abs(n.y).mul(0.8).oneMinus()).mul(T.smoothstep(0.08, 0.24, this.uDirt)).mul(0.88);
    this.mud = splat;
    const k = low.mul(0.72).add(wake.mul(0.5)).add(rear.mul(0.62)).add(n.y.max(0).mul(0.42)).add(0.14);
    return this.uDirt.mul(k).mul(a.mul(0.7).add(f.mul(0.3)).add(0.5)).mul(amount).max(splat.mul(T.float(amount).min(1))).clamp(0, 0.9);
  }

  material(name: Kind): THREE.Material {
    const old = this.mats.get(name);
    if (old) return old;
    const m = this.makeMaterial(name);
    m.name = name;
    this.crumple(m);
    m.mrtNode = movingMrt();
    this.mats.set(name, m);
    return m;
  }

  /** 1 só nas peças da carroçaria: rodas, suspensão e tripulação usam os mesmos materiais e não se amolgam. */
  private uShell: N = T.uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D }) => (object.userData.chapa ? 1 : 0));

  /** Chapa amassada: os vértices perto de cada pancada recuam aos altos e baixos e a luz passa a mostrar as dobras. */
  private crumple(m: MeshStandardNodeMaterial) {
    if (!this.dents.length) return;
    const P: N = T.positionGeometry, list = T.uniformArray(this.dents, 'vec4'), fold = T.texture(noiseTexture(), P.xz.add(P.y.mul(0.7)).mul(0.3)).level(1).xy.toVar();
    let off: N = T.vec3(0), much: N = T.float(0);
    for (let i = 0; i < 4; i++) {
      const d: N = list.element(i), far = P.sub(d.xyz).mul(T.vec3(1, 0.8, 1)).length().div(0.62), k = T.exp(far.mul(far).negate()).mul(d.w).mul(this.uShell);
      off = off.add(T.normalize(T.vec3(d.x, 0.001, d.z)).mul(k.negate()).mul(fold.x.mul(1.3).add(0.35)).add(T.vec3(0, k.mul(fold.y.sub(0.6)).mul(0.9), 0)));
      much = much.add(k);
    }
    m.positionNode = T.positionLocal.add(off);
    m.normalNode = T.normalize(T.mix(T.normalView, T.normalFlat, T.varying(much).mul(5).clamp(0, 0.5)));
  }

  private makeMaterial(name: Kind): MeshStandardNodeMaterial {
    const ao = T.attribute('aAo', 'float'), m = new MeshPhysicalNodeMaterial();
    m.aoNode = ao;
    m.side = THREE.DoubleSide;
    if (name === 'vidro') {
      const P: N = T.positionGeometry, f = this.film(0.75);
      // a escova deixa um leque limpo no para-brisas
      const swept = (this.rig.wipers ?? []).reduce((q: N, [x, y, z, lo, hi]) => {
        const d = P.sub(T.vec3(x, y, z)).length(), mid = (lo + hi) / 2;
        return T.max(q, T.smoothstep(0.02, -0.02, T.abs(d.sub(mid)).sub(mid - lo)).mul(T.step(P.z, z + 0.84)));
      }, T.float(0));
      const dust = f.mul(T.mix(T.float(1), T.float(0.12), swept)).mul(0.8);
      m.transparent = true;
      m.depthWrite = false;
      m.side = THREE.DoubleSide;
      m.colorNode = T.mix(T.vec3(0.012, 0.016, 0.017), this.uDirtCol, T.smoothstep(0.02, 0.4, dust));
      m.roughnessNode = T.mix(0.015, 0.9, dust);
      const fres = T.pow(T.normalView.dot(T.positionViewDirection).abs().oneMinus(), 4);
      // vidros escurecidos atrás dos bancos da frente, nos carros que os trazem
      const tint = this.rig.tinted === undefined ? T.float(0.16) : T.mix(0.16, 0.72, T.step(this.rig.tinted, P.z));
      m.opacityNode = tint.add(0.06).add(fres.mul(0.78)).add(dust).clamp(0, 0.96);
      m.aoNode = null;
      return m;
    }
    const wear = (base: N, rough: N, metal: N, coat: N, much: N, tone: N, grain: N) => {
      const g = this.film(much).toVar();
      m.colorNode = T.mix(base.mul(grain.mul(tone).add(1)), this.uDirtCol.mul(this.mud.mul(0.55).oneMinus()), g).mul(ao.mul(0.55).add(0.45));
      m.roughnessNode = T.mix(rough.add(grain.mul(0.12)), 0.95, g).clamp(0.03, 1);
      m.metalnessNode = metal.mul(g.oneMinus());
      // pó fino não tapa o verniz: só onde a camada é grossa é que o brilho se perde
      m.clearcoatNode = coat.mul(T.smoothstep(0.22, 0.72, g).oneMinus());
      m.clearcoatRoughnessNode = T.float(0.035).add(g.mul(0.28)).add(grain.abs().mul(0.03));
    };
    const P: N = T.positionGeometry, speck = T.texture(noiseTexture(), P.xy.add(P.z).mul(3.7)).z.sub(0.5), F = T.float;
    if (name === 'pintura') {
      // numa pintura escura o mesmo pó nota-se muito mais
      const c = new THREE.Color(this.livery.base), dark = Math.max(c.r, c.g, c.b) < 0.08;
      // a cor escura é metalizada, a clara é sólida; o brilho vem do verniz por cima
      wear(this.paint(), F(dark ? 0.3 : 0.36), F(dark ? 0.45 : 0), F(1), F(dark ? 0.38 : 1), F(0.03), speck);
      return m;
    }
    if (name === 'decalque') {
      m.side = THREE.FrontSide;
      const t = T.texture(this.decals);
      wear(t.rgb, F(0.36), F(0), F(1), F(1), F(0.03), speck);
      m.opacityNode = t.a;
      m.transparent = true;
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
      return m;
    }
    // materiais simples: duas tabelas lidas pelo índice do vértice
    const L = this.livery, own: Record<string, string> = { anel: L.accent, mola_cor: L.accent, laranja: this.spec.id === 'stock' ? '#e07a1a' : L.accent, fato: L.trim, capacete: L.base, ...OWN[this.spec.id] };
    const k = T.attribute('aMat', 'float').add(0.5).toInt().toVar();
    const cols = T.uniformArray(SIMPLE.map((n) => { const c = new THREE.Color(own[n] ?? LOOK[n][0]); return new THREE.Vector4(c.r, c.g, c.b, CLOTH.has(n) ? 0.5 : 0.18); }), 'vec4').element(k).toVar();
    const props = T.uniformArray(SIMPLE.map((n) => new THREE.Vector4(LOOK[n][1], LOOK[n][2], LOOK[n][3] ?? 0, CLOTH.has(n) ? 0.15 : n === 'borracha' ? 0.55 : n === 'espelho' ? 0.1 : 1.1)), 'vec4').element(k).toVar();
    wear(cols.rgb, props.x, props.y, props.z, props.w, cols.w, speck);
    const is = (n: string) => T.select(k.equal(SIMPLE.indexOf(n)), 1, 0);
    m.emissiveNode = T.vec3(1, 0.95, 0.84).mul(is('farol').mul(1.4).add(is('otica').mul(0.16)))
      .add(T.vec3(1, 0.05, 0.02).mul(is('luz_travao').mul(this.uBrake.mul(7).add(0.05)).add(is('luz_presenca').mul(0.7))))
      .add(T.vec3(0.1, 1, 0.3).mul(screenLevel).mul(is('luz_aviso')));
    return m;
  }

  /** Pintura desenhada por funções da posição. */
  private paint(): N {
    return PAINT[this.spec.id](this.livery, this.spec);
  }

  drawScreen(speed: number, cap: number, gear: string, on: boolean) {
    const id = `${speed}|${cap}|${gear}`;
    if (!on || id === this.lastScreen) return;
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
    text(x, this.spec.modelo.toUpperCase(), 180, 210, 24, '#9fb0b3', 'center');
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
    for (const m of this.mats.values()) m.dispose();
    for (const s of this.screens) s.tex.dispose();
    this.decals.dispose();
  }
}
