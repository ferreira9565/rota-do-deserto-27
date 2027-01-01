import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { clamp } from '../core/math';
import type { VehicleSpec } from '../data/vehicles';
import type { Dust } from '../fx/dust';
import { trailMaterial } from '../fx/trails';
import type { PhysicsWorld } from '../vehicle/physicsWorld';
import { makeModel } from '../vehicle/models';
import type { Livery, VehicleView } from '../vehicle/livery';
import type { Assets } from '../gfx/assets';
import type { StageTerrain } from '../world/stageTerrain';

/** Perfil de andamento ao longo da pista, em fração do tempo total. */
export class PaceProfile {
  private readonly t: Float32Array;
  private readonly step = 8;
  constructor(readonly terrain: StageTerrain) {
    const L = terrain.track.length, n = Math.ceil(L / this.step) + 1, v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * this.step, k = Math.abs(terrain.track.curvature(s));
      v[i] = Math.min(33, Math.sqrt(4.4 / Math.max(k, 0.002)), terrain.safeSpeed(s));
    }
    v[0] = 3;
    for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 3.5 * this.step));
    for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 4 * this.step));
    this.t = new Float32Array(n);
    for (let i = 1; i < n; i++) this.t[i] = this.t[i - 1] + (2 * this.step) / (v[i] + v[i - 1]);
    const T = this.t[n - 1];
    for (let i = 0; i < n; i++) this.t[i] /= T;
  }

  /** Fração do tempo gasta até à posição `s` (m). */
  frac(s: number): number {
    const i = clamp(s / this.step, 0, this.t.length - 1.001), k = Math.floor(i);
    return this.t[k] + (this.t[k + 1] - this.t[k]) * (i - k);
  }

  /** Posição (m) quando decorreu a fração `f` do tempo. */
  at(f: number): number {
    if (f <= 0) return 0;
    if (f >= 1) return this.terrain.track.length;
    let a = 0, b = this.t.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.t[m] <= f) a = m;
      else b = m;
    }
    return (a + (f - this.t[a]) / (this.t[b] - this.t[a])) * this.step;
  }
}

/** `gap` = segundos de avanço na partida; `stop` = fração do percurso onde abandona. */
export interface GhostInfo { nome: string; total: number; gap: number; livery: Livery; stop?: number }

/** Um adversário visível: segue a pista ao seu ritmo e levanta pó. */
export class Ghost {
  readonly model: VehicleView;
  s = 0;
  private side = 0;
  private spin = 0;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private yaw = 0;
  private lost = 0;
  /** O jogador vai à frente dele? null = ainda sem referência. */
  behind: boolean | null = null;

  constructor(readonly info: GhostInfo, private spec: VehicleSpec, private pace: PaceProfile, phys: PhysicsWorld, private lane: number, assets: Assets) {
    this.model = makeModel(spec, 0, info.livery, assets);
    // só aparece depois de posto no seu lugar na pista; até lá estaria no ponto zero do mapa
    this.model.root.visible = false;
    this.body = phys.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
    const b = spec.body;
    this.collider = phys.world.createCollider(RAPIER.ColliderDesc.cuboid(b.half, (b.top - b.floor) / 2, (b.rear - b.front) / 2).setFriction(0.3), this.body);
    this.side = lane;
    this.s = pace.at(info.gap / info.total);
    const p = pace.terrain.track.pointAt(this.s);
    this.yaw = Math.atan2(-p.dx, -p.dz);
  }

  /** `time` = tempo do jogador; `ps` = posição do jogador na pista (ou NaN). */
  update(time: number, dt: number, ps: number, pside: number, player: THREE.Vector3, dust: Dust, tint: THREE.Color) {
    const track = this.pace.terrain.track, L = track.length;
    // `lost` acumula o tempo perdido atrás do jogador
    const { stop } = this.info, f0 = (time + this.info.gap - this.lost) / this.info.total, halted = stop !== undefined && f0 >= stop;
    const goal = this.pace.at(halted ? stop : f0);
    const ahead = ps - this.s;
    let want = halted ? 6.5 : this.lane;
    if (!halted && ahead > 0 && ahead < 26) {
      want = this.lane > 0 ? 3.4 : -3.4; // abre para ultrapassar
      if (ahead < 9) this.lost += dt * 0.6;
    }
    // quem é apanhado encosta e deixa passar
    if (ahead < 0 && ahead > -40) want = pside > this.side ? -4.2 : 4.2;
    this.side += (want - this.side) * Math.min(1, dt * 1.6);
    const prev = this.s;
    this.s = clamp(goal, prev, prev + 48 * dt);
    const v = dt > 0 ? (this.s - prev) / dt : 0;
    const done = this.s >= L - 3 || time + this.info.gap < 0;
    const p = track.pointAt(this.s), x = p.x - p.dz * this.side, z = p.z + p.dx * this.side;
    const near = Math.hypot(x - player.x, z - player.z);
    this.model.root.visible = !done && near < 900;
    if (!this.model.root.visible) {
      this.body.setNextKinematicTranslation({ x: 0, y: -500, z: 0 });
      return;
    }
    const t = this.pace.terrain, h = (a: number, b: number) => t.height(x + p.dx * a - p.dz * b, z + p.dz * a + p.dx * b);
    const f = h(1.5, 0), b = h(-1.5, 0), l = h(0, -1), r = h(0, 1);
    const root = this.model.root, yaw = Math.atan2(-p.dx, -p.dz);
    let dy = yaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * 5);
    root.position.set(x, (f + b) / 2 + this.spec.wheelRadius, z);
    const lean = this.spec.bike ? clamp(-dy * 2, -0.6, 0.6) : Math.atan2(l - r, 2);
    root.rotation.set(Math.atan2(f - b, 3), this.yaw, -lean, 'YXZ');
    this.spin += (v / this.spec.wheelRadius) * dt;
    this.model.updateGhost(this.spin, clamp(-dy * 1.5, -0.4, 0.4), lean);
    // só tem corpo sólido quando o jogador vem de trás
    const solid = ahead < 0 && near < 60;
    this.collider.setEnabled(solid);
    this.body.setNextKinematicTranslation({ x, y: root.position.y + (this.spec.body.top + this.spec.body.floor) / 2, z });
    this.body.setNextKinematicRotation(root.quaternion);
    if (near < 260 && v > 4) {
      const n = Math.random;
      for (let k = Math.min(3, v * 2.1 * dt); n() < k; k--)
        dust.emit(x - p.dx * 1.6 + (n() - 0.5) * 2, root.position.y - 0.25, z - p.dz * 1.6 + (n() - 0.5) * 2, p.dx * v * 0.22 + (n() - 0.5) * 2, 1 + n() * 1.8, p.dz * v * 0.22 + (n() - 0.5) * 2, 3.6 + n() * 2.6, 3 + n() * 2.2, 0.5, tint);
    }
  }
}

/** Rastos de quem já passou: quem abre a pista não tem nenhum. */
export function earlierTracks(t: StageTerrain, count: number, spec: VehicleSpec): THREE.Mesh | null {
  if (count <= 0) return null;
  const pos: number[] = [], alpha: number[] = [], idx: number[] = [], tr = t.track;
  const runs = Math.min(4, count), w = spec.bike ? 0.12 : spec.wheelWidth;
  for (let r = 0; r < runs; r++)
    for (const k of spec.bike ? [0] : [-1, 1]) {
      const n = Math.floor(tr.length / 2.2);
      for (let i = 0; i <= n; i++) {
        const s = i * 2.2, p = tr.pointAt(s);
        const off = Math.sin(s / (61 + r * 17) + r * 2.1) * (1 + r * 0.45) + Math.sin(s / 23 + r) * 0.3 + k * spec.halfTrack;
        for (const e of [-0.5, 0.5]) {
          const o = off + e * w * 1.7, x = p.x - p.dz * o, z = p.z + p.dx * o;
          pos.push(x, t.height(x, z) + 0.05, z);
          alpha.push(0.2 + 0.3 * Math.min(1, count / 5), e * 2);
        }
        if (i > 0) {
          const q = pos.length / 3;
          idx.push(q - 4, q - 2, q - 3, q - 3, q - 2, q - 1);
        }
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aA', new THREE.Float32BufferAttribute(alpha, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, trailMaterial());
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}
