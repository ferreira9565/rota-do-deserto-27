import * as THREE from 'three';
import { Noise2 } from '../core/noise';

const MAX = 2600;
/** Opacidade acima de 1 marca uma pedrinha: opaca, pequena e com peso. */
export const PEBBLE = 2;

/** Nuvem de ruído suave que dá corpo a cada partícula. */
function puffTexture(): THREE.DataTexture {
  const N = 128, n = new Noise2(41), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = 0.5 + n.get(x / 26, y / 26) * 0.55 + n.get(x / 11 + 9, y / 11) * 0.3 + n.get(x / 5, y / 5 + 7) * 0.16;
      d.fill(Math.max(0, Math.min(1, v)) * 255, (y * N + x) * 4, (y * N + x) * 4 + 4);
    }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Pó: partículas grandes e suaves, em memória circular. */
export class Dust {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  /** idade, duração, tamanho, opacidade */
  private info = new Float32Array(MAX * 4);
  private col = new Float32Array(MAX * 3);
  private head = 0;
  private uniforms = { uScale: { value: 600 }, uPuff: { value: puffTexture() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1 } };

  constructor() {
    this.info.fill(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('info', new THREE.BufferAttribute(this.info, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 info; attribute vec3 tint; uniform float uScale;
        varying float vA; varying vec3 vC; varying float vFogDepth; varying vec3 vR;
        void main(){
          float t = info.x / info.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vFogDepth = -mv.z;
          float size = info.z * (0.35 + 1.0 * sqrt(min(t, 1.0)));
          gl_PointSize = min(uScale * size / max(-mv.z, 0.5), 420.0);
          vA = t >= 1.0 ? 0.0 : info.w * smoothstep(0.0, 0.06, t) * (1.0 - t) * (1.0 - t) * smoothstep(1.5, 5.0, -mv.z);
          if (vA <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vC = tint;
          float id = float(gl_VertexID), ang = fract(id * 0.618) * 6.283 + t * (fract(id * 0.37) - 0.5) * 1.4;
          vR = vec3(cos(ang), sin(ang), fract(id * 0.731));
          if (info.w > 1.0) { gl_PointSize = max(uScale * info.z / max(-mv.z, 0.5), 1.0); vA = t >= 1.0 ? 0.0 : 2.0; if (t >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC; varying float vFogDepth; varying vec3 vR;
        uniform vec3 fogColor, uSun, uSunCol; uniform float fogNear, fogFar; uniform sampler2D uPuff;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0; p.y = -p.y;
          float d = dot(p, p), a, l;
          vec3 c;
          if (vA > 1.0) {
            if (d > 0.8) discard;
            a = 1.0;
            c = vC * (0.55 + 0.6 * max(dot(normalize(vec3(p, 0.6)), uSun), 0.0));
          } else {
            if (d > 1.0) discard;
            vec2 q = mat2(vR.x, vR.y, -vR.y, vR.x) * p;
            float n = texture2D(uPuff, q * 0.34 + vR.z * 7.0).r;
            a = (1.0 - d) * smoothstep(0.12, 0.85, n * 1.25 - d * 0.42 + 0.12) * 1.5 * vA;
            // luz do sol de lado e, em contraluz, a poeira acende-se
            vec3 nn = normalize(vec3(p + (n - 0.5) * 0.9, 0.75));
            l = max(dot(nn, uSun), 0.0);
            float back = max(-uSun.z, 0.0);
            c = vC * (0.6 + l * 0.52) + uSunCol * back * back * (1.0 - a) * 0.22;
          }
          c = mix(c, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
          gl_FragColor = vec4(c, min(a, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  /** Tamanho em ecrã e direção do sol vista da câmara. */
  aim(heightPx: number, cam: THREE.PerspectiveCamera, sun: THREE.Vector3, color: THREE.Color) {
    this.uniforms.uScale.value = heightPx / (2 * Math.tan((cam.fov * Math.PI) / 360));
    this.uniforms.uSun.value.copy(sun).transformDirection(cam.matrixWorldInverse);
    this.uniforms.uSunCol.value.copy(color);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, alpha: number, c: THREE.Color) {
    const i = this.head;
    this.head = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.info.set([0, life, size, alpha], i * 4);
  }

  dispose() {
    this.uniforms.uPuff.value.dispose();
  }

  update(dt: number) {
    const k = Math.exp(-dt * 1.7);
    for (let i = 0; i < MAX; i++) {
      if (this.info[i * 4] >= this.info[i * 4 + 1]) continue;
      this.info[i * 4] += dt;
      const j = i * 3;
      if (this.info[i * 4 + 3] > 1) {
        this.vel[j + 1] -= 9.81 * dt;
        for (let q = 0; q < 3; q++) this.pos[j + q] += this.vel[j + q] * dt;
        continue;
      }
      this.vel[j] = this.vel[j] * k + 1.1 * (1 - k); // brisa
      this.vel[j + 1] = this.vel[j + 1] * k + 0.25 * (1 - k);
      this.vel[j + 2] *= k;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.info.needsUpdate = a.tint.needsUpdate = true;
  }
}
