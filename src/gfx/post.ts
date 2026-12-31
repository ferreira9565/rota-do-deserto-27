import * as THREE from 'three';

export type Quality = 0 | 1 | 2;
export const QUALITIES = ['Baixa', 'Média', 'Alta'] as const;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform vec2 uClip; uniform vec2 uTan;
  float linear(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }
  vec3 viewPos(vec2 uv, float d){ return vec3((uv * 2.0 - 1.0) * uTan * d, -d); }`;

/** Pós-processamento: oclusão ambiente, brilho, luz do sol na neblina e gradação de cor. */
export class Post {
  private main: THREE.WebGLRenderTarget | null = null;
  private ao!: THREE.WebGLRenderTarget;
  private b1!: THREE.WebGLRenderTarget;
  private b2!: THREE.WebGLRenderTarget;
  private c1!: THREE.WebGLRenderTarget;
  private c2!: THREE.WebGLRenderTarget;
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly cam = new THREE.OrthographicCamera();
  private readonly shared = { tDepth: { value: null as THREE.Texture | null }, uClip: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() } };
  private readonly mAo: THREE.ShaderMaterial;
  private readonly mBright: THREE.ShaderMaterial;
  private readonly mBlur: THREE.ShaderMaterial;
  private readonly mFinal: THREE.ShaderMaterial;
  private size = new THREE.Vector2();
  private built = '';

  constructor(private readonly r: THREE.WebGLRenderer, public quality: Quality) {
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, toneMapped = false) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped });
    this.quad.frustumCulled = false;
    this.mAo = mk(
      /* glsl */ `varying vec2 vUv; ${DEPTH}
      void main(){
        // meia resolução: ler sempre no centro de um píxel da profundidade
        vec2 uv0 = (floor(gl_FragCoord.xy) * 2.0 + 0.5) / vec2(textureSize(tDepth, 0));
        float d = linear(uv0);
        if (d > 90.0) { gl_FragColor = vec4(1.0, d, 0.0, 1.0); return; }
        vec3 p = viewPos(uv0, d), n = normalize(cross(dFdx(p), dFdy(p)));
        float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        float R = 0.75 + d * 0.012, occ = 0.0;
        vec2 px = R / (d * uTan * 2.0);
        px *= min(1.0, 0.16 / px.y);
        for (int i = 0; i < 10; i++) {
          float f = (float(i) + 0.5) / 10.0, a = a0 + f * 15.08;
          vec2 q = uv0 + vec2(cos(a), sin(a)) * px * f;
          vec3 v = viewPos(q, linear(q)) - p;
          float l = length(v);
          occ += max(dot(v / (l + 1e-4), n) - 0.14, 0.0) * smoothstep(R * 1.8, R * 0.4, l);
        }
        gl_FragColor = vec4(clamp(1.0 - occ * 0.27, 0.0, 1.0), d, 0.0, 1.0);
      }`,
      this.shared,
    );
    this.mBright = mk(
      /* glsl */ `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uCut;
      void main(){
        vec3 c = vec3(0.0);
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += min(texture2D(tIn, vUv + o * uPx).rgb, vec3(12.0)) * 0.25; }
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * (uCut > 0.0 ? smoothstep(uCut, uCut + 1.2, l) : 1.0), 1.0);
      }`,
      { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } },
    );
    this.mBlur = mk(
      /* glsl */ `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx;
      void main(){
        vec3 c = texture2D(tIn, vUv).rgb * 0.227;
        c += (texture2D(tIn, vUv + uPx * 1.385).rgb + texture2D(tIn, vUv - uPx * 1.385).rgb) * 0.3162;
        c += (texture2D(tIn, vUv + uPx * 3.231).rgb + texture2D(tIn, vUv - uPx * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { tIn: { value: null }, uPx: { value: new THREE.Vector2() } },
    );
    this.mFinal = mk(
      /* glsl */ `varying vec2 vUv; ${DEPTH}
      uniform sampler2D tIn, tAo, tB1, tB2; uniform vec2 uAoPx; uniform float uAo; uniform vec3 uSun, uSunCol; uniform mat4 uCamW;
      void main(){
        vec3 c = texture2D(tIn, vUv).rgb;
        float d = linear(vUv);
        if (uAo > 0.0 && d < 90.0) {
          float s = 0.0, w = 0.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 t = texture2D(tAo, vUv + vec2(float(x), float(y)) * uAoPx).rg;
            float k = 1.0 / (0.02 + abs(t.g - d) / d * 12.0);
            s += t.r * k; w += k;
          }
          c *= mix(1.0, s / w, uAo * (1.0 - smoothstep(35.0, 90.0, d)));
        }
        // a neblina acende-se para o lado do sol
        vec3 ray = normalize((uCamW * vec4(viewPos(vUv, 1.0), 0.0)).xyz);
        float toSun = max(dot(ray, uSun), 0.0);
        if (d < 2000.0) c += uSunCol * (1.0 - exp(-d / 850.0)) * (pow(toSun, 5.0) * 0.2 + pow(toSun, 24.0) * 0.22);
        c += texture2D(tB1, vUv).rgb * 0.16 + texture2D(tB2, vUv).rgb * 0.2;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = gl_FragColor.rgb;
        o = mix(o, o * o * (3.0 - 2.0 * o), 0.22);
        o = mix(vec3(dot(o, vec3(0.2126, 0.7152, 0.0722))), o, 1.07);
        vec2 q = vUv - 0.5;
        o *= 1.0 - dot(q, q) * 0.34;
        o += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor.rgb = o;
      }`,
      { ...this.shared, tIn: { value: null }, tAo: { value: null }, tB1: { value: null }, tB2: { value: null }, uAoPx: { value: new THREE.Vector2() }, uAo: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uCamW: { value: new THREE.Matrix4() } },
      true,
    );
  }

  private build() {
    this.r.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size, id = `${w}x${h}q${this.quality}`;
    if (id === this.built) return;
    this.built = id;
    this.free();
    const type = THREE.HalfFloatType, flat = (k: number) => new THREE.WebGLRenderTarget(Math.max(1, w >> k), Math.max(1, h >> k), { type, depthBuffer: false });
    this.main = new THREE.WebGLRenderTarget(w, h, { type, samples: this.quality === 2 ? 4 : 2 });
    this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ao = flat(1);
    this.b1 = flat(2);
    this.b2 = flat(2);
    this.c1 = flat(4);
    this.c2 = flat(4);
  }

  private free() {
    if (!this.main) return;
    this.main.depthTexture?.dispose();
    for (const t of [this.main, this.ao, this.b1, this.b2, this.c1, this.c2]) t.dispose();
    this.main = null;
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.quad, this.cam);
  }

  private blur(a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget) {
    const u = this.mBlur.uniforms;
    u.tIn.value = a.texture;
    u.uPx.value.set(1 / a.width, 0);
    this.pass(this.mBlur, b);
    u.tIn.value = b.texture;
    u.uPx.value.set(0, 1 / a.height);
    this.pass(this.mBlur, a);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, sun: THREE.Vector3, sunColor: THREE.Color, sunPower: number) {
    const { r } = this;
    if (this.quality === 0) {
      if (this.main) {
        this.free();
        this.built = '';
      }
      r.render(scene, cam);
      return;
    }
    this.build();
    const main = this.main!, s = this.shared, t = Math.tan((cam.fov * Math.PI) / 360);
    r.setRenderTarget(main);
    r.render(scene, cam);
    const info = { tris: r.info.render.triangles, calls: r.info.render.calls };
    s.tDepth.value = main.depthTexture;
    s.uClip.value.set(cam.near, cam.far);
    s.uTan.value.set(t * cam.aspect, t);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    if (this.quality === 2) this.pass(this.mAo, this.ao);
    const b = this.mBright.uniforms;
    b.tIn.value = main.texture;
    b.uPx.value.set(1 / main.width, 1 / main.height);
    b.uCut.value = 1.15;
    this.pass(this.mBright, this.b1);
    this.blur(this.b1, this.b2);
    b.tIn.value = this.b1.texture;
    b.uPx.value.set(1 / this.b1.width, 1 / this.b1.height);
    b.uCut.value = 0;
    this.pass(this.mBright, this.c1);
    this.blur(this.c1, this.c2);
    this.blur(this.c1, this.c2);
    const f = this.mFinal.uniforms;
    f.tIn.value = main.texture;
    f.tAo.value = this.ao.texture;
    f.tB1.value = this.b1.texture;
    f.tB2.value = this.c1.texture;
    f.uAo.value = this.quality === 2 ? 0.85 : 0;
    f.uAoPx.value.set(1 / this.ao.width, 1 / this.ao.height);
    f.uSun.value.copy(sun);
    f.uSunCol.value.copy(sunColor).multiplyScalar(sunPower);
    f.uCamW.value.copy(cam.matrixWorld);
    this.pass(this.mFinal, null);
    r.shadowMap.autoUpdate = auto;
    Object.assign(this.stats, info);
  }

  /** Contagem do desenho da cena, sem os passos de ecrã. */
  readonly stats = { tris: 0, calls: 0 };
}
