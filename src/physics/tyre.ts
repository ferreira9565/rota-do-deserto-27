import { clamp } from '../core/math';
import type { Patch } from './ground';
import type { CarPhys } from './spec';

/**
 * Curva de aderência: sobe até ao pico em s = 1 e cai para `slide` a deslizar (Pacejka simplificada).
 * Devolve a fração da aderência máxima.
 */
export function gripCurve(s: number, slide: number): number {
  const C = 2 - (2 / Math.PI) * Math.asin(slide), B = Math.tan(Math.PI / (2 * C));
  return Math.sin(C * Math.atan(B * s));
}

export interface TyreState {
  /** Deformação da carcaça (m): é ela que segura o carro parado, sem tremores. */
  zx: number;
  zy: number;
  /** Slip ratio e deriva que o pneu sente, já com a demora da carcaça. */
  kappa: number;
  alpha: number;
  /** Deslizamento combinado: 1 = no limite. */
  sat: number;
  fx: number;
  fy: number;
}

/**
 * Forças no plano do chão. `vx` velocidade do cubo para a frente, `vsx` da superfície do pneu face ao chão (>0 patina), `vy` lateral.
 * Longitudinal e lateral partilham a mesma aderência (elipse de atrito).
 */
export function tyreStep(t: TyreState, c: CarPhys['tyre'], p: Patch, load: number, nominal: number, vx: number, vsx: number, vy: number, grip: number, dt: number) {
  if (load <= 0) {
    t.zx = t.zy = t.kappa = t.alpha = t.sat = t.fx = t.fy = 0;
    return;
  }
  const mu = p.mu * grip * c.grip * clamp((load / nominal) ** -c.loadSens, 0.8, 1.15);
  const av = Math.abs(vx), kp = p.kp, ap = Math.tan(p.ap);
  // ż = v − |V|·z/σ: a andar dá o slip em regime; parado integra como uma mola. Passo implícito.
  const dzx = (vsx - (av * t.zx) / c.relaxX) / (1 + (av * dt) / c.relaxX), dzy = (vy - (av * t.zy) / c.relaxY) / (1 + (av * dt) / c.relaxY);
  t.zx += dzx * dt;
  t.zy += dzy * dt;
  let sx = t.zx / c.relaxX / kp, sy = t.zy / c.relaxY / ap, s = Math.hypot(sx, sy);
  // parado, a carcaça não guarda mais do que o pico
  const most = Math.max(1, Math.hypot(vsx, vy) / 0.3);
  if (s > most) {
    const k = most / s;
    t.zx *= k;
    t.zy *= k;
    sx *= k;
    sy *= k;
    s = most;
  }
  const f = s > 1e-6 ? (mu * load * gripCurve(s, p.slide)) / s : 0;
  // amortecimento da carcaça a baixa velocidade
  const slow = Math.max(0, 1 - Math.hypot(vx, vy) / 3) * Math.max(0, 1 - s * 0.5) * load * 0.9;
  t.fx = f * sx + slow * vsx;
  t.fy = -f * sy - slow * vy;
  const cap = mu * load, tot = Math.hypot(t.fx, t.fy);
  if (tot > cap) {
    t.fx *= cap / tot;
    t.fy *= cap / tot;
  }
  t.kappa = t.zx / c.relaxX;
  t.alpha = Math.atan(t.zy / c.relaxY);
  t.sat = s;
}
