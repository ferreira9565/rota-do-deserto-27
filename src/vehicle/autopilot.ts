import { clamp } from '../core/math';
import type { Track } from '../world/track';
import type { Sim } from '../physics/sim';
import type { DriveInput } from './vehicleSim';

/** Piloto automático de teste: segue a linha central e abranda para curvas. */
export class Autopilot {
  private near = { dist: 0, s: 0, side: 0 };
  s = 0;
  constructor(private track: Track, private car: Sim, private pace = 1, private limit?: (s: number) => number) {}

  drive(): DriveInput {
    const { car, track } = this, p = car.curr;
    track.nearest(p.x, p.z, this.near);
    if (this.near.dist < Infinity) this.s = this.near.s;
    const v = Math.max(0, car.forwardSpeed);
    const aim = track.pointAt(this.s + 7 + v * 0.62);
    const want = Math.atan2(aim.x - p.x, -(aim.z - p.z));
    let err = want - (car.heading * Math.PI) / 180;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    let vMax = 34 * this.pace;
    for (let d = 0; d < 90; d += 8) {
      const k = Math.abs(track.curvature(this.s + d));
      const corner = Math.sqrt((4.6 * this.pace) / Math.max(k, 0.002));
      const top = Math.min(corner, this.limit?.(this.s + d) ?? Infinity);
      vMax = Math.min(vMax, Math.sqrt(top * top + 2 * 3.6 * d));
    }
    const dv = vMax - v;
    return { throttle: clamp(dv * 0.35 + 0.25, 0, 1), brake: clamp(-dv * 0.25, 0, 1), steer: clamp(err * 2.6, -1, 1), handbrake: false };
  }
}
