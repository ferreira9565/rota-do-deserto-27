import RAPIER from '@dimforge/rapier3d-compat';
import type { Noise2 } from '../core/noise';
import type { Ruts } from './ruts';
import { cross, dot, mad, rotate, unit, v3, type Q4, type V3 } from './vec';

/** Ângulos das amostras ao longo do pneu e filas à largura: 10 raios por roda. */
const ANG = [-0.9, -0.42, 0, 0.42, 0.9], ROWS = [-0.36, 0.36], LIFT = 0.55;
export const SAMPLES = ANG.length * ROWS.length;

/** O que a roda encontra: distâncias ao chão em várias amostras, para sentir pedras e bordos. */
export class Contact {
  hit = false;
  /** Por fila: distância do topo do curso ao chão, já descontada a curvatura do pneu. */
  readonly d = new Float64Array(ROWS.length);
  readonly point = v3();
  readonly normal = v3(0, 1, 0);
  private ray = new RAPIER.Ray(v3(), v3());

  probe(world: RAPIER.World, body: RAPIER.RigidBody, pos: V3, q: Q4, up: V3, x: number, top: number, z: number, steer: number, radius: number, width: number, rough: number, bumps: Noise2, ruts: Ruts, soft: number, heading?: V3) {
    const reach = LIFT + radius + 1.2, ray = this.ray;
    const cs = Math.cos(steer), sn = Math.sin(steer);
    ray.dir = v3(-up.x, -up.y, -up.z);
    this.hit = false;
    let best = Infinity, bx = 0, by = 0, bz = 0, nx = 0, ny = 0, nz = 0, sum = 0;
    for (let r = 0; r < ROWS.length; r++) {
      this.d[r] = Infinity;
      const side = ROWS[r] * width;
      for (let a = 0; a < ANG.length; a++) {
        const along = Math.sin(ANG[a]) * radius, curve = (1 - Math.cos(ANG[a])) * radius;
        // frente da roda = -z, virada pela direção
        const o = rotate(q, x + side * cs + along * sn, top + LIFT, z + side * sn - along * cs);
        ray.origin = v3(pos.x + o.x, pos.y + o.y, pos.z + o.z);
        const h = world.castRayAndGetNormal(ray, reach, true, undefined, undefined, undefined, body);
        if (!h) continue;
        const t = h.timeOfImpact, px = ray.origin.x - up.x * t, pz = ray.origin.z - up.z * t;
        let dist = t - LIFT + curve;
        if (rough > 0) dist -= rough * (bumps.get(px / 1.7, pz / 1.7) + 0.6 * bumps.get(px / 0.75, pz / 0.75));
        if (soft > 0) dist += ruts.depth(px, pz);
        if (dist < this.d[r]) this.d[r] = dist;
        // a normal pesa mais nas amostras que tocam primeiro e inclina-se para o cubo nos bordos
        const k = Math.exp(-Math.max(0, dist - Math.min(best, dist)) / 0.02) * (a === 2 ? 1.2 : 1);
        if (dist < best) {
          const fade = best < Infinity ? Math.exp(-(best - dist) / 0.02) : 0;
          nx *= fade; ny *= fade; nz *= fade; sum *= fade; bx *= fade; by *= fade; bz *= fade;
          best = dist;
        }
        nx += h.normal.x * k; ny += h.normal.y * k; nz += h.normal.z * k;
        bx += px * k; by += (ray.origin.y - up.y * t) * k; bz += pz * k;
        sum += k;
      }
    }
    if (!sum) return;
    this.hit = true;
    this.point.x = bx / sum; this.point.y = by / sum; this.point.z = bz / sum;
    const hub = mad(mad(pos, rotate(q, x, top, z), 1), up, -(best - radius));
    const n = unit(v3(nx, ny, nz));
    let toHub = unit(v3(hub.x - this.point.x, hub.y - this.point.y, hub.z - this.point.z));
    if (heading) {
      // roda inclinada: só conta a inclinação para a frente e para trás, a lateral é da mota e não do chão
      const s = unit(cross(heading, n));
      toHub = unit(mad(toHub, s, -dot(toHub, s)));
    }
    const u = unit(mad(n, toHub, 0.6));
    const g = dot(u, up) > 0.25 ? u : up;
    this.normal.x = g.x; this.normal.y = g.y; this.normal.z = g.z;
  }
}
