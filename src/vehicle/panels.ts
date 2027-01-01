import * as THREE from 'three';
import { clamp } from '../core/math';

/** Dobradiça de cada peça que se pode soltar: lado onde fica presa, eixo em que abre e abertura máxima (rad). */
const HINGE: Record<string, { at: (b: THREE.Box3) => [number, number, number]; axis: [number, number, number]; open: number; tough: number }> = {
  capot: { at: (b) => [0, b.min.y, b.max.z], axis: [1, 0, 0], open: 0.5, tough: 1.3 },
  porta_e: { at: (b) => [b.min.x + 0.1, 0, b.min.z], axis: [0, -1, 0], open: 0.7, tough: 1.5 },
  porta_d: { at: (b) => [b.max.x - 0.1, 0, b.min.z], axis: [0, 1, 0], open: 0.7, tough: 1.5 },
  gl_fe: { at: (b) => [b.max.x, b.max.y, (b.min.z + b.max.z) / 2], axis: [0, 0, 1], open: -0.35, tough: 0.8 },
  gl_fd: { at: (b) => [b.min.x, b.max.y, (b.min.z + b.max.z) / 2], axis: [0, 0, 1], open: 0.35, tough: 0.8 },
  gl_te: { at: (b) => [b.max.x, b.max.y, (b.min.z + b.max.z) / 2], axis: [0, 0, 1], open: -0.35, tough: 0.8 },
  gl_td: { at: (b) => [b.min.x, b.max.y, (b.min.z + b.max.z) / 2], axis: [0, 0, 1], open: 0.35, tough: 0.8 },
};
export const PANELS = Object.keys(HINGE);

export interface Hit { dv: number; x: number; z: number }
interface Panel { name: string; g: THREE.Group; mid: THREE.Vector3; hinge: THREE.Vector3; axis: THREE.Vector3; open: number; tough: number; hurt: number; angle: number; spin: number; gone: boolean }

/** Peças da carroçaria que folgam, batem ao vento e acabam por cair, conforme a força e o lado de cada pancada. */
export class Panels {
  private list: Panel[] = [];
  /** Recebe cada peça que se solta. */
  onShed: ((g: THREE.Group) => void) | null = null;
  /** Amolgadelas: centro (m) e profundidade. */
  readonly dents = [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0));
  private next = 0;

  add(name: string, g: THREE.Group) {
    const h = HINGE[name];
    if (!h || !g.children.length) return;
    const b = new THREE.Box3().setFromObject(g), mid = b.getCenter(new THREE.Vector3());
    this.list.push({ name, g, mid, hinge: new THREE.Vector3(...h.at(b)), axis: new THREE.Vector3(...h.axis), open: h.open, tough: h.tough, hurt: 0, angle: 0, spin: 0, gone: false });
  }

  /** Pancada vinda da direção (x, z) do carro: amolga a carroçaria e castiga as peças desse lado. */
  hit({ dv, x, z }: Hit, half: number, front: number, rear: number) {
    const e = Math.max(0, dv - 1.2);
    if (!e) return;
    const k = Math.min(half / Math.max(Math.abs(x), 1e-3), (z < 0 ? -front : rear) / Math.max(Math.abs(z), 1e-3));
    const d = this.dents.find((q) => q.w > 0 && Math.hypot(q.x - x * k, q.z - z * k) < 0.5) ?? this.dents[this.next++ % 4];
    d.set(x * k, 0.45, z * k, Math.min(0.32, d.w * 0.7 + e * 0.022));
    for (const p of this.list) {
      if (p.gone) continue;
      const l = Math.hypot(p.mid.x, p.mid.z) || 1, toward = (p.mid.x * x + p.mid.z * z) / l;
      p.hurt += (e * 0.085 * Math.max(0, toward - 0.25)) / p.tough;
      p.spin += e * 0.6 * Math.max(0, toward);
      if (p.hurt > 1) this.shed(p);
    }
  }

  private shed(p: Panel) {
    p.gone = true;
    if (this.onShed) this.onShed(p.g);
    else p.g.visible = false;
  }

  /** `jolt`: aceleração para cima sentida no chassis; `speed`: o vento segura as peças ou arranca-as. */
  update(dt: number, jolt: number, speed: number) {
    for (const p of this.list) {
      if (p.gone || p.hurt < 0.3) continue;
      const free = Math.min(1, (p.hurt - 0.3) / 0.5), rest = free * 0.12, sgn = Math.sign(p.open);
      // mola fraca para a posição descaída, com cada pancada a abanar a peça
      p.spin += (-(p.angle - rest) * 90 - p.spin * 5 + Math.abs(jolt) * free * 1.6 * (0.6 + Math.random())) * dt;
      p.angle += p.spin * dt;
      if (p.angle < 0 || p.angle > Math.abs(p.open) * free) {
        p.angle = clamp(p.angle, 0, Math.abs(p.open) * free);
        p.spin *= -0.35;
      }
      p.hurt += Math.max(0, Math.abs(jolt) - 25) * free * 0.00035 * dt * 60 + (speed > 25 ? free * 0.004 * dt : 0);
      p.g.quaternion.setFromAxisAngle(p.axis, p.angle * sgn);
      p.g.position.copy(p.hinge).sub(new THREE.Vector3().copy(p.hinge).applyQuaternion(p.g.quaternion));
      if (p.hurt > 1) this.shed(p);
    }
  }
}
