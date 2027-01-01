import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { damp } from '../core/math';
import { makeRng } from '../core/rng';
import type { VehicleSpec } from '../data/vehicles';
import type { Assets } from '../gfx/assets';
import type { Post } from '../gfx/post';
import { T, type N } from '../gfx/tsl';
import { playerLivery, type VehicleView } from '../vehicle/livery';
import { makeModel } from '../vehicle/models';

/** Oficina: meia largura, fundo, frente e altura (m). */
const W = 11, BACK = -8.5, FRONT = 15, H = 5;
/** Portão aberto para o deserto: centro, meia largura e altura. */
const GATE = { x: -4.6, half: 2.7, top: 4 };
/** Lâmpadas tubulares: [x, z]. */
const TUBES = [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].flatMap((x, i) => [-6.6, -3.4, -0.2, 3, 6.2].map((z) => [x, z + (i % 2) * 0.9] as const));
const YAW = Math.PI - 0.62;

/** Oficina do menu: mostra o veículo escolhido, que se pode rodar. Cena própria, sem física nem etapa. */
export class Garage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  /** Tudo menos o veículo: a ferramenta das miniaturas esconde-o. */
  readonly room = new THREE.Group();
  private car: VehicleView | null = null;
  private yaw = YAW;
  private yawTo = YAW;
  private far = 9;
  private farTo = 9;
  private high = 0.8;
  private t = 0;
  private env: THREE.RenderTarget;

  constructor(renderer: WebGPURenderer, private assets: Assets) {
    const { scene, room } = this;
    scene.background = new THREE.Color('#050607');
    scene.add(room);
    this.env = this.bake(renderer);
    scene.environment = this.env.texture;
    scene.environmentIntensity = 0.8;
    room.add(shell(), props(), tubes(), gateView(), banner());

    const spot = (color: string, power: number, at: [number, number, number], to: [number, number, number], angle: number, shadow = false) => {
      const l = new THREE.SpotLight(color, power, 0, angle, 0.8, 1.6);
      l.position.set(...at);
      l.target.position.set(...to);
      if (shadow) {
        l.castShadow = true;
        l.shadow.mapSize.set(2048, 2048);
        l.shadow.camera.near = 1;
        l.shadow.camera.far = 20;
        l.shadow.bias = -0.0004;
        l.shadow.normalBias = 0.02;
        l.shadow.radius = 5;
      }
      scene.add(l, l.target);
    };
    // luz de cima, a da oficina; luz quente do portão por trás; e um enchimento frio do lado contrário
    spot('#fff1de', 92, [1.6, 5.2, 3.2], [0, 0.3, 0], 0.72, true);
    spot('#ffa654', 75, [GATE.x - 1.5, 3.4, BACK + 0.5], [0.6, 0.6, 0.6], 0.62);
    spot('#a9c4e6', 34, [6.5, 4.6, 5.5], [0, 0.7, 0], 0.7);
    spot('#ffe8cc', 42, [6.2, 5, -3.4], [7, 0.4, -6.2], 0.9);
    spot('#ffe8cc', 34, [-7.2, 5, 0.4], [-8.2, 0.4, -2.6], 0.9);
  }

  /** Reflexos: tubos acesos no teto, portão ao fundo e chão escuro. É isto que dá desenho à pintura. */
  private bake(r: WebGPURenderer) {
    const s = new THREE.Scene(), pm = new PMREMGenerator(r), all: { dispose(): void }[] = [];
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, k: number, side: THREE.Side = THREE.FrontSide) => {
      const g = new THREE.BoxGeometry(w, h, d), m = new MeshBasicNodeMaterial({ side });
      m.colorNode = T.vec3(...new THREE.Color(color).toArray()).mul(k);
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      s.add(o);
      all.push(g, m);
    };
    box(24, 7, 26, 0, 2.6, 2, '#2b2a28', 0.55, THREE.BackSide);
    box(24, 0.1, 26, 0, -0.9, 2, '#4a443c', 0.55);
    for (const [x, z] of TUBES) box(0.34, 0.1, 2.1, x, H - 0.9, z, '#fff4e4', 16);
    box(GATE.half * 2, GATE.top, 0.2, GATE.x, GATE.top / 2 - 0.9, BACK, '#ffb675', 3.2);
    const rt = pm.fromScene(s, 0.01, 0.1, 60) as unknown as THREE.RenderTarget;
    pm.dispose();
    for (const d of all) d.dispose();
    return rt;
  }

  /** Mostra um veículo; `dirt` de 0 a 1. Sem veículo, liberta o que lá estava. */
  show(spec: VehicleSpec | null, dirt = 0.3) {
    if (this.car) {
      this.scene.remove(this.car.root);
      this.car.dispose();
      this.car = null;
    }
    this.dirt = dirt;
    if (!spec) return;
    const car = (this.car = makeModel(spec, 0, playerLivery(spec.id), this.assets));
    car.root.position.y = spec.wheelRadius;
    car.updateGhost(0, 0.34, 0);
    car.dirt.value = dirt;
    car.dirtColor.value.set('#a8804f');
    this.scene.add(car.root);
    // o camião é mais alto e mais comprido: a câmara recua o que for preciso
    this.farTo = 2.9 + spec.camera.dist * 0.75;
    this.high = 0.34 + spec.body.top * 0.34;
  }

  get shown() {
    return this.car?.spec.id ?? null;
  }
  /** Sujidade do veículo à vista. */
  dirt = 0;

  /** Roda o veículo com o dedo ou o rato (rad). */
  turn(a: number) {
    this.yawTo += a;
  }

  frame(dt: number) {
    const { cam, car } = this, tall = cam.aspect < 1;
    this.t += dt;
    this.far = damp(this.far, this.farTo * (tall ? 2.2 : Math.max(1, 1.5 / cam.aspect)), 4, dt);
    this.yaw = damp(this.yaw, this.yawTo, 6, dt);
    if (car) car.root.rotation.y = this.yaw;
    const sway = Math.sin(this.t * 0.17) * 0.35;
    cam.position.set(sway, 1.25 + this.high * 0.35, this.far);
    // o veículo fica acima da faixa de baixo; ao alto, sobe para dar lugar à lista
    cam.lookAt(sway * 0.3, this.high - this.far * (tall ? 0.15 : 0.012), 0);
  }

  render(post: Post, dt: number) {
    post.uWarm.value = 1;
    post.render(this.scene, this.cam, dt, false, 0.92);
  }

  resize(aspect: number) {
    this.cam.aspect = aspect;
    this.cam.updateProjectionMatrix();
  }
}

// ------------------------------------------------------------------ cenário

/** Chão de betão, paredes de chapa e teto. */
function shell(): THREE.Group {
  const g = new THREE.Group(), p: N = T.positionWorld;
  const floor = new MeshStandardNodeMaterial();
  const big = T.mx_noise_float(p.xz.mul(0.42)), mid = T.mx_noise_float(p.xz.mul(1.9)), fine = T.mx_noise_float(p.xz.mul(14)), q = p.xz.div(T.vec2(3.6, 3.6)).fract().sub(0.5).abs();
  const joint = T.smoothstep(0.493, 0.4985, T.max(q.x, q.y)), stain = T.smoothstep(0.16, 0.52, big.add(mid.mul(0.45))), sand = T.smoothstep(0.05, 0.5, T.mx_noise_float(p.xz.mul(0.8).add(9)).add(fine.mul(0.2)));
  // marcas pintadas: duas faixas de perigo, um aviso em V e a linha da baia
  const ax = p.x.abs(), strip = T.step(3.16, ax).mul(T.step(ax, 3.4)), bars = T.step(0.5, p.z.add(ax).mul(1.7).fract());
  const v = p.z.sub(5.1).add(p.x.abs().mul(0.62)), vee = T.step(-0.1, v).mul(T.step(v, 0.1)).mul(T.step(p.x.abs(), 0.95)), line = T.step(-4.28, p.z).mul(T.step(p.z, -4.16)).mul(T.step(ax, 3.16));
  const worn = T.smoothstep(-0.35, 0.15, mid.add(fine.mul(0.7)).add(0.18)), yellow = T.vec3(0.62, 0.39, 0.02), paint = T.max(strip, T.max(vee, line)).mul(worn);
  let c: N = T.mix(T.vec3(0.062, 0.06, 0.057), T.vec3(0.118, 0.112, 0.103), big.mul(0.5).add(0.5)).mul(fine.mul(0.13).add(1)).mul(mid.mul(0.16).add(1));
  c = T.mix(c, T.vec3(0.2, 0.145, 0.09), sand.mul(0.3));
  c = c.mul(T.float(1).sub(stain.mul(0.55))).mul(T.float(1).sub(joint.mul(0.7)));
  c = T.mix(c, T.mix(yellow, T.mix(yellow, T.vec3(0.02, 0.02, 0.02), bars), strip), paint.mul(0.86));
  floor.colorNode = c;
  floor.roughnessNode = T.mix(T.float(0.62), T.float(0.3), stain).add(fine.mul(0.1)).add(sand.mul(0.18)).clamp(0.18, 0.95);
  floor.envMapIntensity = 0.7;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, FRONT - BACK).rotateX(-Math.PI / 2).translate(0, 0, (FRONT + BACK) / 2), floor);
  f.receiveShadow = true;
  // chapa ondulada: a luz rasa faz o relevo
  const wall = new MeshStandardNodeMaterial(), along = T.select(T.normalWorldGeometry.x.abs().greaterThan(0.5), p.z, p.x), rib = along.mul(5.4).fract().sub(0.5).abs().mul(2);
  const grime = T.mx_noise_float(T.vec3(p.x.mul(0.7), p.y.mul(0.35), p.z.mul(0.7))), low = T.smoothstep(1.5, 0, p.y);
  wall.colorNode = T.mix(T.vec3(0.06, 0.066, 0.07), T.vec3(0.03, 0.033, 0.036), rib.smoothstep(0.3, 0.9)).mul(grime.mul(0.4).add(1)).mul(T.select(p.y.lessThan(1.15), T.vec3(1.7, 0.85, 0.5), T.vec3(1, 1, 1))).mul(low.mul(-0.35).add(1));
  wall.roughnessNode = T.float(0.72);
  wall.envMapIntensity = 0.35;
  const shape = new THREE.Shape([new THREE.Vector2(-W, 0), new THREE.Vector2(W, 0), new THREE.Vector2(W, H), new THREE.Vector2(-W, H)]), { x, half, top } = GATE;
  shape.holes.push(new THREE.Path([new THREE.Vector2(x - half, 0), new THREE.Vector2(x - half, top), new THREE.Vector2(x + half, top), new THREE.Vector2(x + half, 0)]));
  const parts = [new THREE.ShapeGeometry(shape).translate(0, 0, BACK), ...[-1, 1].map((k) => new THREE.PlaneGeometry(FRONT - BACK, H).rotateY((-k * Math.PI) / 2).translate(k * W, H / 2, (FRONT + BACK) / 2))];
  const walls = new THREE.Mesh(mergeGeometries(parts)!, wall);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, FRONT - BACK).rotateX(Math.PI / 2).translate(0, H, (FRONT + BACK) / 2), new MeshStandardNodeMaterial({ color: '#0d0e0f', roughness: 0.9, envMapIntensity: 0.2 }));
  g.add(f, walls, roof);
  return g;
}

/** Tudo o que enche a oficina, em duas malhas: cor, rugosidade e metal vão nos vértices. */
function props(): THREE.Group {
  let all: THREE.BufferGeometry[] = [];
  const rng = makeRng(27), col = new THREE.Color();
  const add = (g: THREE.BufferGeometry, color: string, rough: number, metal: number, x = 0, y = 0, z = 0, ry = 0, rz = 0) => {
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), m = new Float32Array(n * 2);
    col.set(color);
    for (let i = 0; i < n; i++) {
      c.set([col.r, col.g, col.b], i * 3);
      m.set([rough, metal], i * 2);
    }
    g.setAttribute('tinta', new THREE.BufferAttribute(c, 3));
    g.setAttribute('acabamento', new THREE.BufferAttribute(m, 2));
    g.deleteAttribute('uv');
    all.push(g.index ? g.toNonIndexed() : g);
  };
  const box = (w: number, h: number, d: number, r = 0.015) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 3, h / 3, d / 3));
  const cyl = (r: number, h: number, r2 = r, n = 24) => new THREE.CylinderGeometry(r2, r, h, n);

  const tyre = (x: number, y: number, z: number, r = 0.44, w = 0.3, flat = true, ry = 0) => {
    const k = w / 2, pts = [[r * 0.58, -k * 0.8], [r * 0.64, -k], [r * 0.9, -k], [r, -k * 0.72], [r, k * 0.72], [r * 0.9, k], [r * 0.64, k], [r * 0.58, k * 0.8]].map(([a, b]) => new THREE.Vector2(a, b));
    const put = (g: THREE.BufferGeometry, c: string, ro: number, me: number) => {
      if (!flat) g.rotateZ(Math.PI / 2);
      add(g, c, ro, me, x, y, z, ry);
    };
    put(new THREE.LatheGeometry(pts, 28), '#15161a', 0.86, 0);
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.035, w * 0.36, 0.07).translate(r + 0.008, s * w * 0.24, 0).rotateY(((i + (s > 0 ? 0.5 : 0)) * Math.PI * 2) / 22), '#121317', 0.88, 0);
  };
  const barrel = (x: number, z: number, color: string, y = 0) => {
    add(cyl(0.29, 0.87), color, 0.42, 0.25, x, y + 0.435, z);
    for (const h of [0.02, 0.3, 0.58, 0.86]) add(new THREE.TorusGeometry(0.29, 0.016, 8, 28).rotateX(Math.PI / 2), color, 0.4, 0.3, x, y + h, z);
    add(cyl(0.035, 0.03), '#8d8f90', 0.35, 0.9, x + 0.14, y + 0.88, z);
  };
  const cone = (x: number, z: number) => {
    add(box(0.38, 0.035, 0.38), '#c8430f', 0.6, 0, x, 0.02, z, rng());
    add(cyl(0.14, 0.52, 0.03), '#d84a10', 0.55, 0, x, 0.29, z);
    add(cyl(0.108, 0.11, 0.084), '#e9e6de', 0.4, 0, x, 0.3, z);
  };
  const chest = (x: number, z: number, color: string, ry: number, w = 0.95, tall = 0.95) => {
    const at = (g: THREE.BufferGeometry, c: string, ro: number, me: number, lx: number, y: number, lz: number) => add(g.translate(lx, 0, lz), c, ro, me, x, y, z, ry);
    at(box(w, tall, 0.5, 0.02), color, 0.34, 0.35, 0, tall / 2 + 0.12, 0);
    at(box(w + 0.03, 0.04, 0.53), '#1a1b1d', 0.7, 0.1, 0, tall + 0.14, 0);
    for (let i = 0; i < 5; i++) {
      at(box(w - 0.06, tall / 5 - 0.03, 0.02), color, 0.3, 0.35, 0, 0.12 + (tall * (i + 0.5)) / 5, 0.255);
      at(box(w - 0.2, 0.018, 0.02), '#b9bcbe', 0.25, 0.95, 0, 0.12 + (tall * (i + 0.82)) / 5, 0.278);
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) at(cyl(0.06, 0.04).rotateZ(Math.PI / 2), '#111214', 0.8, 0, a * (w / 2 - 0.1), 0.06, b * 0.18);
  };
  const shelf = (x: number, z: number, ry: number, w = 2.4, fill: (lx: number, y: number) => void = () => {}) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.BoxGeometry(0.06, 2.9, 0.06).translate(a * w * 0.5, 0, b * 0.33), '#27486b', 0.5, 0.5, x, 1.45, z, ry);
    for (const y of [0.35, 1.3, 2.25]) {
      add(new THREE.BoxGeometry(w, 0.04, 0.72), '#6d6252', 0.8, 0, x, y, z, ry);
      for (const b of [-1, 1]) add(new THREE.BoxGeometry(w, 0.1, 0.04).translate(0, 0, b * 0.35), '#c05a17', 0.5, 0.4, x, y - 0.03, z, ry);
      fill(0, y);
    }
  };

  // lado direito: armário de ferramenta, bidões, pneus em estante
  chest(5.3, -3.2, '#7f1712', -0.75, 1.1, 1.0);
  add(box(0.5, 0.24, 0.28, 0.02), '#23272c', 0.45, 0.3, 5.1, 1.26, -3.15, -0.6);
  barrel(6.4, -2.2, '#6d1410');
  barrel(7.05, -2.5, '#1d3247');
  barrel(6.75, -1.75, '#6d1410');
  add(cyl(0.11, 1.35), '#3c5b25', 0.4, 0.3, 4.35, 0.68, -4.6);
  add(new THREE.SphereGeometry(0.11, 16, 10), '#3c5b25', 0.4, 0.3, 4.35, 1.35, -4.6);
  add(cyl(0.11, 1.35), '#1c1d1f', 0.4, 0.3, 4.62, 0.68, -4.66);
  add(new THREE.SphereGeometry(0.11, 16, 10), '#8c8f92', 0.4, 0.5, 4.62, 1.35, -4.66);
  shelf(4.6, BACK + 0.6, 0, 3.4, (_, y) => {
    for (let i = 0; i < 7; i++) tyre(3.2 + i * 0.47, y + 0.42, BACK + 0.6, 0.39, 0.27, false);
  });
  shelf(8.5, BACK + 0.6, 0, 3, (_, y) => {
    for (let i = 0; i < 4; i++) {
      const h = 0.3 + rng() * 0.3;
      add(box(0.55, h, 0.5, 0.02), ['#4e5b3a', '#7a5a32', '#2a3340', '#6b6459'][Math.floor(rng() * 4)], 0.7, 0.05, 7.45 + i * 0.7, y + h / 2 + 0.02, BACK + 0.6, (rng() - 0.5) * 0.12);
    }
  });
  for (let i = 0; i < 4; i++) tyre(8.6, 0.16 + i * 0.31, 0.2, 0.46, 0.3);
  for (let i = 0; i < 3; i++) tyre(8.9, 0.16 + i * 0.31, 1.35, 0.46, 0.3);
  cone(4.3, 1.4);
  cone(3.9, -2.9);
  // lado esquerdo: bancada, extintor, macaco, pneus
  for (const dx of [-1.15, 1.15]) for (const dz of [-0.3, 0.3]) add(box(0.08, 0.86, 0.08), '#2c2f33', 0.5, 0.6, -7.6 + dx, 0.43, -4.9 + dz);
  add(box(2.5, 0.08, 0.8, 0.01), '#5a4632', 0.7, 0, -7.6, 0.9, -4.9);
  chest(-8.1, -4.85, '#1b3f5c', 0, 0.8, 0.66);
  add(box(0.24, 0.16, 0.2), '#274c33', 0.4, 0.5, -6.8, 1.02, -4.8, 0.4);
  add(box(0.32, 0.06, 0.1), '#8a8d90', 0.35, 0.9, -6.8, 1.12, -4.8, 0.4);
  add(cyl(0.1, 0.52), '#a01510', 0.35, 0.2, -5.9, 0.34, -2.2);
  add(cyl(0.03, 0.1), '#111', 0.5, 0.5, -5.9, 0.65, -2.2);
  for (let i = 0; i < 3; i++) tyre(-6.9, 0.16 + i * 0.31, -2.5, 0.46, 0.3);
  tyre(-6.25, 0.44, -2.75, 0.46, 0.3, false, 0.9);
  chest(-5.9, -0.3, '#7f1712', 1.1, 0.8, 0.7);
  cone(-3.9, -3.3);
  cone(-4.4, 1.9);
  barrel(-8.9, -2.4, '#1d3247');
  // macaco de rodas
  add(box(0.34, 0.12, 0.8), '#a5260f', 0.4, 0.4, -3.9, 0.14, 0.2, 0.5);
  add(cyl(0.02, 1).rotateX(0.9), '#a5260f', 0.4, 0.4, -4.3, 0.5, -0.5, 0.5);
  // asnas do teto e pilares: não fazem sombra, porque a luz de cima está à altura delas
  const ground = all;
  all = [];
  for (const z of [-7.2, -3.9, -0.6, 2.7, 6]) {
    for (const y of [H - 0.16, H - 0.75]) add(new THREE.BoxGeometry(W * 2, 0.1, 0.1), '#1b1d1f', 0.7, 0.4, 0, y, z);
    for (let i = -9; i <= 9; i++) add(new THREE.BoxGeometry(0.05, 0.78, 0.05), '#1b1d1f', 0.7, 0.4, i * 1.15, H - 0.45, z, 0, i % 2 ? 0.62 : -0.62);
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.24, H, 0.24), '#232628', 0.6, 0.5, k * (W - 0.14), H / 2, z);
  }
  // aro do portão, e a porta de lagarta enrolada por cima
  for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.16, GATE.top, 0.3), '#8f6b12', 0.55, 0.2, GATE.x + k * (GATE.half + 0.05), GATE.top / 2, BACK + 0.1);
  add(cyl(0.3, GATE.half * 2 + 0.3).rotateZ(Math.PI / 2), '#3a3d40', 0.5, 0.7, GATE.x, GATE.top + 0.3, BACK + 0.25);

  const m = new MeshStandardNodeMaterial(), fin = T.attribute('acabamento', 'vec2'), p: N = T.positionWorld, n = T.mx_noise_float(p.mul(3.2)), s = T.mx_noise_float(p.mul(17));
  // pó de areia nas faces de cima e ferrugem nas arestas gastas
  const dusty = T.normalWorld.y.clamp(0, 1).mul(n.mul(0.5).add(0.5)).mul(0.5);
  m.colorNode = T.mix(T.attribute('tinta', 'vec3').mul(n.mul(0.25).add(s.mul(0.16)).add(0.95)), T.vec3(0.3, 0.215, 0.135), dusty);
  m.roughnessNode = fin.x.add(s.mul(0.12)).add(dusty.mul(0.4)).clamp(0.1, 1);
  m.metalnessNode = fin.y.mul(dusty.oneMinus());
  m.envMapIntensity = 0.55;
  const out = new THREE.Group();
  for (const list of [ground, all]) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, m);
    mesh.receiveShadow = true;
    mesh.castShadow = list === ground;
    for (const g of list) g.dispose();
    out.add(mesh);
  }
  return out;
}

function tubes(): THREE.InstancedMesh {
  const m = new MeshBasicNodeMaterial();
  m.colorNode = T.vec3(1, 0.93, 0.83).mul(7);
  const o = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, 1.7), m, TUBES.length), at = new THREE.Matrix4();
  TUBES.forEach(([x, z], i) => o.setMatrixAt(i, at.makeTranslation(x, H - 0.92, z)));
  o.frustumCulled = false;
  return o;
}

/** O que se vê pelo portão: fim de tarde, com dunas em três planos. */
function gateView(): THREE.Mesh {
  const m = new MeshBasicNodeMaterial(), u: N = T.uv(), x = u.x.mul(9);
  const ridge = (f: number, o: number, h: number, a: number) => T.smoothstep(-0.004, 0.004, T.float(h).add(T.mx_noise_float(T.vec2(x.mul(f).add(o), o)).mul(a)).sub(u.y));
  let c: N = T.mix(T.vec3(1.0, 0.6, 0.3), T.vec3(0.34, 0.45, 0.62), T.smoothstep(0.2, 0.95, u.y));
  c = c.add(T.vec3(1, 0.62, 0.26).mul(T.smoothstep(0.42, 0, T.distance(u.mul(T.vec2(1.5, 1)), T.vec2(0.8, 0.36))).pow(2)).mul(1.1));
  c = T.mix(c, T.vec3(0.62, 0.4, 0.26), ridge(0.5, 3, 0.33, 0.07));
  c = T.mix(c, T.vec3(0.44, 0.25, 0.13), ridge(0.34, 11, 0.24, 0.09));
  c = T.mix(c, T.vec3(0.3, 0.165, 0.085), ridge(0.22, 23, 0.14, 0.07));
  m.colorNode = c.pow(1.35).mul(0.62);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(GATE.half * 2 + 3, GATE.top + 1.6), m);
  o.position.set(GATE.x - 0.3, GATE.top / 2 + 0.2, BACK - 1.4);
  return o;
}

/** Faixa da equipa na parede do fundo. */
function banner(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 224;
  const x = c.getContext('2d')!;
  x.fillStyle = '#8e2410';
  x.fillRect(0, 0, 1024, 224);
  x.fillStyle = '#e2a512';
  x.beginPath();
  for (const [a, b] of [[0, 224], [150, 0], [196, 0], [46, 224]]) x.lineTo(a, b);
  x.fill();
  x.fillStyle = '#f3ead6';
  x.font = "800 104px 'Saira', 'Arial Narrow', Arial, sans-serif";
  x.textBaseline = 'middle';
  x.fillText('ROTA DO', 236, 72);
  x.fillText('DESERTO 27', 236, 164);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.92), new MeshStandardNodeMaterial({ map: t, roughness: 0.85, envMapIntensity: 0.4 }));
  o.position.set(3.4, 3.72, BACK + 0.06);
  return o;
}
