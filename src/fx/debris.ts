import * as THREE from 'three';

interface Bit { o: THREE.Object3D; mid: THREE.Vector3; r: number; v: THREE.Vector3; w: THREE.Vector3; still: number }
const MAX = 10;

/** Peças caídas: voam, batem no chão, rebolam e ficam para trás na pista. */
export class Debris {
  private list: Bit[] = [];
  constructor(private scene: THREE.Scene, private ground: (x: number, z: number) => number) {}

  add(g: THREE.Object3D, vel: { x: number; y: number; z: number }) {
    const b = new THREE.Box3().setFromObject(g), mid = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    // o eixo de rotação passa pelo meio da peça
    const o = new THREE.Group();
    o.position.copy(mid);
    this.scene.add(o);
    o.attach(g);
    const r = Math.random;
    this.list.push({ o, mid, r: Math.min(size.x, size.y, size.z) * 0.5 + 0.04, v: new THREE.Vector3(vel.x * 0.8 + (r() - 0.5) * 3, Math.max(vel.y, 0) + 1.5 + r() * 2.5, vel.z * 0.8 + (r() - 0.5) * 3), w: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(14), still: 0 });
    if (this.list.length > MAX) this.scene.remove(this.list.shift()!.o);
  }

  update(dt: number) {
    for (const b of this.list) {
      if (b.still > 0.4) continue;
      const { o, v, w } = b;
      v.y -= 9.81 * dt;
      o.position.addScaledVector(v, dt);
      const a = w.length();
      if (a > 1e-3) o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(w.clone().divideScalar(a), a * dt));
      const y = this.ground(o.position.x, o.position.z) + b.r;
      if (o.position.y < y) {
        o.position.y = y;
        if (v.y < 0) v.y = v.y < -1.5 ? -v.y * 0.3 : 0;
        const k = Math.exp(-dt * 5);
        v.x *= k;
        v.z *= k;
        w.multiplyScalar(Math.exp(-dt * 4));
        b.still = v.lengthSq() < 0.2 ? b.still + dt : 0;
      }
    }
  }
}
