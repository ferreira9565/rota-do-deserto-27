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
      const o = new THREE.Mesh(new THREE.PlaneGeometry(30, 24 + h.level * 4).rotateX(-Math.PI / 2), m);
      o.position.set(p.x, t.height(p.x, p.z) + 0.16 + h.level * 0.07, p.z);
      o.rotation.y = Math.atan2(-p.dx, -p.dz);
      this.group.add(o);
    }
  }

  private material(color: THREE.Color, opacity: number) {
    const m = new THREE.MeshLambertMaterial({ color, transparent: opacity < 1, opacity });
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = this.uniforms.uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT;').replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float d = distance(vW, cameraPosition), k = 1.0 - smoothstep(60.0, 500.0, d);
        float w = sin(vW.x * 0.9 + uT * 1.3) * sin(vW.z * 0.7 - uT) + sin(vW.x * 0.23 - vW.z * 0.31 + uT * 0.8);
        diffuseColor.rgb *= 1.0 + w * 0.09 * k;
        diffuseColor.rgb += smoothstep(1.25, 1.8, w) * 0.22 * k;`,
      );
    };
    return m;
  }

  update(dt: number) {
    this.uniforms.uT.value += dt;
  }
}
