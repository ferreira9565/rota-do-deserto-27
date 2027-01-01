import * as THREE from 'three';
import { MeshBasicNodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu';
import { CSMShadowNode } from 'three/examples/jsm/csm/CSMShadowNode.js';
import { Atmosphere } from '../gfx/atmosphere';
import { T, type N } from '../gfx/tsl';
import { noiseTexture } from '../gfx/noise';
import { sunDirection, type Palette } from './palette';
import { SEA } from './stageTerrain';

/** Alcance do desenho: a névoa fecha o horizonte antes daqui. */
export const FAR = 6200;

/** Céu atmosférico, sol, sombras em cascata, luz ambiente e perspetiva aérea, todos da mesma conta. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  readonly dir: THREE.Vector3;
  /** Cor e força do sol ao nível do chão. */
  readonly sunColor: THREE.Color;
  /** Luz difusa do céu (radiância média), para o pó. */
  readonly ambient: THREE.Color;
  readonly uT: N = T.uniform(0);
  readonly air: Atmosphere;
  private readonly dome: THREE.Mesh;
  private readonly uStorm: N = T.uniform(0);
  private readonly uMist: N = T.uniform(0);
  private readonly uHaze: N;
  private readonly uSun: N;
  private readonly uDusty: N;
  private readonly power: number;
  private storm = 0;
  private env: THREE.RenderTarget | null = null;
  private csm: CSMShadowNode | null = null;

  constructor(scene: THREE.Scene, private pal: Palette, quality: number) {
    this.dir = sunDirection(pal);
    const ground = new THREE.Color(pal.ground[3]).lerp(new THREE.Color(pal.ground[0]), 0.5);
    this.air = new Atmosphere(this.dir, pal.dustiness, new THREE.Color(pal.dust), ground);
    const s = this.air.sunlight, m = Math.max(...s), a = this.air.mean();
    this.power = m;
    this.sunColor = new THREE.Color(s[0] / m, s[1] / m, s[2] / m);
    this.ambient = new THREE.Color(a[0], a[1], a[2]);
    this.uHaze = T.uniform(1 / pal.visibility);
    this.uSun = T.uniform(this.dir);
    const dusty = new THREE.Color(pal.dust).multiplyScalar(0.34 * m * Math.max(0.35, this.dir.y));
    this.uDusty = T.uniform(dusty);

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 24), this.domeMaterial(false, ground));
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;

    // perspetiva aérea: a cor do ar é a do céu junto ao horizonte, nessa direção
    const away = T.positionWorld.sub(T.cameraPosition), d = away.length();
    // neblina do mar: densa junto à água, desfaz-se com a altura
    const sea = d.mul(this.uMist).mul(T.exp(T.positionWorld.y.max(T.cameraPosition.y.sub(6)).sub(SEA).max(0).div(-26))).div(1150);
    const k = T.float(1).sub(T.exp(d.mul(this.uHaze).add(sea).negate())).max(T.smoothstep(FAR * 0.72, FAR * 0.97, d));
    const low = this.sample(away.div(d).mul(T.vec3(1, 0, 1)).add(T.vec3(0, 0.012, 0)).normalize());
    const airColor = T.mix(T.mix(low, this.seaAir(low), this.uMist), this.uDusty, this.uStorm);
    (scene as unknown as { fogNode: N }).fogNode = T.fog(airColor, k);

    this.sun = new THREE.DirectionalLight(this.sunColor, m);
    this.sun.castShadow = true;
    const c = this.sun.shadow.camera;
    c.near = 1;
    c.far = 700;
    const size = quality === 2 ? 2048 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.04;
    if (quality > 0) {
      this.csm = new CSMShadowNode(this.sun, { cascades: 3, maxFar: 340, mode: 'custom', lightMargin: 180, customSplitsCallback: (_n: number, _a: number, far: number, out: number[]) => out.push(16 / far, 72 / far, 1) } as never);
      (this.sun.shadow as unknown as { shadowNode: unknown }).shadowNode = this.csm;
    } else {
      c.left = c.bottom = -48;
      c.right = c.top = 48;
    }
    this.group.add(this.dome, this.sun, this.sun.target);
  }

  /** Ar húmido: mais branco e um pouco mais claro do que o pó do deserto. */
  private seaAir(c: N): N {
    return T.mix(c, T.vec3(T.luminance(c)).mul(T.vec3(0.97, 1.02, 1.08)), 0.7).mul(1.08);
  }

  /** Cor do céu numa direção, lida da tabela da atmosfera. */
  private sample(d: N): N {
    const flat = T.normalize(d.xz.add(T.vec2(1e-5, 0))), s = T.normalize(this.uSun.xz);
    const az = T.acos(flat.dot(s).clamp(-0.99999, 0.99999)).div(Math.PI), v = T.sqrt(T.asin(d.y.clamp(0, 1)).div(Math.PI / 2));
    return T.texture(this.air.texture, T.vec2(az.mul(127 / 128).add(0.5 / 128), v.mul(127 / 128).add(0.5 / 128))).level(0).rgb;
  }

  private domeMaterial(env: boolean, ground: THREE.Color) {
    const m = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    const pal = this.pal, noise = noiseTexture(), sunC = new THREE.Color().copy(this.sunColor).multiplyScalar(this.power);
    m.colorNode = T.Fn(() => {
      const d = T.normalize(T.positionLocal), up = d.y.max(0), s = d.dot(this.uSun).max(0);
      const c = this.sample(d).toVar();
      // cirros finos, esticados pelo vento
      const p = d.xz.div(up.add(0.16)).mul(T.vec2(0.5, 0.95)).add(this.uT.mul(T.vec2(0.0016, 0.0008)));
      const warp = T.texture(noise, p.mul(0.11)).level(0).xy.sub(0.5);
      const n = T.texture(noise, p.mul(T.vec2(0.13, 0.05)).add(warp.mul(0.3))).level(0).x.mul(0.55).add(T.texture(noise, p.mul(T.vec2(0.5, 0.16)).add(warp)).level(0).y.mul(0.3)).add(T.texture(noise, p.mul(T.vec2(1.9, 0.7)).add(warp)).level(0).z.mul(0.15));
      const cover = T.smoothstep(0.66 - pal.clouds * 0.2, 0.92 - pal.clouds * 0.12, n).mul(T.smoothstep(0.03, 0.3, d.y)).mul(0.62);
      const cl = T.vec3(sunC.r, sunC.g, sunC.b).mul(T.float(0.13).add(s.pow(6).mul(0.16))).add(c.mul(0.45));
      c.assign(T.mix(c, cl, cover));
      const clear = cover.oneMinus().toVar();
      if (pal.heavy > 0) {
        // nuvens baixas: base carregada e fria, bordos acesos do lado do sol
        const q = d.xz.div(up.add(0.14)).mul(0.62).add(this.uT.mul(T.vec2(0.0021, 0.0011))), toSun = T.vec2(this.dir.x, this.dir.z).normalize();
        const mass = (at: N) => {
          const w = T.texture(noise, at.mul(0.05)).level(0).zw.sub(0.5).mul(0.16);
          return T.texture(noise, at.mul(T.vec2(0.043, 0.071)).add(w)).level(0).x.mul(0.62).add(T.texture(noise, at.mul(0.19).add(w)).level(0).y.mul(0.26)).add(T.texture(noise, at.mul(0.63).add(w)).level(0).z.mul(0.12));
        };
        const lo = 0.66 - pal.heavy * 0.27, m0 = mass(q).toVar(), m1 = mass(q.add(toSun.mul(0.42)));
        const body = T.smoothstep(lo, lo + 0.1, m0).mul(T.smoothstep(0.015, 0.1, d.y)).toVar(), thick = T.smoothstep(lo + 0.02, lo + 0.24, m0);
        const rimLight = m0.sub(m1).mul(5).add(0.35).clamp(0, 1).mul(thick.mul(0.75).oneMinus());
        const base = T.mix(c, T.vec3(T.luminance(c)), 0.45).mul(T.mix(T.float(0.62), T.float(0.24), thick));
        const sunny = T.vec3(sunC.r, sunC.g, sunC.b).mul(rimLight.mul(T.float(0.075).add(s.pow(5).mul(0.16))));
        c.assign(T.mix(c, base.add(sunny), body.mul(0.95)));
        clear.mulAssign(body.mul(0.97).oneMinus());
        // o azul entre nuvens escurece para cima, como num céu de tempo instável
        c.mulAssign(T.mix(T.float(1), T.float(1 - pal.heavy * 0.34), T.smoothstep(0.05, 0.6, d.y)));
      }
      if (!env) {
        // montanhas a dezenas de quilómetros, já quase da cor do ar
        if (pal.peaks > 0) {
          const a = T.normalize(d.xz);
          for (let i = 0; i < 2; i++) {
            const q = a.mul(0.22 + i * 0.17).add(0.3 + i * 0.37);
            const r = T.abs(T.texture(noise, q).level(0).x.sub(0.5)).mul(2).oneMinus().mul(0.5).add(T.abs(T.texture(noise, q.mul(2.7)).level(0).y.sub(0.5)).mul(2).oneMinus().mul(0.3)).add(T.abs(T.texture(noise, q.mul(7.3)).level(0).z.sub(0.5)).mul(2).oneMinus().mul(0.13));
            // o Alto Atlas é uma muralha contínua, e só existe do lado sul
            const atlas = pal.snow && i === 0, top = r.sub(atlas ? 0.36 : 0.56).mul(pal.peaks * (0.13 - i * 0.045)).mul(atlas ? T.smoothstep(-0.25, 0.35, a.dot(T.vec2(0.3, 0.954))) : 1);
            const rock = T.vec3(ground.r, ground.g, ground.b).mul(sunC.r * 0.09).toVar();
            if (pal.snow && i === 0) {
              // Alto Atlas: neve acima de meia encosta, rasgada pelas arestas
              // neve rasgada nas duas direções da encosta; branca do lado do sol, azulada nas faces em sombra
              const face = T.vec2(T.atan(d.x, d.z), d.y.mul(1.35)), n = T.texture(noise, face.mul(2.6)).level(0), f = T.texture(noise, face.mul(9.5)).level(0);
              const s = T.smoothstep(0.024, 0.046, d.y.add(n.x.sub(0.5).mul(0.05)).add(f.y.sub(0.5).mul(0.018))).mul(T.smoothstep(0.3, 0.46, f.x.mul(0.6).add(n.z.mul(0.4)))).mul(0.92);
              const lit = T.smoothstep(0.43, 0.57, n.y.mul(0.5).add(f.z.mul(0.5))), cold = T.luminance(T.vec3(sunC.r, sunC.g, sunC.b));
              rock.assign(T.mix(rock.mul(T.vec3(0.78, 0.86, 1.1)).mul(lit.mul(0.5).add(0.7)), T.mix(T.vec3(0.62, 0.74, 1).mul(cold.mul(0.095)), T.vec3(1, 0.96, 0.9).mul(cold.mul(0.18)), lit), s));
            }
            const far = this.sample(T.normalize(T.vec3(d.x, 0.012, d.z)));
            c.assign(T.mix(c, T.mix(far, rock, T.float(i === 0 ? (pal.snow ? 0.46 : 0.24) : 0.4).mul(T.smoothstep(-0.004, 0.034, d.y))), T.smoothstep(top.add(0.0009), top.sub(0.0009), d.y).mul(T.step(0, top))));
          }
        }
        const disc = T.smoothstep(0.999955, 0.999975, s);
        c.addAssign(T.vec3(sunC.r, sunC.g, sunC.b).mul(disc.mul(60).mul(clear.pow(2)).add(s.pow(2600).mul(0.7).add(s.pow(260).mul(0.05)).mul(clear.mul(0.85).add(0.15)))).mul(this.uStorm.oneMinus().pow(3)));
      }
      c.assign(T.mix(c, this.seaAir(this.sample(T.normalize(T.vec3(d.x, 0.012, d.z)))), this.uMist.mul(T.smoothstep(0.16, 0, d.y)).mul(0.92)));
      c.assign(T.mix(c, this.uDusty.mul(d.y.mul(0.35).add(0.95)), this.uStorm.mul(T.smoothstep(0.35, 1.1, d.y).mul(0.4).oneMinus())));
      if (env) {
        // chão iluminado, visto de baixo nas superfícies que refletem
        const g = T.vec3(ground.r, ground.g, ground.b).mul(T.vec3(sunC.r, sunC.g, sunC.b).mul(this.dir.y / Math.PI).add(T.vec3(this.ambient.r, this.ambient.g, this.ambient.b))).mul(0.85);
        // manchas no chão e uma linha de horizonte recortada: é o que dá desenho ao brilho da chapa
        const spot = T.texture(noise, d.xz.div(d.y.negate().max(0.07)).mul(0.13)).level(0).x.sub(0.5).mul(1.1).add(1);
        const ridge = T.texture(noise, T.normalize(d.xz).mul(0.31)).level(0).x.sub(0.32).max(0).mul(0.11);
        c.assign(T.mix(g.mul(spot), c, T.smoothstep(-0.008, 0.008, d.y.sub(ridge))));
        c.mulAssign(T.smoothstep(0, 0.05, d.y.sub(ridge.mul(0.4)).abs()).mul(0.55).add(0.45));
      }
      return c;
    })();
    return m;
  }

  /** Céu e chão desta região como luz ambiente de toda a cena. */
  bakeEnvironment(r: WebGPURenderer, scene: THREE.Scene) {
    const ground = new THREE.Color(this.pal.ground[3]).lerp(new THREE.Color(this.pal.ground[0]), 0.5), mat = this.domeMaterial(true, ground);
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 48, 32), pm = new PMREMGenerator(r);
    s.add(new THREE.Mesh(g, mat));
    this.env = pm.fromScene(s, 0, 0.1, 100) as unknown as THREE.RenderTarget;
    scene.environment = this.env.texture;
    scene.environmentIntensity = 1;
    pm.dispose();
    g.dispose();
    mat.dispose();
  }

  /** Exposição de partida, calculada da luz da etapa. */
  get exposure() {
    return 0.2 / ((this.power * this.dir.y / Math.PI + this.ambient.r) * 0.3);
  }

  dispose() {
    this.env?.dispose();
    this.csm?.dispose();
    this.air.dispose();
  }

  get sunPower() {
    return 1 - this.storm * 0.9;
  }

  /** Neblina do Atlântico, 0 a 1. */
  setMist(k: number) {
    this.uMist.value = k;
  }

  /** Tempestade de areia, 0 a 1. */
  setStorm(k: number) {
    if (Math.abs(k - this.storm) < 0.002) return;
    this.storm = this.uStorm.value = k;
    this.uHaze.value = 1 / this.pal.visibility + k * k / 42;
    this.sun.intensity = this.power * (1 - 0.8 * k);
  }

  update(cam: THREE.Vector3, focus: THREE.Vector3) {
    this.dome.position.copy(cam);
    if (this.csm) {
      // as cascatas seguem a câmara; aqui só conta a direção
      this.sun.target.position.set(0, 0, 0);
      this.sun.position.copy(this.dir).multiplyScalar(200);
      return;
    }
    const g = 0.375, x = Math.round(focus.x / g) * g, z = Math.round(focus.z / g) * g, y = Math.round(focus.y);
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x + this.dir.x * 300, y + this.dir.y * 300, z + this.dir.z * 300);
  }

  /** Recalcula as cascatas quando a câmara muda de focal. */
  lens() {
    const c = this.csm as unknown as { camera: unknown; updateFrustums(): void } | null;
    if (c?.camera) c.updateFrustums();
  }
}
