import * as THREE from 'three';
import { BlendMode, NodeMaterial, QuadMesh, RenderPipeline, RenderTarget, type WebGPURenderer } from 'three/webgpu';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js';
import { motionBlur } from 'three/examples/jsm/tsl/display/MotionBlur.js';
import { sharpen } from 'three/examples/jsm/tsl/display/SharpenNode.js';
import { traa } from 'three/examples/jsm/tsl/display/TRAANode.js';
import { cutCamera, stillVelocity, trackCamera } from './motion';
import { T, type N } from './tsl';

/** 0 = direto para o ecrã, 1 = exposição, brilho e FXAA, 2 = mais oclusão ambiente, antisserrilhado temporal e arrasto. */
export type Quality = 0 | 1 | 2;
export const QUALITIES = ['Baixa', 'Média', 'Alta'] as const;

/** Os ecrãs e o roadbook emitem luz: acompanham a exposição para se lerem de dia e de noite. */
export const screenLevel = T.uniform(1);

/** Passos de ecrã: oclusão, antisserrilhado, arrasto de movimento, brilho e curva AgX com exposição automática. */
export class Post {
  motion = true;
  exposure = 1;
  /** Claridade pretendida para a região: a hamada clara fica mais clara do que o reg negro. */
  light = 1;
  /** Quanto a revelação aquece e satura, 0 a 1: menos onde o chão já é quase cor de palha. */
  readonly uWarm: N = T.uniform(1);
  private pipe: RenderPipeline | null = null;
  private built = '';
  private scene: THREE.Scene | null = null;
  private cam: THREE.Camera | null = null;
  private free: (() => void)[] = [];
  private beauty: THREE.Texture | null = null;
  private meter = new Meter();
  private uExp = T.uniform(1);
  private uBlur = T.uniform(0);
  /** Defeitos de objetiva: cantos escuros e grão, 0 a 1. */
  readonly uLens: N = T.uniform(1);
  private uGrain: N = T.uniform(0);
  /** Cor e contraste da revelação: 0 contido, 0,5 de origem, 1 muito vivo. */
  private uVivid: N = T.uniform(0.5);
  set vivid(v: number) {
    this.uVivid.value = v;
  }
  /** Contagem de todo o fotograma, com sombras e passos de ecrã. */
  readonly stats = { tris: 0, calls: 0 };

  constructor(private r: WebGPURenderer, public quality: Quality) {
    r.toneMapping = THREE.AgXToneMapping;
  }

  private build(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const id = `${this.quality}|${this.motion}`;
    if (this.pipe && id === this.built && scene === this.scene && cam === this.cam) return;
    this.release();
    this.built = id;
    this.scene = scene;
    this.cam = cam;
    const high = this.quality === 2;
    const sp: N = T.pass(scene, cam, { samples: 0 });
    if (high) {
      // sem isto, um grão de pó quase transparente apagava a velocidade do que está por trás
      const out = T.mrt({ output: T.output, velocity: stillVelocity(T.positionWorld) });
      out.setBlendMode('velocity', new BlendMode(THREE.MaterialBlending));
      sp.setMRT(out);
    }
    const col = sp.getTextureNode('output'), depth = sp.getTextureNode('depth');
    this.beauty = sp.getTexture('output');
    let c: N = col;
    if (high) {
      const occ: N = ao(depth, null as never, cam);
      occ.resolutionScale = 0.5;
      occ.radius.value = 0.7;
      occ.thickness.value = 1.2;
      occ.samples.value = 8;
      occ.useTemporalFiltering = true;
      const far = T.smoothstep(40, 110, sp.getViewZNode().negate());
      c = T.vec4(col.rgb.mul(T.mix(occ.getTextureNode().r.mul(0.6).add(0.4), 1, far.max(sp.getTextureNode('velocity').z.clamp(0, 1)))), 1);
      const taa: N = traa(c, depth, sp.getTextureNode('velocity'), cam);
      this.free.push(() => occ.dispose(), () => taa.dispose());
      c = taa;
      if (this.motion) {
        const v = sp.getTextureNode('velocity').xy.mul(T.vec2(0.5, -0.5)).mul(this.uBlur);
        c = motionBlur(taa.getTextureNode ? taa.getTextureNode() : taa, v.mul(T.min(T.float(0.035).div(v.length().max(1e-5)), 1)), T.int(8));
      }
    }
    const glow: N = bloom((high ? c : col) as never, 0.17, 0.72, 1.5);
    this.free.push(() => glow.dispose(), () => sp.dispose());
    const hdr = T.max(c.rgb.add(glow.rgb), 0).mul(this.uExp).mul(1.14);
    // revelação: negros fundos, contraste forte e cores vivas; a curva AgX sozinha sai lavada
    const grade = T.Fn(([x]: N[]) => {
      const o = x.toVar();
      const v = this.uVivid;
      o.assign(o.sub(v.mul(0.05)).div(T.float(1).sub(v.mul(0.08))).clamp(0, 1));
      o.assign(T.mix(o, o.mul(o).mul(T.float(3).sub(o.mul(2))), T.mix(T.float(0.5), T.float(1.3), v)).clamp(0, 1));
      // satura mais o que está baço do que o que já tem cor, para nada ficar fluorescente
      const l = T.luminance(o).toVar(), has = T.max(o.r, T.max(o.g, o.b)).sub(T.min(o.r, T.min(o.g, o.b)));
      const more = T.mix(T.float(-0.12), T.float(0.6), v).mul(this.uWarm).mul(T.mix(T.float(1), T.float(0.45), has.mul(1.4).clamp(0, 1)));
      o.assign(T.mix(T.vec3(l), o, more.add(1)).max(0));
      o.mulAssign(T.mix(T.vec3(1), T.mix(T.vec3(0.94, 0.99, 1.08), T.vec3(1.045, 1.0, 0.94), T.smoothstep(0.08, 0.7, l)), this.uWarm));
      // a objetiva escurece nos cantos
      const q = T.screenUV.sub(0.5).mul(T.vec2(1.05, 0.9));
      return o.mul(T.float(1).sub(T.smoothstep(0.1, 0.62, q.dot(q).mul(1.35)).mul(this.uLens).mul(0.2))).clamp(0, 1);
    });
    const ldr = T.vec4(grade(T.renderOutput(T.vec4(hdr, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb), 1);
    const sharp: N = high ? sharpen(T.convertToTexture(ldr) as never, 0.45 as never) : fxaa(T.convertToTexture(ldr));
    if (high) this.free.push(() => sharp.dispose());
    // grão de sensor: anda de fotograma para fotograma e nota-se mais nos meios-tons
    const seed = T.screenCoordinate.x.add(T.screenCoordinate.y.mul(1999)).add(this.uGrain), y = T.luminance(sharp.rgb);
    const grain = T.hash(seed).add(T.hash(seed.add(7.7))).sub(1).mul(y.mul(y.oneMinus()).mul(this.uLens).mul(0.055).add(1 / 255));
    const p = (this.pipe = new RenderPipeline(this.r));
    p.outputColorTransform = false;
    p.outputNode = T.vec4(sharp.rgb.add(grain), 1);
    this.free.push(() => p.dispose());
  }

  private release() {
    for (const f of this.free) f();
    this.free = [];
    this.pipe = null;
    this.beauty = null;
  }

  private filter = '';
  private look(f: string) {
    if (f !== this.filter) this.r.domElement.style.filter = this.filter = f;
  }

  /** Esquece a cena anterior antes de ela ser destruída. */
  reset(exposure: number) {
    this.release();
    this.meter.reset(exposure);
    cutCamera();
    this.exposure = exposure;
  }

  /** `fixed`: exposição certa, para cenas de luz constante. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, dt: number, interior = false, fixed?: number) {
    const { r } = this;
    if (fixed) this.exposure = fixed;
    trackCamera(cam);
    r.info.autoReset = false;
    r.info.reset();
    if (this.quality === 0) {
      this.release();
      r.toneMappingExposure = this.exposure;
      r.render(scene, cam);
      // sem passos de ecrã, a cor e o contraste ficam a cargo do browser
      const v = this.uVivid.value;
      this.look(`contrast(${(1 + v * 0.32).toFixed(2)}) saturate(${(1 + v * 0.36).toFixed(2)})`);
    } else {
      this.look('');
      this.build(scene, cam);
      // meio obturador a 60 imagens por segundo, seja qual for o ritmo
      this.uBlur.value = Math.min(1, 0.5 / (60 * Math.max(dt, 1 / 240)));
      this.uExp.value = this.exposure;
      this.uGrain.value = (this.uGrain.value + 137.31) % 4001;
      this.pipe!.render();
      if (!fixed) this.meter.measure(r, this.beauty!, dt, interior, this.light, (e) => (this.exposure = e));
    }
    this.stats.tris = r.info.render.triangles;
    this.stats.calls = r.info.render.drawCalls;
    screenLevel.value = 0.62 / this.exposure;
  }
}

/** Fotómetro: média logarítmica da imagem, lida sem bloquear e suavizada no tempo. */
class Meter {
  private rt = new RenderTarget(32, 18, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private mat = new NodeMaterial();
  private quad = new QuadMesh(this.mat);
  private src: N = T.texture(new THREE.Texture());
  private busy = false;
  private wait = 0;
  private want = 1;
  private now = 1;
  private base = 1;
  private epoch = 0;

  constructor() {
    const px = T.vec2(1 / 32, 1 / 18);
    let s: N = T.float(0);
    for (const [x, y] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) s = s.add(T.log2(T.luminance(this.src.sample(T.uv().add(px.mul(T.vec2(x, y)))).rgb).clamp(1e-3, 20)));
    this.mat.fragmentNode = T.vec4(s.div(4), 0, 0, 1);
  }

  reset(e: number) {
    this.now = this.want = this.base = e;
    this.epoch++;
    this.wait = 0;
  }

  measure(r: WebGPURenderer, tex: THREE.Texture, dt: number, interior: boolean, light: number, set: (e: number) => void) {
    this.now += (this.want - this.now) * (1 - Math.exp(-dt * 1.6));
    set(this.now);
    if (this.busy || --this.wait > 0) return;
    this.wait = 6;
    this.busy = true;
    this.src.value = tex;
    const before = r.getRenderTarget(), at = this.epoch;
    r.setRenderTarget(this.rt);
    this.quad.render(r);
    r.setRenderTarget(before);
    r.readRenderTargetPixelsAsync(this.rt, 0, 0, 32, 18)
      .then((d) => {
        if (at !== this.epoch) return;
        let s = 0, w = 0;
        for (let j = 0; j < 18; j++)
          for (let i = 0; i < 32; i++) {
            const k = 1.2 - Math.hypot(i / 31 - 0.5, j / 17 - 0.5), v = d[(j * 32 + i) * 4];
            if (!Number.isFinite(v)) continue;
            s += v * k;
            w += k;
          }
        // só compensa parte da diferença: a sombra continua escura e a areia continua clara
        const l = 2 ** (s / w), key = (interior ? 0.15 : 0.165) * light;
        this.want = this.base * Math.min(1.7, Math.max(0.45, (key / l) ** 0.8 / this.base));
      })
      .catch(() => undefined)
      .finally(() => (this.busy = false));
  }
}
