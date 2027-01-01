import type { CarSim } from '../physics';
import { STATIONS } from '../world/testTrack';

interface Knob { n: string; min: number; max: number; step: number; get(): number; set(v: number): void }

const WHEELS = ['Diant. esq.', 'Diant. dir.', 'Tras. esq.', 'Tras. dir.'];
const pt = (v: number, d = 0) => v.toFixed(d).replace('.', ',').replace('-', '−');

/** Painel de telemetria (F2): o que cada roda sente e afinação com o carro a andar. */
export class Telemetry {
  private readonly el = document.createElement('section');
  private readonly cv: CanvasRenderingContext2D;
  private readonly head: HTMLElement;
  private readonly knobs: Knob[];
  private wait = 0;
  private peak = [0, 0, 0, 0];

  constructor(private car: CarSim, jump: ((x: number, z: number, dx: number, dz: number) => void) | null) {
    const p = car.p, k = (n: string, o: object, key: string, min: number, max: number, step: number): Knob => ({
      n, min, max, step, get: () => (o as Record<string, number>)[key], set: (v) => ((o as Record<string, number>)[key] = v),
    });
    this.knobs = [
      k('Molas (Hz)', p.suspension, 'hz', 0.9, 3, 0.05),
      k('Amortecimento em compressão', p.suspension, 'bump', 0.05, 0.9, 0.01),
      k('Amortecimento em extensão', p.suspension, 'rebound', 0.05, 1, 0.01),
      k('Barra dianteira (N/m)', p.suspension, 'antiRollF', 0, 60000, 1000),
      k('Barra traseira (N/m)', p.suspension, 'antiRollR', 0, 60000, 1000),
      k('Aderência dos pneus', p.tyre, 'grip', 0.5, 1.5, 0.01),
      k('Travagem à frente', p.brakes, 'frontShare', 0.3, 0.8, 0.01),
      k('Binário à frente', p.diff, 'frontShare', 0, 1, 0.01),
      k('Relação final', p.gearbox, 'final', 3.5, 8, 0.05),
      { n: 'Centro de massa (m)', min: -0.1, max: 0.7, step: 0.01, get: () => p.com[0], set: (v) => (p.com[0] = v) },
    ];
    const first = this.knobs.map((q) => q.get());
    this.el.id = 'telemetria';
    this.el.setAttribute('aria-label', 'Telemetria');
    this.el.innerHTML = `<pre></pre><canvas width="640" height="300"></canvas>
      <details><summary>Afinar</summary>${this.knobs.map((q, i) => `<label>${q.n}<output id="tl-v${i}"></output><input type="range" id="tl-${i}" min="${q.min}" max="${q.max}" step="${q.step}" value="${q.get()}"></label>`).join('')}<button type="button" id="tl-rep">Repor valores</button></details>
      ${jump ? `<details open><summary>Ir para</summary><div>${Object.entries(STATIONS).map(([id, s]) => `<button type="button" data-e="${id}">${s.nome}</button>`).join('')}</div></details>` : ''}`;
    document.body.append(this.el);
    this.head = this.el.querySelector('pre')!;
    this.cv = this.el.querySelector('canvas')!.getContext('2d')!;
    const show = (i: number) => (this.el.querySelector(`#tl-v${i}`)!.textContent = pt(this.knobs[i].get(), this.knobs[i].step < 1 ? 2 : 0));
    this.knobs.forEach((q, i) => {
      show(i);
      const e = this.el.querySelector<HTMLInputElement>(`#tl-${i}`)!;
      e.addEventListener('input', () => {
        q.set(Number(e.value));
        car.retune();
        show(i);
      });
      e.addEventListener('change', () => e.blur());
    });
    this.el.querySelector('#tl-rep')!.addEventListener('click', (ev) => {
      this.knobs.forEach((q, i) => {
        q.set(first[i]);
        this.el.querySelector<HTMLInputElement>(`#tl-${i}`)!.value = String(first[i]);
        show(i);
      });
      car.retune();
      (ev.currentTarget as HTMLElement).blur();
    });
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-e]'))
      b.addEventListener('click', () => {
        const s = STATIONS[b.dataset.e as keyof typeof STATIONS];
        jump!(s.x, s.z, s.dx, s.dz);
        b.blur();
      });
  }

  update(dt: number) {
    const { car } = this, c = this.cv;
    car.wheels.forEach((w, i) => (this.peak[i] = Math.max(w.load, this.peak[i] * Math.exp(-dt * 1.5))));
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.05;
    const a = car.aid, on = [car.aids.abs && a.release.some((r) => r < 0.95) && 'ABS', car.aids.tc && a.cut < 0.95 && 'tração', a.extra.some((e) => e > 0.02) && 'estabilidade'].filter(Boolean).join(', ');
    this.head.textContent = `${pt(Math.abs(car.forwardSpeed) * 3.6)} km/h   ${pt(car.rpm)} rpm   ${car.gear < 0 ? 'R' : `${car.gear + 1}.ª`}   embraiagem ${pt(car.box.clutch)} Nm\n${pt(car.mass)} kg, ${pt(car.fuel)} kg de combustível   ajudas a atuar: ${on || 'nenhuma'}`;
    c.clearRect(0, 0, 640, 300);
    c.font = '15px ui-monospace, Consolas, monospace';
    car.wheels.forEach((w, i) => {
      const x = (i % 2) * 325, y = (i >> 1) * 152, cx = x + 68, cy = y + 82, R = 50, lim = Math.max(1, car.mass * 9.81 * 0.4);
      c.fillStyle = '#f3ead6';
      c.fillText(WHEELS[i], x + 4, y + 16);
      // elipse de atrito: o ponto é a força pedida ao pneu
      c.strokeStyle = w.sat > 1 ? '#ff7a45' : '#8fbf9f';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, Math.min(R, (R * w.patch.mu * w.load) / (lim * 0.55)), 0, 7);
      c.stroke();
      c.fillRect(cx + (w.fy / (lim * 0.55)) * R - 4, cy - (w.fx / (lim * 0.55)) * R - 4, 8, 8);
      const bar = (row: number, n: string, v: number, txt: string, col: string, mark?: number) => {
        const by = y + 34 + row * 28;
        c.fillStyle = 'rgba(243,234,214,.18)';
        c.fillRect(x + 132, by, 176, 9);
        c.fillStyle = col;
        c.fillRect(x + 132, by, 176 * Math.max(0, Math.min(1, v)), 9);
        c.fillStyle = '#f3ead6';
        if (mark !== undefined) c.fillRect(x + 132 + 176 * Math.min(1, mark), by - 2, 2, 13);
        c.fillText(`${n} ${txt}`, x + 132, by - 4);
      };
      const x0 = 1 - w.len / car.p.suspension.travel;
      bar(0, 'Carga', w.load / (lim * 2.5), `${pt(w.load)} N`, '#8fbf9f', this.peak[i] / (lim * 2.5));
      bar(1, 'Deriva', Math.abs(w.alpha) / 0.5, `${pt(w.alpha * 57.3, 1)}°`, '#e9b44c');
      bar(2, 'Patinagem', Math.abs(w.kappa) / 0.6, `${pt(w.kappa * 100)}%`, '#e9b44c');
      bar(3, 'Curso', x0, `${pt(x0 * car.p.suspension.travel * 1000)} mm`, x0 > 0.84 ? '#ff7a45' : '#8fbf9f', 1 - car.hardpointY / car.p.suspension.travel);
      if (w.sink > 0.01) c.fillText(`afunda ${pt(w.sink * 100)} cm`, x + 4, y + 148);
    });
  }

  dispose() {
    this.el.remove();
  }
}
