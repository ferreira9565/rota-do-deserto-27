import * as THREE from 'three';

const MAX = 1300;

/** Pó: partículas grandes e suaves, em memória circular. */
export class Dust {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  /** idade, duração, tamanho, opacidade */
  private info = new Float32Array(MAX * 4);
  private col = new Float32Array(MAX * 3);
  private head = 0;
  private uniforms = { uScale: { value: 600 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1 } };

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
        varying float vA; varying vec3 vC; varying float vFogDepth;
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
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC; varying float vFogDepth;
        uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
        void main(){
          vec2 p = gl_PointCoord * 2.0 - 1.0;
          float d = dot(p, p);
          if (d > 1.0) discard;
          float a = (1.0 - d); a *= a;
          vec3 c = vC * (0.92 - p.y * 0.16);
          c = mix(c, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
          gl_FragColor = vec4(c, a * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  resize(heightPx: number, fovDeg: number) {
    this.uniforms.uScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, alpha: number, c: THREE.Color) {
    const i = this.head;
    this.head = (i + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.info.set([0, life, size, alpha], i * 4);
  }

  update(dt: number) {
    const k = Math.exp(-dt * 1.7);
    for (let i = 0; i < MAX; i++) {
      if (this.info[i * 4] >= this.info[i * 4 + 1]) continue;
      this.info[i * 4] += dt;
      const j = i * 3;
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
