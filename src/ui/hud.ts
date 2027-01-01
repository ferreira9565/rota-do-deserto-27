import { PRESSURES, S, SURFACES } from '../data/surfaces';
import { gearLabel, type Sim } from '../physics/sim';
import type { Damage } from '../vehicle/damage';
import { Dash, type DashData } from './dash';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function formatTime(s: number): string {
  const t = Math.floor(s * 10 + 1e-6);
  return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, '0')},${t % 10}`;
}
/** Tempo de prova: horas, minutos e segundos. */
export function raceTime(s: number): string {
  const t = Math.floor(s + 1e-6), p = (v: number) => String(v).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}H ${p(Math.floor((t % 3600) / 60))}' ${p(t % 60)}"`;
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const metres = (d: number) => (d < 1000 ? `${Math.max(0, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(2).replace('.', ',')} km`);

/** Pé da baliza no ecrã, comprimento da haste e escala das indicações. */
interface Beacon { x: number; y: number; stem: number; side: boolean; scale: number }
export interface StageInfo { titulo: string; etapa: string; length: number; waypoints: number[] }
export interface RankRow { pos: number; nome: string; num: number; me: boolean }
/** O que a navegação mostra em cada fotograma. */
export interface NavInfo { toNext: number; odo: number; part: number; s: number; next: number; total: number; penalty: number; state: string[] }

export class Hud {
  private cache = new Map<string, string>();
  private until = 0;
  private slow = 1;
  private captionUntil = 0;
  private bigUntil = 0;
  private dash = new Dash($<HTMLCanvasElement>('painel'));
  private d: DashData = { kmh: 0, gear: 'N', rpm: 0, redline: 7000, throttle: 0, brake: 0, odo: null, part: 0, wp: '', penalty: 0, temp: 80, pressure: 1, ground: '', soft: false };
  private dmg: Damage | null = null;
  private info: StageInfo | null = null;

  /** Ecrãs estreitos: painel sem os avisos laterais. */
  set compact(v: boolean) {
    this.dash.compact = v;
  }

  private set(id: string, v: string) {
    if (this.cache.get(id) === v) return;
    this.cache.set(id, v);
    $(id).textContent = v;
  }

  private style(id: string, prop: string, v: string) {
    if (this.cache.get(id + prop) === v) return;
    this.cache.set(id + prop, v);
    $(id).style.setProperty(prop, v);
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

  /** Prepara o ecrã para uma etapa: títulos e barra de progresso com os waypoints. */
  stage(i: StageInfo | null) {
    this.info = i;
    this.set('h-titulo', i?.titulo ?? 'Circuito de treino');
    this.set('h-etapa', i?.etapa ?? '');
    $('h-etapa').hidden = !i;
    // números que ficariam colados ao anterior passam a um traço
    let last = -1;
    $('marcas').innerHTML = i ? i.waypoints.map((s, k) => {
      const at = (s / i.length) * 100, tight = at - last < 4.2;
      if (!tight) last = at;
      return `<s style="bottom:${at.toFixed(2)}%"${tight ? ' data-t' : ''}>${String(k + 1).padStart(3, '0')}</s>`;
    }).join('') : '';
  }

  /** Distâncias, rumo pedido e lugar na etapa. */
  nav(n: NavInfo) {
    const d = this.d;
    d.odo = n.odo;
    d.part = n.part;
    d.wp = `${Math.min(n.next, n.total)}/${n.total}`;
    d.penalty = n.penalty;
    this.set('p-dist', metres(n.toNext));
    $('p-dist').classList.toggle('ja', n.toNext < 60);
    if (!this.info) return;
    this.style('eu', 'bottom', `${Math.min(100, (Math.max(0, n.s) / this.info.length) * 100).toFixed(1)}%`);
    this.set('marcas-n', `${Math.min(n.next, n.total)}/${n.total}`);
    const key = n.state.join('');
    if (this.cache.get('marcas') === key) return;
    this.cache.set('marcas', key);
    [...$('marcas').children].forEach((e, i) => (e.className = n.state[i] === 'validado' ? 'sim' : n.state[i] === 'falhado' ? 'nao' : ''));
  }

  /** Lugar virtual ao ritmo atual, com quem está logo à frente e logo atrás. */
  rank(rows: RankRow[]) {
    const key = rows.map((r) => r.pos + r.nome).join();
    if (this.cache.get('classif') === key) return;
    this.cache.set('classif', key);
    $('classif').innerHTML = rows.map((r) => `<li${r.me ? ' class="eu"' : ''}><b>${r.pos}</b><span>${r.nome}</span><i>${r.num}</i></li>`).join('');
  }

  /** Direção do waypoint relativa ao nariz do carro (graus) na bússola; null esconde-a. */
  arrow(rel: number | null) {
    $('agulha-wp').style.display = rel === null ? 'none' : '';
    if (rel !== null) $('agulha-wp').setAttribute('transform', `rotate(${rel.toFixed(0)} 50 50)`);
  }

  /** Desce a baliza o que for preciso para a etiqueta não se meter por trás das indicações de cima. */
  clear(x: number, y: number): Beacon {
    const now = performance.now();
    if (now > this.boxesAt) {
      this.boxesAt = now + 1000;
      this.boxes = ['tempo', 'notas', 'prova'].map((id) => $(id).getBoundingClientRect());
      this.scale = parseFloat(getComputedStyle($('hud')).getPropertyValue('--e')) || 1;
    }
    // o pé fica sempre no sítio do waypoint; sem espaço por cima, encurta-se a haste, e em último caso a etiqueta passa para o lado
    let free = Infinity;
    for (const r of this.boxes) if (r.width && x > r.left - 60 && x < r.right + 60) free = Math.min(free, y - r.bottom - 6);
    return { x, y, stem: clamp(free / this.scale - 58, 8, 66), side: free / this.scale < 66, scale: this.scale };
  }
  private boxes: DOMRect[] = [];
  private boxesAt = 0;
  private scale = 1;

  /** Baliza do próximo waypoint, no sítio onde ele está na paisagem (píxeis do ecrã). */
  beacon(at: Beacon | null, dist = 0, n = 0) {
    const b = $('baliza');
    b.hidden = !at;
    if (!at) return;
    b.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${at.scale})`;
    b.style.setProperty('--haste', `${at.stem.toFixed(0)}px`);
    b.classList.toggle('ao-lado', at.side);
    this.set('bal-d', metres(dist));
    this.set('bal-n', String(n));
  }

  damage(d: Damage) {
    this.dmg = d.off ? null : d;
    this.d.temp = d.temp;
  }

  /** Botões do ecrã tátil que só servem em certos momentos. */
  offer(o: { pneus: boolean; reparar: boolean; recuperar: boolean }) {
    $('t-pneus').hidden = !o.pneus;
    $('t-reparar').hidden = !o.reparar;
    $('t-recuperar').hidden = !o.recuperar;
  }

  reset() {
    this.cache.clear();
    this.dmg = null;
    this.d.odo = null;
    this.slow = 1;
    for (const id of ['aviso', 'legenda', 'grande']) $(id).classList.remove('on');
    for (const id of ['zona', 'baliza']) $(id).hidden = true;
    $('classif').innerHTML = '';
  }

  update(sim: Sim, time: number, info: string, dt: number) {
    const now = performance.now(), d = this.d;
    if (now > this.captionUntil) $('legenda').classList.remove('on');
    if (now > this.bigUntil) $('grande').classList.remove('on');
    if (this.until && now > this.until) {
      $('aviso').classList.remove('on');
      this.until = 0;
    }
    this.set('p-cap', `C. ${String(Math.round(sim.heading) % 360).padStart(3, '0')}°`);
    const h = (Math.round(sim.heading * 2) / 2).toString();
    if (this.cache.get('rosa') !== h) {
      this.cache.set('rosa', h);
      $('rosa').setAttribute('transform', `rotate(${-h} 50 50)`);
    }
    this.set('v-tempo', this.info ? raceTime(time) : formatTime(time));
    this.set('v-info', info);
    Object.assign(d, { kmh: Math.round(Math.abs(sim.forwardSpeed) * 3.6), gear: gearLabel(sim), rpm: sim.rpm, redline: sim.spec.phys.engine.redline, throttle: sim.throttle, brake: sim.pedal, pressure: sim.pressure });
    if ((this.slow += dt) > 0.25 && sim.airTime === 0) {
      this.slow = 0;
      const s = sim.mainSurface;
      d.ground = `${SURFACES[s].nome} · pneus ${PRESSURES[sim.pressure].nome.toLowerCase()}`;
      d.soft = s === S.areiaMole || s === S.duna;
    }
    this.dash.draw(d, this.dmg);
  }
}
