import { PRESSURES, S, SURFACES } from '../data/surfaces';
import type { VehicleSim } from '../vehicle/vehicleSim';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function formatTime(s: number): string {
  const t = Math.floor(s * 10 + 1e-6);
  return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, '0')},${t % 10}`;
}

export class Hud {
  private cache = new Map<string, string>();
  private until = 0;
  private bars = [...document.querySelectorAll('.niveis s')];
  private slow = 0;

  private set(id: string, v: string) {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    $(id).textContent = v;
  }

  say(text: string, seconds = 2.6, bad = false) {
    const a = $('aviso');
    a.textContent = text;
    a.classList.add('on');
    a.classList.toggle('mau', bad);
    this.until = performance.now() + seconds * 1000;
  }

  update(sim: VehicleSim, time: number, info: string, dt: number) {
    if (this.until && performance.now() > this.until) {
      $('aviso').classList.remove('on');
      this.until = 0;
    }
    this.set('p-vel', String(Math.round(Math.abs(sim.forwardSpeed) * 3.6)));
    this.set('p-mud', sim.gear < 0 ? 'R' : String(sim.gear + 1));
    this.set('p-cap', String(Math.round(sim.heading) % 360).padStart(3, '0') + '°');
    this.set('v-tempo', formatTime(time));
    this.set('v-info', info);
    this.set('p-pres', PRESSURES[sim.pressure].nome);
    this.bars.forEach((b, i) => b.classList.toggle('on', i <= sim.pressure));
    if ((this.slow += dt) > 0.25 && sim.airTime === 0) {
      this.slow = 0;
      const s = sim.mainSurface;
      this.set('p-piso', SURFACES[s].nome);
      document.querySelector('.piso')!.classList.toggle('mole', s === S.areiaMole || s === S.duna);
    }
  }
}
