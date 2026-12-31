import * as THREE from 'three';
import { clamp, damp } from './math';
import type { VehicleSpec } from '../data/vehicles';
import type { Terrain } from '../world/terrain';

export const CAMERAS = ['Perseguição', 'Capô', 'Interior'] as const;

export class CameraRig {
  mode = 0;
  readonly cam = new THREE.PerspectiveCamera(62, 1, 0.08, 2600);
  private yaw = 0;
  private y = 0;
  private dist = 8;
  private shake = 0;
  private look = new THREE.Vector3();
  private t = 0;

  constructor(private terrain: Terrain, private view: VehicleSpec['camera']) {
    this.dist = view.dist;
  }

  snap(car: THREE.Object3D) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(car.quaternion);
    this.yaw = Math.atan2(-f.x, -f.z);
    this.y = car.position.y;
  }

  bump(v: number) {
    this.shake = Math.min(1, this.shake + v);
  }

  update(car: THREE.Object3D, vel: { x: number; y: number; z: number }, speed: number, rough: number, dt: number) {
    this.t += dt;
    this.shake = damp(this.shake, 0, 5, dt);
    const cam = this.cam, f = new THREE.Vector3(0, 0, -1).applyQuaternion(car.quaternion);
    const fast = clamp(speed / 45, 0, 1);
    if (this.mode === 0) {
      // segue a direção do movimento mais do que o nariz: vê-se a derrapagem
      let want = Math.atan2(-f.x, -f.z);
      const h = Math.hypot(vel.x, vel.z);
      if (h > 4 && vel.x * f.x + vel.z * f.z > 0) {
        const vy = Math.atan2(-vel.x, -vel.z);
        want += Math.atan2(Math.sin(vy - want), Math.cos(vy - want)) * 0.45;
      }
      const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += d * (1 - Math.exp(-dt * 5.2));
      this.y = damp(this.y, car.position.y, 9, dt);
      this.dist = damp(this.dist, this.view.dist + fast * 1.9, 3, dt);
      const px = car.position.x + Math.sin(this.yaw) * this.dist, pz = car.position.z + Math.cos(this.yaw) * this.dist;
      const ground = this.terrain.height(px, pz) + 1.1;
      cam.position.set(px, Math.max(this.y + this.view.height, ground), pz);
      this.look.set(car.position.x - Math.sin(this.yaw) * 5, this.y + this.view.height * 0.43, car.position.z - Math.cos(this.yaw) * 5);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
    } else {
      const eye = new THREE.Vector3(...(this.mode === 1 ? this.view.hood : this.view.eye));
      cam.position.copy(eye.applyQuaternion(car.quaternion)).add(car.position);
      cam.quaternion.copy(car.quaternion);
      cam.rotateX(-0.045);
    }
    const s = (this.shake * 0.05 + rough * fast * 0.25) * (this.mode === 0 ? 1 : 0.35);
    cam.position.y += Math.sin(this.t * 47) * s;
    cam.position.x += Math.sin(this.t * 39 + 1) * s * 0.6;
    const fov = (this.mode === 2 ? 68 : 60) + fast * 13 + (cam.aspect < 1 ? 14 : 0);
    if (Math.abs(fov - cam.fov) > 0.05) {
      cam.fov = damp(cam.fov, fov, 4, dt);
      cam.updateProjectionMatrix();
    }
  }
}
