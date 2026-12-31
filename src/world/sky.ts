import * as THREE from 'three';
import { sunDirection, type Palette } from './palette';

/** Céu em gradiente, sol, neblina e luz com sombras que acompanham o carro. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  private dome: THREE.Mesh;
  readonly dir: THREE.Vector3;
  readonly sunColor: THREE.Color;
  readonly uT = { value: 0 };
  private readonly fog: THREE.Fog;
  private readonly clear: THREE.Color;
  private readonly dusty: THREE.Color;
  private storm = 0;
  private env: THREE.WebGLRenderTarget | null = null;
  private uStorm = { value: 0 };

  constructor(scene: THREE.Scene, private pal: Palette, shadowSize = 2048) {
    this.clear = new THREE.Color(pal.fog);
    this.dusty = new THREE.Color(pal.dust).lerp(this.clear, 0.35);
    this.dir = sunDirection(pal);
    this.sunColor = new THREE.Color(pal.sun);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(pal.skyTop) },
        low: { value: new THREE.Color(pal.skyLow) },
        fogC: { value: new THREE.Color(pal.fog) },
        sunC: { value: new THREE.Color(pal.sun) },
        sunD: { value: this.dir },
        storm: this.uStorm,
        ground: { value: new THREE.Color(pal.ground[0]) },
        uT: this.uT,
        uClouds: { value: pal.clouds },
        uPeaks: { value: pal.peaks },
        uEnv: { value: 0 },
        dusty: { value: this.dusty },
      },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 top, low, fogC, sunC, sunD, dusty, ground; uniform float storm, uT, uClouds, uPeaks, uEnv; varying vec3 vD;
        float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
        // cristas de montanha: círculo no plano do ruído para fechar os 360 graus
        float ridge(vec2 a, float f, float o){ float n = 0.0, k = 0.5; vec2 p = a * f + o; for (int i = 0; i < 5; i++) { n += k * (1.0 - abs(vn(p) * 2.0 - 1.0)); p = p * 2.1 + 3.7; k *= 0.5; } return n; }
        void main(){
          vec3 d = normalize(vD);
          float h = max(d.y, 0.0), s = max(dot(d, sunD), 0.0);
          vec3 c = mix(low, top, 1.0 - exp(-h * 4.4));
          c = mix(fogC, c, smoothstep(0.0, 0.11, d.y));
          // nuvens altas, esticadas pelo vento
          if (d.y > 0.015) {
            vec2 p = d.xz / (d.y + 0.13) * vec2(0.75, 1.5) + uT * vec2(0.006, 0.003);
            float n = fbm(p + fbm(p * 1.7) * 0.7), m = smoothstep(0.62 - uClouds * 0.24, 0.98 - uClouds * 0.16, n) * smoothstep(0.015, 0.2, d.y);
            float thick = smoothstep(0.55, 1.0, fbm(p + sunD.xz * 0.14 + fbm(p * 1.7) * 0.7));
            vec3 lit = mix(vec3(1.0), sunC, 0.45) * (1.12 - thick * 0.4) + sunC * pow(s, 8.0) * 0.5;
            c = mix(c, lit, m * 0.72);
          }
          c += sunC * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.28);
          float disc = smoothstep(0.99945, 0.9997, s) * (1.0 - storm);
          if (uPeaks > 0.0 && d.y < 0.2) {
            vec2 a = normalize(d.xz);
            for (int i = 0; i < 2; i++) {
              float far = 1.0 - float(i), top1 = (ridge(a, 2.6 + float(i) * 1.7, 11.0 + float(i) * 9.0) - 0.42) * uPeaks * (0.1 + far * 0.045);
              float k = smoothstep(top1 + 0.0016, top1 - 0.0016, d.y);
              vec3 mc = mix(fogC, mix(ground, top, 0.45) * 0.62, (0.36 - far * 0.17) * smoothstep(-0.01, 0.05, d.y));
              mc += sunC * pow(s, 5.0) * 0.14;
              c = mix(c, mc, k * step(0.0, top1));
              disc *= 1.0 - k;
            }
          }
          c = mix(c, vec3(1.0, 0.95, 0.8) * 9.0, disc);
          c = mix(c, dusty * (0.92 + d.y * 0.25), storm * (1.0 - smoothstep(0.35, 1.1, d.y) * 0.5));
          if (uEnv > 0.5) c = mix(ground * 0.75, c, smoothstep(-0.04, 0.02, d.y));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    this.fog = new THREE.Fog(pal.fog, pal.haze[0], pal.haze[1]);
    scene.fog = this.fog;
    const hemi = new THREE.HemisphereLight(new THREE.Color(pal.hemiSky).lerp(this.sunColor, 0.45), pal.hemiGround, pal.hemiIntensity);
    this.sun = new THREE.DirectionalLight(pal.sun, pal.sunIntensity);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -48;
    c.right = c.top = 48;
    c.near = 10;
    c.far = 420;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.09;
    this.group.add(this.dome, hemi, this.sun, this.sun.target);
  }

  /** Céu e chão desta região como luz ambiente para as superfícies que refletem. */
  bakeEnvironment(r: THREE.WebGLRenderer, scene: THREE.Scene) {
    const mat = (this.dome.material as THREE.ShaderMaterial).clone();
    mat.uniforms.uEnv.value = 1;
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 24), pm = new THREE.PMREMGenerator(r);
    s.add(new THREE.Mesh(g, mat));
    this.env = pm.fromScene(s, 0.02, 0.1, 100);
    scene.environment = this.env.texture;
    scene.environmentIntensity = 0.6;
    pm.dispose();
    g.dispose();
    mat.dispose();
  }

  dispose() {
    this.env?.dispose();
  }

  get sunPower() {
    return 1 - this.storm * 0.9;
  }

  /** Tempestade de areia, 0 a 1. */
  setStorm(k: number) {
    if (Math.abs(k - this.storm) < 0.002) return;
    this.storm = this.uStorm.value = k;
    const q = Math.sqrt(k);
    this.fog.color.copy(this.clear).lerp(this.dusty, k);
    this.fog.near = this.pal.haze[0] * (1 - q) + 6 * q;
    this.fog.far = this.pal.haze[1] * (1 - q) + 125 * q;
    this.sun.intensity = this.pal.sunIntensity * (1 - 0.55 * k);
  }

  update(cam: THREE.Vector3, focus: THREE.Vector3) {
    this.dome.position.copy(cam);
    // encaixa no texel para as sombras não tremerem
    const g = 96 / 2048 * 8;
    const x = Math.round(focus.x / g) * g, z = Math.round(focus.z / g) * g, y = Math.round(focus.y);
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x + this.dir.x * 200, y + this.dir.y * 200, z + this.dir.z * 200);
  }
}
