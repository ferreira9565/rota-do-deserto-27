import { $ } from '../ui/hud';
import type { Input } from './input';
import { clamp } from './math';

/** Folga no centro do volante e distância a que ele fica todo virado (fração da largura). */
const DEAD = 0.07, FULL = 0.36;
type Pedal = 'gas' | 'brake' | 'hand';

/**
 * Volante e pedais no ecrã. O volante é contínuo e segue o polegar mesmo fora da caixa;
 * o dedo pode escorregar de um pedal para o outro sem levantar.
 */
export function bindTouch(input: Input) {
  const all = $('toque'), wheel = $('t-volante'), feet = $('t-pedais'), pedals = [...feet.querySelectorAll<HTMLElement>('[data-t]')];
  // com `zoom`, nem todos os browsers dão os retângulos na mesma escala do dedo
  const at = (e: PointerEvent, el: HTMLElement) => {
    const k = innerWidth / (all.getBoundingClientRect().width || innerWidth), r = el.getBoundingClientRect();
    return { x: (e.clientX / k - r.left) / r.width, y: (e.clientY / k - r.top) / r.height };
  };

  let thumb = -1;
  const turn = (v: number | null) => {
    const a = Math.abs(v ?? 0);
    input.touch.steer = v === null ? null : a < DEAD ? 0 : Math.sign(v) * ((a - DEAD) / (1 - DEAD)) ** 1.2;
    wheel.style.setProperty('--v', (v ?? 0).toFixed(3));
  };
  const follow = (e: PointerEvent) => turn(clamp((at(e, wheel).x - 0.5) / FULL, -1, 1));
  wheel.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    thumb = e.pointerId;
    wheel.setPointerCapture(thumb);
    follow(e);
  });
  wheel.addEventListener('pointermove', (e) => e.pointerId === thumb && follow(e));

  const on = new Map<number, HTMLElement>();
  const press = () => {
    for (const b of pedals) {
      const down = [...on.values()].includes(b);
      input.touch[b.dataset.t as Pedal] = down;
      b.classList.toggle('on', down);
    }
  };
  const slide = (e: PointerEvent) => {
    const b = pedals.find((p) => {
      const q = at(e, p);
      return q.x > -0.06 && q.x < 1.06 && q.y > -0.05 && q.y < 1.15;
    });
    if (!b || on.get(e.pointerId) === b) return;
    on.set(e.pointerId, b);
    press();
  };
  feet.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    feet.setPointerCapture(e.pointerId);
    slide(e);
  });
  feet.addEventListener('pointermove', (e) => on.has(e.pointerId) && slide(e));

  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    wheel.addEventListener(ev, (e) => {
      if (e.pointerId !== thumb) return;
      thumb = -1;
      turn(null);
    });
    feet.addEventListener(ev, (e) => on.delete(e.pointerId) && press());
  }
  return () => {
    thumb = -1;
    turn(null);
    on.clear();
    press();
  };
}

/** Escala das indicações: cresce com o ecrã e mantém os botões ao tamanho do dedo nos telemóveis. */
export function panelScale(w: number, h: number, touch: boolean, size: number): { e: number; m: number } {
  const s = Math.min(w, h), l = Math.max(w, h);
  const e = (touch ? clamp(s / 560, Math.min(1, l / 720, s / 375), 1.5) : clamp(Math.min(h / 760, w / 1300), 0.55, 2.2)) * size;
  // em ecrãs mais largos do que 2:1, as margens trazem tudo para perto do centro
  return { e, m: touch ? 0 : Math.max(0, (w - h * 2) / 2 / e) };
}
