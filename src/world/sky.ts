import * as THREE from 'three';
import { sunDirection, type Palette } from './palette';

/** Céu em gradiente, sol, neblina e luz com sombras que acompanham o carro. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  private dome: THREE.Mesh;
  private dir: THREE.Vector3;

  constructor(scene: THREE.Scene, pal: Palette) {
    this.dir = sunDirection(pal);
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
      },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 top, low, fogC, sunC, sunD; varying vec3 vD;
        void main(){
          vec3 d = normalize(vD);
          float h = max(d.y, 0.0);
          vec3 c = mix(low, top, 1.0 - exp(-h * 4.4));
          c = mix(fogC, c, smoothstep(0.0, 0.11, d.y));
          float s = max(dot(d, sunD), 0.0);
          c += sunC * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.28);
          c = mix(c, vec3(1.0, 0.95, 0.8) * 9.0, smoothstep(0.99945, 0.9997, s));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.fog = new THREE.Fog(pal.fog, pal.haze[0], pal.haze[1]);
    const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
    this.sun = new THREE.DirectionalLight(pal.sun, pal.sunIntensity);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -48;
    c.right = c.top = 48;
    c.near = 10;
    c.far = 420;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.09;
    this.group.add(this.dome, hemi, this.sun, this.sun.target);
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
