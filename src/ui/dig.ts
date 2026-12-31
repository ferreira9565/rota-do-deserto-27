import { $ } from './hud';

const TOTAL = 8;

/** Minijogo de desatascar: carregar quando a agulha passa na zona marcada (5 a 10 s). */
export class DigGame {
  active = false;
  private t = 0;
  private done = 0;
  private lock = 0;
  constructor(private onFinish: () => void) {
    $('pas').innerHTML = '<s></s>'.repeat(TOTAL);
    $('cavar-bt').onpointerdown = (e) => {
      e.preventDefault();
      this.hit();
    };
  }

  open() {
    if (this.active) return;
    this.active = true;
    this.t = this.done = this.lock = 0;
    this.text('Carrega em E quando a agulha estiver no amarelo.');
    this.draw();
    $('cavar').hidden = false;
  }

  dispose() {
    this.close();
    $('cavar-bt').onpointerdown = null;
  }

  close() {
    this.active = false;
    $('cavar').hidden = true;
  }

  /** Posição da agulha, 0 a 1. */
  private get needle() {
    return 0.5 - 0.5 * Math.cos(this.t * 3.5);
  }

  hit() {
    if (!this.active || this.lock > 0) return;
    const good = Math.abs(this.needle - 0.5) < 0.14 + 0.02;
    this.done = Math.min(TOTAL, this.done + (good ? 2 : 1));
    this.lock = good ? 0.35 : 0.9;
    this.text(good ? (this.done >= TOTAL / 2 ? 'Boa. Agora as placas debaixo das rodas.' : 'Boa pazada.') : 'Fora de tempo: a areia volta a cair.');
    this.draw();
    if (this.done >= TOTAL) {
      this.close();
      this.onFinish();
    }
  }

  update(dt: number) {
    if (!this.active) return;
    this.t += dt;
    this.lock = Math.max(0, this.lock - dt);
    $('agulha').style.left = `${this.needle * 100}%`;
  }

  private text(s: string) {
    $('cavar-txt').textContent = s;
  }

  private draw() {
    [...$('pas').children].forEach((c, i) => c.classList.toggle('on', i < this.done));
  }
}
