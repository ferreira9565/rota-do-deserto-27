import * as THREE from 'three';
import { clamp, damp } from './math';
import type { VehicleSpec } from '../data/vehicles';
import type { Terrain } from '../world/terrain';

export const CAMERAS = ['Perseguição', 'Capô', 'Interior'] as const;

export class CameraRig {
  mode = 0;
  readonly cam = new THREE.PerspectiveCamera(46, 1, 0.25, 12000);
  private yaw = 0;
  private y = 0;
  /** Distância da câmara de perseguição ao carro (m). */
  dist = 8;
  private shake = 0;
  private look = new THREE.Vector3();
  private t = 0;
  private lastV = new THREE.Vector3();
  /** Aceleração sentida a bordo, suavizada: frente, lado, cima (m/s²). */
  private g = new THREE.Vector3();
  private g0 = new THREE.Vector3();

  constructor(private terrain: Terrain, private view: VehicleSpec['camera']) {
    this.dist = view.dist;
  }

  snap(car: THREE.Object3D) {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(car.quaternion);
    this.yaw = Math.atan2(-f.x, -f.z);
    this.y = car.position.y;
    this.g.set(0, 0, 0);
    this.g0.set(0, 0, 0);
    this.lastV.set(NaN, 0, 0);
  }

  bump(v: number) {
    this.shake = Math.min(1, this.shake + v);
  }

  update(car: THREE.Object3D, vel: { x: number; y: number; z: number }, speed: number, rough: number, dt: number, lean = 0) {
    this.t += dt;
    this.shake = damp(this.shake, 0, 5, dt);
    const cam = this.cam, f = new THREE.Vector3(0, 0, -1).applyQuaternion(car.quaternion);
    const fast = clamp(speed / 45, 0, 1);
    // a cabeça e a câmara acusam as forças: recuam a acelerar, avançam a travar, fogem para fora da curva
    const v = new THREE.Vector3(vel.x, vel.y, vel.z);
    if (dt > 0 && !Number.isNaN(this.lastV.x)) {
      const a = this.lastV.negate().add(v).divideScalar(dt).clampLength(0, 25), r = new THREE.Vector3(1, 0, 0).applyQuaternion(car.quaternion), g = this.g;
      // dois filtros seguidos: o pescoço amortece as pancadas, não as copia
      const q = this.g0;
      q.set(damp(q.x, a.dot(f), 7, dt), damp(q.y, a.dot(r), 7, dt), damp(q.z, a.y, 7, dt));
      g.set(damp(g.x, q.x, 7, dt), damp(g.y, q.y, 7, dt), damp(g.z, q.z, 7, dt));
    }
    this.lastV.copy(v);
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
      // deixa passar o balanço do chassis, para se ver a suspensão a trabalhar, e acompanha o relevo
      this.y = damp(this.y, car.position.y, 4.5 + 14 * clamp(Math.abs(car.position.y - this.y) - 0.1, 0, 0.8), dt);
      this.dist = damp(this.dist, (this.view.dist * 1.08 + fast * 1.1) * (cam.aspect < 1 ? 1.35 : 1) + clamp(this.g.x * 0.12, -0.9, 0.9), 4, dt);
      const px = car.position.x + Math.sin(this.yaw) * this.dist, pz = car.position.z + Math.cos(this.yaw) * this.dist;
      const ground = this.terrain.height(px, pz) + 0.9, up = this.view.height * 0.8;
      cam.position.set(px, Math.max(this.y + up, ground), pz);
      this.look.set(car.position.x - Math.sin(this.yaw) * 5, this.y + this.view.height * 0.36, car.position.z - Math.cos(this.yaw) * 5);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      cam.rotateZ(clamp(-this.g.y * 0.005, -0.05, 0.05));
    } else {
      const eye = new THREE.Vector3(...(this.mode === 1 ? this.view.hood : this.view.eye));
      cam.position.copy(eye.applyQuaternion(car.quaternion)).add(car.position);
      cam.quaternion.copy(car.quaternion);
      const k = this.mode === 2 ? 1 : 0.3, g = this.g;
      cam.translateX(clamp(-g.y * 0.006, -0.06, 0.06) * k);
      cam.translateY(clamp(-g.z * 0.005, -0.06, 0.06) * k);
      cam.translateZ(clamp(g.x * 0.007, -0.08, 0.06) * k);
      cam.rotateX(-0.045 + clamp(g.x * 0.0022, -0.025, 0.02) * k);
      // na mota os olhos vão com ela, e o piloto endireita a cabeça para o horizonte
      cam.rotateZ(lean * 0.55 + (lean ? 0 : clamp(g.y * 0.004, -0.04, 0.04) * k));
      // e baixa os olhos para a torre de navegação
      if (this.mode === 2) cam.rotateX(-(this.view.down ?? 0));
    }
    // a bordo, o tremor vem do próprio chassis; atrás, só um eco do que a suspensão não filtra
    const s = (this.shake * 0.05 + (this.mode === 0 ? rough * fast * 0.035 : 0)) * (this.mode === 0 ? 1 : 0.35);
    if (this.mode === 0) cam.translateY(clamp(-this.g.z * 0.004, -0.05, 0.05));
    cam.position.y += Math.sin(this.t * 47) * s;
    cam.position.x += Math.sin(this.t * 39 + 1) * s * 0.6;
    // perto do vidro é preciso ver a 10 cm; cá fora ganha-se precisão ao longe
    const near = this.mode === 0 ? 0.25 : 0.06;
    if (near !== cam.near) {
      cam.near = near;
      cam.updateProjectionMatrix();
    }
    const fov = (this.mode === 2 ? 62 : this.mode === 1 ? 58 : 54) + fast * 8 + (cam.aspect < 1 ? 24 : 0);
    if (Math.abs(fov - cam.fov) > 0.05) {
      cam.fov = damp(cam.fov, fov, 4, dt);
      cam.updateProjectionMatrix();
    }
  }
}
