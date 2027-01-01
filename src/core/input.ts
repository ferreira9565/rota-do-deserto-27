import type { DriveInput } from '../physics/types';
import { clamp } from './math';

export type Action = 'camera' | 'recover' | 'pause' | 'dig' | 'pressDown' | 'pressUp' | 'sync' | 'odoMinus' | 'odoPlus' | 'repair' | 'voice' | 'telemetry' | 'gearUp' | 'gearDown' | 'paper';

const KEYS: Record<string, Action> = {
  KeyC: 'camera', KeyR: 'recover', KeyP: 'pause', Escape: 'pause', KeyE: 'dig', KeyQ: 'pressDown', KeyT: 'pressUp',
  KeyF: 'sync', KeyZ: 'odoMinus', KeyX: 'odoPlus', KeyG: 'repair', KeyV: 'voice', KeyB: 'paper', F2: 'telemetry', KeyK: 'gearUp', KeyJ: 'gearDown',
};
/** Botões do comando (mapa normalizado). */
const PAD: [number, Action][] = [[3, 'camera'], [1, 'recover'], [9, 'pause'], [2, 'dig'], [14, 'pressDown'], [15, 'pressUp'], [5, 'sync'], [13, 'odoMinus'], [12, 'odoPlus'], [4, 'repair']];

/** Com caixa manual, os botões de cima mudam de velocidade e estes dois passam para os manípulos. */
const PAD_MANUAL: [number, Action][] = [...PAD.filter(([, a]) => a !== 'sync' && a !== 'repair'), [5, 'gearUp'], [4, 'gearDown'], [11, 'sync'], [10, 'repair']];

/** Junta teclado, comando e toque num único estado de condução. */
export class Input {
  /** Comandos no ecrã: `steer` é contínuo, de −1 a 1, ou null sem polegar no volante. */
  readonly touch = { steer: null as number | null, gas: false, brake: false, hand: false };
  private down = new Set<string>();
  private pad = new Set<Action>();
  private steer = 0;
  private shift: -1 | 0 | 1 = 0;
  private rumbleAt = 0;
  manual = false;
  vibrate = true;
  onAction: (a: Action) => void = () => {};
  /** Navegação nos menus com o comando. */
  onMenu: (a: 'up' | 'down' | 'left' | 'right' | 'ok' | 'back') => void = () => {};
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
      if (e.code === 'F2') e.preventDefault();
      if (a) this.fire(a);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }

  /** Lê o comando fora da condução: menus e botão de pausa. */
  pollMenu(menu: boolean) {
    const g = navigator.getGamepads?.().find((p) => p && p.connected);
    if (!menu || !g) return;
    const b = (i: number) => g.buttons[i]?.pressed ?? false, x = g.axes[0] ?? 0, y = g.axes[1] ?? 0;
    const now = b(0) ? 'ok' : b(1) ? 'back' : b(13) || y > 0.6 ? 'down' : b(12) || y < -0.6 ? 'up' : b(15) || x > 0.6 ? 'right' : b(14) || x < -0.6 ? 'left' : b(9) ? 'pause' : '';
    if (now === this.menuHeld) return;
    this.menuHeld = now;
    // o botão que fechou o menu não deve valer como ação ao volante
    for (const [i, a] of PAD) if (b(i)) this.pad.add(a);
    if (now === 'pause') this.onAction('pause');
    else if (now) this.onMenu(now as 'ok');
  }

  private fire(a: Action) {
    if (a === 'gearUp' || a === 'gearDown') this.shift = this.manual ? (a === 'gearUp' ? 1 : -1) : 0;
    else this.onAction(a);
  }

  /** Vibração do comando: `strong` motor grave, `weak` motor fino, 0 a 1. */
  rumble(strong: number, weak: number) {
    const now = performance.now();
    if (!this.vibrate || now < this.rumbleAt || strong + weak < 0.02) return;
    this.rumbleAt = now + 70;
    const g = navigator.getGamepads?.().find((p) => p && p.connected);
    void g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch(() => {});
  }

  private k(...c: string[]) {
    return c.some((x) => this.down.has(x));
  }

  read(dt: number): DriveInput {
    const t = this.touch;
    const dir = t.steer ?? (this.k('KeyD', 'ArrowRight') ? 1 : 0) - (this.k('KeyA', 'ArrowLeft') ? 1 : 0);
    // teclas: o volante enrola progressivamente e volta mais depressa; o polegar já dosa, por isso segue-se de perto
    const rate = dir === 0 || t.steer !== null ? 7 : dir * this.steer < 0 ? 9 : 4.2;
    this.steer += clamp(dir - this.steer, -rate * dt, rate * dt);
    const out: DriveInput = {
      throttle: this.k('KeyW', 'ArrowUp') || t.gas ? 1 : 0,
      brake: this.k('KeyS', 'ArrowDown') || t.brake ? 1 : 0,
      steer: this.steer,
      handbrake: this.k('Space') || t.hand,
      shift: this.shift,
    };
    this.shift = 0;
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
      for (const [b, a] of this.manual ? PAD_MANUAL : PAD) {
        const on = g.buttons[b]?.pressed ?? false;
        if (on && !this.pad.has(a)) this.fire(a);
        on ? this.pad.add(a) : this.pad.delete(a);
      }
    }
    return out;
  }
}
