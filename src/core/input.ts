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
  constructor() {
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      const a = KEYS[e.code];
      if (a) this.onAction(a);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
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
