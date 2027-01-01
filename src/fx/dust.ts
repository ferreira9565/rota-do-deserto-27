import * as THREE from 'three';
import { NodeMaterial } from 'three/webgpu';
import { dustMrt } from '../gfx/motion';
import { T, type N } from '../gfx/tsl';

const MAX = 4200;
/** Opacidade acima de 1 marca uma pedrinha ou torrão: opaco, pequeno e com peso. */
export const PEBBLE = 2;

/**
 * Pó volumoso: nuvens com a luz calculada de seis lados, sombra própria, sol e céu da cena,
 * vento, e contacto suave com o chão. As pesadas caem em cortina; as finas ficam a pairar.
 */
export class Dust {
  readonly points: THREE.Mesh;
  /** Só existe para o sol: as mesmas nuvens, viradas para ele e crivadas conforme a densidade. */
  readonly shadow: THREE.Mesh;
  /** Vento em m/s. */
  readonly wind = new THREE.Vector3(2.6, 0, 0.9);
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  /** idade, duração, tamanho, opacidade */
  private info = new Float32Array(MAX * 4);
  private col = new Float32Array(MAX * 3);
  private heavy = new Float32Array(MAX);
  private head = 0;
  private order: number[] = [];
  private depth = new Float32Array(MAX);
  private gpu = { a: new Float32Array(MAX * 4), b: new Float32Array(MAX * 4), c: new Float32Array(MAX * 4) };
  private geo = new THREE.InstancedBufferGeometry();
  private uSun: N = T.uniform(new THREE.Vector3(0, 1, 0));
  private uWorld: N = T.uniform(new THREE.Vector3(0, 1, 0));
  private uLight: N = T.uniform(new THREE.Color(1, 1, 1));
  private uSky: N = T.uniform(new THREE.Color(1, 1, 1));
  /** Metros em que o pó se abre à frente da câmara. */
  readonly uClear: N = T.uniform(3.5);
  private fwd = new THREE.Vector3();

  constructor(tex: [THREE.Texture, THREE.Texture], soft = true, shade = true) {
    this.info.fill(1);
    const g = this.geo;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n: string, d: Float32Array) => g.setAttribute(n, new THREE.InstancedBufferAttribute(d, 4).setUsage(THREE.DynamicDrawUsage));
    at('dA', this.gpu.a);
    at('dB', this.gpu.b);
    at('dC', this.gpu.c);
    g.instanceCount = 0;
    const m = new NodeMaterial();
    m.transparent = true;
    m.depthWrite = false;
    m.fog = true;
    const A = T.attribute('dA', 'vec4'), B = T.attribute('dB', 'vec4'), C = T.attribute('dC', 'vec4');
    // A = posição, tamanho; B = cor, opacidade; C = ângulo, desenho, alongamento vertical
    const q = T.positionGeometry.xy, ca = T.cos(C.x), sa = T.sin(C.x), r = T.vec2(q.x.mul(ca).sub(q.y.mul(sa)), q.x.mul(sa).add(q.y.mul(ca)));
    const mv = T.cameraViewMatrix.mul(T.vec4(A.xyz, 1)).xyz.toVar(), v = mv.add(T.vec3(r.mul(A.w), 0));
    m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(v, 1));
    const vq = T.varying(q), vB = T.varying(B), vC = T.varying(C), vz = T.varying(v.z), size = T.varying(A.w);
    const frag: N = T.Fn(() => {
      const k4 = T.floor(vC.y.add(0.5)), cell = T.vec2(T.floor(k4.mod(4).add(0.1)), T.floor(k4.add(0.1).div(4))), uv = vq.mul(0.5).add(0.5), auv = cell.add(T.vec2(uv.x, uv.y.oneMinus()).clamp(0.01, 0.99)).div(4);
      const a = T.texture(tex[0], auv).toVar(), b = T.texture(tex[1], auv).toVar();
      // sol no referencial da partícula rodada
      const c = T.cos(vC.x), s = T.sin(vC.x), S = this.uSun, l = T.vec3(S.x.mul(c).add(S.y.mul(s)), S.y.mul(c).sub(S.x.mul(s)), S.z).toVar();
      const p = l.max(0), k = l.negate().max(0);
      const six = a.r.mul(p.x.mul(p.x)).add(a.g.mul(p.y.mul(p.y))).add(a.b.mul(p.z.mul(p.z))).add(b.r.mul(k.x.mul(k.x))).add(b.g.mul(k.y.mul(k.y))).add(b.b.mul(k.z.mul(k.z)));
      const pebble = T.step(1.5, vB.w), round = vq.dot(vq);
      // contraluz: a orla fina deixa passar o sol; o miolo fica escuro
      const rim = k.z.pow(3).mul(a.a.oneMinus()).mul(1.3);
      const sky = a.g.mul(0.75).add(0.25);
      const lit = vB.rgb.mul(this.uLight.mul(six.mul(1.25).add(0.03).add(rim)).add(this.uSky.mul(sky).mul(3)));
      const rock = vB.rgb.mul(0.6).mul(this.uLight.mul(S.dot(T.normalize(T.vec3(vq, 0.7))).max(0).mul(1.1).add(0.1)).add(T.vec3(T.luminance(this.uSky)).mul(1.4)));
      // a opacidade vem da densidade: orla esfiapada, miolo cheio
      let o: N = T.smoothstep(0.1, 1, a.a).mul(vB.w).mul(T.smoothstep(1, 0.08, round.sqrt())).mul(1.35).min(1);
      if (soft) {
        const behind = T.perspectiveDepthToViewZ(T.viewportDepthTexture(T.screenUV).r, T.cameraNear, T.cameraFar);
        o = o.mul(T.smoothstep(0, 1, vz.sub(behind).div(size.mul(0.45).add(0.05))));
      }
      // junto à câmara desfaz-se, para não tapar o carro
      o = o.mul(T.smoothstep(this.uClear.mul(0.25), this.uClear, vz.negate()));
      return T.vec4(T.mix(lit, rock, pebble), T.mix(o, T.smoothstep(this.uClear.mul(0.35), this.uClear.mul(0.9), vz.negate()).mul(T.step(round, T.sin(T.atan(vq.y, vq.x).mul(3).add(vC.x.mul(7))).mul(0.16).add(T.sin(T.atan(vq.y, vq.x).mul(2).add(vC.x.mul(3))).mul(0.14)).add(0.5))), pebble));
    })().toVar('po');
    m.colorNode = frag;
    m.mrtNode = dustMrt(A.xyz, frag.a);
    this.points = new THREE.Mesh(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    const c = new NodeMaterial(), s = T.normalize(this.uWorld), side = T.normalize(T.cross(T.vec3(0, 1, 0.01), s)), top = T.cross(s, side);
    c.positionNode = A.xyz.add(side.mul(q.x).add(top.mul(q.y)).mul(A.w.mul(0.85)).mul(T.step(B.w, 1.5)));
    const cell = T.floor(vq.mul(24)), grain = T.hash(cell.x.add(cell.y.mul(53)).add(vC.x.mul(1000)));
    c.maskShadowNode = T.smoothstep(1, 0.15, vq.length()).mul(vB.w).mul(1.5).greaterThan(grain);
    c.colorWrite = c.depthWrite = false;
    this.shadow = new THREE.Mesh(g, c);
    this.shadow.castShadow = shade;
    this.shadow.frustumCulled = false;
    if (shade) this.points.add(this.shadow);
  }

  /** Ordena de trás para a frente e prepara os dados de desenho. */
  aim(_h: number, cam: THREE.PerspectiveCamera, sun: THREE.Vector3, light: THREE.Color, power: number, sky: THREE.Color) {
    cam.updateMatrixWorld();
    this.uWorld.value.copy(sun);
    this.uSun.value.copy(sun).transformDirection(cam.matrixWorldInverse);
    this.uLight.value.copy(light).multiplyScalar(power / Math.PI);
    this.uSky.value.copy(sky);
    const f = cam.getWorldDirection(this.fwd), c = cam.position, o = this.order, { a, b, c: e } = this.gpu;
    o.length = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.info[i * 4] >= this.info[i * 4 + 1]) continue;
      const d = (this.pos[i * 3] - c.x) * f.x + (this.pos[i * 3 + 1] - c.y) * f.y + (this.pos[i * 3 + 2] - c.z) * f.z;
      if (d < 0.3) continue;
      this.depth[i] = d;
      o.push(i);
    }
    o.sort((p, q) => this.depth[q] - this.depth[p]);
    o.forEach((i, n) => {
      const [age, life, size, alpha] = [0, 1, 2, 3].map((k) => this.info[i * 4 + k]), t = age / life, peb = alpha > 1;
      // alarga com a raiz do tempo, como uma nuvem turbulenta
      const w = peb ? size : size * (0.32 + 1.05 * Math.sqrt(t));
      const fade = Math.min(1, t / 0.05) * (1 - t) ** 1.5;
      const q = n * 4, j = i * 3;
      a[q] = this.pos[j]; a[q + 1] = this.pos[j + 1]; a[q + 2] = this.pos[j + 2]; a[q + 3] = w;
      b[q] = this.col[j]; b[q + 1] = this.col[j + 1]; b[q + 2] = this.col[j + 2]; b[q + 3] = peb ? 2 : alpha * fade;
      e[q] = ((i * 0.618) % 1) * 6.283 + t * (((i * 0.37) % 1) - 0.5) * 1.2;
      e[q + 1] = (i * 7) % 16;
    });
    this.geo.instanceCount = o.length;
    for (const k of ['dA', 'dB', 'dC']) this.geo.attributes[k].needsUpdate = true;
  }

  /** `heavy` = 1 é areia projetada que cai logo; 0 é pó fino que paira. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, alpha: number, c: THREE.Color, heavy = 0) {
    const i = this.head;
    this.head = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.info.set([0, life, size, alpha], i * 4);
    this.heavy[i] = heavy;
  }

  dispose() {
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
    (this.shadow.material as THREE.Material).dispose();
  }

  update(dt: number) {
    const w = this.wind;
    for (let i = 0; i < MAX; i++) {
      if (this.info[i * 4] >= this.info[i * 4 + 1]) continue;
      this.info[i * 4] += dt;
      const j = i * 3, hv = this.info[i * 4 + 3] > 1 ? 1.4 : this.heavy[i];
      const k = Math.exp(-dt * (hv > 1 ? 0.15 : 2.1 - hv * 1.3)), up = 0.22 * (1 - Math.min(1, hv));
      this.vel[j] = this.vel[j] * k + w.x * (1 - k);
      this.vel[j + 1] = this.vel[j + 1] * k + up * (1 - k) - 9.81 * Math.min(1, hv) * 0.8 * dt;
      this.vel[j + 2] = this.vel[j + 2] * k + w.z * (1 - k);
      for (let q = 0; q < 3; q++) this.pos[j + q] += this.vel[j + q] * dt;
    }
  }
}
