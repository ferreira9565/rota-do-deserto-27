import type { DriveInput } from '../vehicle/vehicleSim';
import { clamp } from './math';

export type Action = 'camera' | 'recover' | 'pause' | 'dig' | 'pressDown' | 'pressUp' | 'sync' | 'odoMinus' | 'odoPlus' | 'repair' | 'voice';

const KEYS: Record<string, Action> = {
  KeyC: 'camera', KeyR: 'recover', KeyP: 'pause', Escape: 'pause', KeyE: 'dig', KeyQ: 'pressDown', KeyT: 'pressUp',
  KeyF: 'sync', KeyZ: 'odoMinus', KeyX: 'odoPlus', KeyG: 'repair', KeyV: 'voice',
};
/** Botões do comando (mapa normalizado). */
const PAD: [number, Action][] = [[3, 'camera'], [1, 'recover'], [9, 'pause'], [2, 'dig'], [14, 'pressDown'], [15, 'pressUp'], [5, 'sync'], [13, 'odoMinus'], [12, 'odoPlus'], [4, 'repair']];

/** Junta teclado, comando e toque num único estado de condução. */
export class Input {
  readonly touch = { left: false, right: false, gas: false, brake: false };
  private down = new Set<string>();
  private pad = new Set<Action>();
  private steer = 0;
  onAction: (a: Action) => void = () => {};
  /** Navegação nos menus com o comando. */
  onMenu: (a: 'next' | 'prev' | 'ok' | 'back') => void = () => {};
  private menuHeld = '';
  constructor() {
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        // nos menus, espaço e setas continuam a servir os botões
        if ((e.target as HTMLElement).closest?.('#menu') && !document.getElementById('menu')!.hidden) return;
        e.preventDefault();
      }
      if (e.repeat || (e.target as HTMLElement).matches?.('select, input')) return;
      this.down.add(e.code);
      const a = KEYS[e.code];
      if (a) this.onAction(a);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }

  /** Lê o comando fora da condução: menus e botão de pausa. */
  pollMenu(menu: boolean) {
    const g = navigator.getGamepads?.().find((p) => p && p.connected);
    if (!menu || !g) return;
    const b = (i: number) => g.buttons[i]?.pressed ?? false, y = g.axes[1] ?? 0;
    const now = b(0) ? 'ok' : b(1) ? 'back' : b(13) || b(15) || y > 0.6 ? 'next' : b(12) || b(14) || y < -0.6 ? 'prev' : b(9) ? 'pause' : '';
    if (now === this.menuHeld) return;
    this.menuHeld = now;
    // o botão que fechou o menu não deve valer como ação ao volante
    for (const [i, a] of PAD) if (b(i)) this.pad.add(a);
    if (now === 'pause') this.onAction('pause');
    else if (now) this.onMenu(now as 'ok');
  }

  private k(...c: string[]) {
    return c.some((x) => this.down.has(x));
  }

  read(dt: number): DriveInput {
    const t = this.touch;
    const dir = (this.k('KeyD', 'ArrowRight') || t.right ? 1 : 0) - (this.k('KeyA', 'ArrowLeft') || t.left ? 1 : 0);
    // teclas: o volante enrola progressivamente e volta mais depressa
    const rate = dir === 0 ? 7 : dir * this.steer < 0 ? 9 : 4.2;
    this.steer += clamp(dir - this.steer, -rate * dt, rate * dt);
    const out: DriveInput = {
      throttle: this.k('KeyW', 'ArrowUp') || t.gas ? 1 : 0,
      brake: this.k('KeyS', 'ArrowDown') || t.brake ? 1 : 0,
      steer: this.steer,
      handbrake: this.k('Space'),
    };
    const g = navigator.getGamepads?.().find((p) => p && p.connected);
    if (g) {
      const x = g.axes[0] ?? 0, dz = 0.12;
      if (Math.abs(x) > dz) {
        const v = (Math.abs(x) - dz) / (1 - dz);
        out.steer = Math.sign(x) * v ** 1.5;
      }
      out.throttle = Math.max(out.throttle, g.buttons[7]?.value ?? 0);
      out.brake = Math.max(out.brake, g.buttons[6]?.value ?? 0);
      out.handbrake ||= g.buttons[0]?.pressed ?? false;
      for (const [b, a] of PAD) {
        const on = g.buttons[b]?.pressed ?? false;
        if (on && !this.pad.has(a)) this.onAction(a);
        on ? this.pad.add(a) : this.pad.delete(a);
      }
    }
    return out;
  }
}
