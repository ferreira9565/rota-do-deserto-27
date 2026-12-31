import * as THREE from 'three';
import { SEA, type StageTerrain } from './stageTerrain';

/** Mar e passagens de água de uma etapa. */
export class Water {
  readonly group = new THREE.Group();
  private uniforms = { uT: { value: 0 } };

  constructor(t: StageTerrain, sky: string) {
    const deep = new THREE.Color('#1d6d86').lerp(new THREE.Color(sky), 0.18);
    const sea = t.sea;
    if (sea) {
      const m = this.material(deep, 1);
      const g = new THREE.PlaneGeometry(3000, sea.length, 1, 1).rotateX(-Math.PI / 2);
      const o = new THREE.Mesh(g, m);
      o.position.set(sea.x, SEA, sea.z);
      o.rotation.y = sea.yaw;
      this.group.add(o);
    }
    const wet = t.hazards.filter((h) => h.kind === 'agua');
    if (!wet.length) return;
    const m = this.material(new THREE.Color('#4d7f7c'), 0.8);
    for (const h of wet) {
      const p = t.track.pointAt(h.s);
      // nível pela cota mais baixa do leito, para a água não subir às margens
      let low = Infinity;
      for (let a = -7; a <= 7; a += 1.75) for (let b = -4; b <= 4; b += 2) low = Math.min(low, t.height(p.x + p.dx * a - p.dz * b, p.z + p.dz * a + p.dx * b));
      const o = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(17, 1, 12 + h.level * 2), m);
      o.position.set(p.x, low + 0.2 + h.level * 0.06, p.z);
      o.rotation.y = Math.atan2(-p.dx, -p.dz);
      this.group.add(o);
    }
  }

  private material(color: THREE.Color, opacity: number) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0, transparent: opacity < 1, opacity });
    const soft = opacity < 1;
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = this.uniforms.uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = length(uv - 0.5) * 2.0; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vR; uniform float uT;').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float d = distance(vW, cameraPosition), k = 1.0 - smoothstep(60.0, 500.0, d);
        float w = sin(vW.x * 0.9 + uT * 1.3) * sin(vW.z * 0.7 - uT) + sin(vW.x * 0.23 - vW.z * 0.31 + uT * 0.8);
        diffuseColor.rgb *= 1.0 + w * 0.09 * k;
        diffuseColor.rgb += smoothstep(1.25, 1.8, w) * ${soft ? '0.05' : '0.22'} * k;
        ${soft ? 'diffuseColor.a *= 1.0 - smoothstep(0.62, 1.0, vR);' : ''}`,
      ).replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        { vec2 q = vW.xz; float nk = (1.0 - smoothstep(20.0, 700.0, distance(vW, cameraPosition))) * ${soft ? '0.05' : '0.11'};
          vec3 wn = normalize(vec3(cos(q.x * 1.7 + uT * 1.6) * 0.6 + cos(q.x * 0.5 - q.y * 0.8 + uT) + cos(q.y * 3.9 + q.x * 2.7 + uT * 2.2) * 0.5, 1.0 / max(nk, 0.002), cos(q.y * 1.3 - uT * 1.2) * 0.7 + cos(q.y * 0.45 + q.x * 0.6 + uT * 0.7) + cos(q.x * 4.3 - q.y * 2.9 + uT * 1.9) * 0.5));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`,
      );
    };
    return m;
  }

  update(dt: number) {
    this.uniforms.uT.value += dt;
  }
}
