import { PRESSURES, S, SURFACES } from '../data/surfaces';
import { drawCompass, drawTacho } from './compass';
import type { Damage } from '../vehicle/damage';
import { gearLabel, type Sim } from '../physics/sim';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function formatTime(s: number): string {
  const t = Math.floor(s * 10 + 1e-6);
  return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, '0')},${t % 10}`;
}

export class Hud {
  private cache = new Map<string, string>();
  private until = 0;
  private bars = [...document.querySelectorAll('.niveis s')];
  private slow = 1;
  private captionUntil = 0;
  private bigUntil = 0;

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

  /** Legenda do copiloto. */
  caption(text: string) {
    $('legenda').textContent = text;
    $('legenda').classList.add('on');
    this.captionUntil = performance.now() + 2600 + text.length * 45;
  }

  big(text: string, seconds = 0.9) {
    const b = $('grande');
    b.textContent = text;
    b.classList.add('on');
    this.bigUntil = performance.now() + seconds * 1000;
  }

  limit(kmh: number | null, speed: number) {
    const z = $('zona');
    z.hidden = kmh === null;
    if (kmh === null) return;
    this.set('zona', String(kmh));
    z.classList.toggle('mau', speed > kmh + 3);
  }

  /** Seta relativa ao nariz do carro (graus) ou null para esconder. */
  arrow(rel: number | null, dist: number, n: number) {
    const a = $('seta');
    a.hidden = rel === null;
    if (rel === null) return;
    $('seta-ico').style.transform = `rotate(${rel.toFixed(0)}deg)`;
    this.set('seta-txt', `W${n}  ${dist < 1000 ? Math.round(dist / 10) * 10 + ' m' : (dist / 1000).toFixed(1).replace('.', ',') + ' km'}`);
  }

  damage(d: Damage) {
    const lvl = (v: number) => (v > 0.75 ? 'mau' : v > 0.4 ? 'meio' : '');
    const bar = (id: string, v: number) => {
      const e = $(id), w = `${Math.round((1 - v) * 100)}%`;
      if (this.cache.get(id) === w) return;
      this.cache.set(id, w);
      (e.firstElementChild as HTMLElement).style.width = w;
      e.className = `est ${lvl(v)}`;
    };
    // só ocupa o ecrã o que já tem mazelas
    const show = (id: string, on: boolean) => ((($(id).parentElement as HTMLElement).hidden = !on));
    for (const [id, v] of [['d-susp', d.parts.suspensao], ['d-motor', d.parts.motor], ['d-dir', d.parts.direcao], ['d-p0', 1 - Math.min(...d.tyres)]] as const) show(id, v > 0.12);
    bar('d-susp', d.parts.suspensao);
    bar('d-motor', d.parts.motor);
    bar('d-dir', d.parts.direcao);
    d.tyres.forEach((t, i) => {
      bar(`d-p${i}`, 1 - t);
      $(`d-p${i}`).hidden = d.bike && i % 2 > 0;
    });
    this.set('d-sup', `${d.spares} ${d.spares === 1 ? 'suplente' : 'suplentes'}`);
    $('d-temp').hidden = d.temp < 106;
  }

  /** Botões do ecrã tátil que só servem em certos momentos. */
  offer(o: { pneus: boolean; reparar: boolean; recuperar: boolean }) {
    $('t-pneus').hidden = !o.pneus;
    $('t-reparar').hidden = !o.reparar;
    $('t-recuperar').hidden = !o.recuperar;
  }

  reset() {
    this.cache.clear();
    for (const id of ['aviso', 'legenda', 'grande']) $(id).classList.remove('on');
    for (const id of ['zona', 'seta', 'd-temp']) $(id).hidden = true;
  }

  update(sim: Sim, time: number, info: string, dt: number) {
    const now = performance.now();
    if (now > this.captionUntil) $('legenda').classList.remove('on');
    if (now > this.bigUntil) $('grande').classList.remove('on');
    if (this.until && performance.now() > this.until) {
      $('aviso').classList.remove('on');
      this.until = 0;
    }
    this.set('p-vel', String(Math.round(Math.abs(sim.forwardSpeed) * 3.6)));
    this.set('p-mud', gearLabel(sim));
    this.set('p-cap', String(Math.round(sim.heading) % 360).padStart(3, '0') + '°');
    drawCompass(sim.heading);
    drawTacho(sim.rpm, sim.spec.phys.engine.redline);
    this.set('v-tempo', formatTime(time));
    this.set('v-info', info);
    this.set('p-pres', PRESSURES[sim.pressure].nome);
    this.bars.forEach((b, i) => b.classList.toggle('on', i <= sim.pressure));
    if ((this.slow += dt) > 0.25 && sim.airTime === 0) {
      this.slow = 0;
      const s = sim.mainSurface;
      this.set('p-piso', SURFACES[s].nome);
      $('chao').classList.toggle('mole', s === S.areiaMole || s === S.duna);
    }
  }
}
