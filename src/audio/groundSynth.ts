/** Pisos, pancadas, vento e espaços, feitos com grãos e ressoadores. Só contas, sem Web Audio. */
import { Mode, dice } from './engineSynth';

const TAU = Math.PI * 2;

/** Leva o som à sonoridade pedida, com o pico sempre abaixo de 1. */
function level(x: Float32Array, rms: number) {
  let e = 0;
  for (const s of x) e += s * s;
  const g = rms / Math.sqrt(e / x.length + 1e-12);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g);
  return x;
}
/** Ruído com um só polo: `hz` de corte. Anda em círculo, para o anel fechar. */
function soft(n: number, hz: number, rate: number, rnd: () => number, poles = 1) {
  const x = Float32Array.from({ length: n }, () => rnd() * 2 - 1), k = 1 - Math.exp((-TAU * hz) / rate);
  for (let p = 0; p < poles; p++) {
    let y = 0;
    for (let i = 0; i < n * 2; i++) {
      y += (x[i % n] - y) * k;
      if (i >= n) x[i - n] = y;
    }
  }
  return x;
}
/** Ondulação lenta entre 0 e 1 que fecha no fim do anel. */
function swell(i: number, n: number, turns: number, phase: number) {
  return 0.5 + 0.5 * Math.sin((TAU * turns * i) / n + phase);
}
/** Semeia grãos em círculo: cada um é uma pedra que bate, com a sua nota e o seu amortecimento. */
function grains(out: Float32Array, rate: number, perSecond: number, lo: number, hi: number, ms: [number, number], gain: number, rnd: () => number) {
  const n = out.length, many = Math.round((perSecond * n) / rate);
  for (let g = 0; g < many; g++) {
    const f = lo * (hi / lo) ** rnd(), tau = ((ms[0] + (ms[1] - ms[0]) * rnd() ** 2) / 1000) * (lo / f) ** 0.3, at = Math.floor(rnd() * n), a = gain * rnd() ** 2.5 * (rnd() < 0.5 ? -1 : 1), len = Math.ceil(tau * 6 * rate), w = (TAU * f) / rate, w2 = w * (1.5 + rnd() * 0.9);
    for (let i = 0; i < len; i++) {
      const e = Math.exp(-i / (tau * rate));
      out[(at + i) % n] += a * e * (Math.sin(w * i) + 0.6 * Math.sin(w2 * i) * e + (i < rate * 0.0006 ? rnd() - 0.5 : 0));
    }
  }
}
function add(out: Float32Array, x: Float32Array, k: number) {
  for (let i = 0; i < out.length; i++) out[i] += x[i] * k;
}

export type GroundId = 'gravilha' | 'pedra' | 'areia' | 'agua' | 'ronco' | 'raspar' | 'vento';

/** Anel de piso, à velocidade de referência. Duas sementes dão o lado esquerdo e o direito. */
export function renderGround(id: GroundId, rate: number, seconds: number, seed: number): Float32Array {
  const n = Math.round(rate * seconds), rnd = dice(seed * 977 + id.length * 131 + id.charCodeAt(0)), o = new Float32Array(n);
  if (id === 'gravilha') {
    // brita miúda no cimo, seixos no meio e o pneu a esmagar tudo por baixo
    grains(o, rate, 1500, 1400, 6500, [0.5, 3], 0.55, rnd);
    grains(o, rate, 260, 420, 1500, [2, 9], 1, rnd);
    grains(o, rate, 34, 150, 420, [8, 26], 1.5, rnd);
    const b = soft(n, 420, rate, rnd, 2), h = soft(n, 2600, rate, rnd);
    for (let i = 0; i < n; i++) o[i] += b[i] * 4.2 * (0.7 + 0.6 * swell(i, n, 7, seed)) + h[i] * 0.22;
    return level(o, 0.16);
  }
  if (id === 'pedra') {
    grains(o, rate, 75, 120, 480, [9, 32], 1.7, rnd);
    grains(o, rate, 190, 500, 2100, [2, 8], 0.8, rnd);
    grains(o, rate, 300, 2200, 5200, [0.5, 2], 0.3, rnd);
    add(o, soft(n, 240, rate, rnd, 2), 4);
    return level(o, 0.17);
  }
  if (id === 'areia') {
    // um sopro grave e abafado, com a areia a correr por cima
    const lo = soft(n, 190, rate, rnd, 2), mid = soft(n, 900, rate, rnd, 2), hi = soft(n, 5200, rate, rnd);
    for (let i = 0; i < n; i++) o[i] = lo[i] * 7 + mid[i] * 2.2 * (0.55 + 0.9 * swell(i, n, 5, seed * 2)) + (hi[i] - mid[i]) * 0.2 * swell(i, n, 3, seed);
    return level(o, 0.15);
  }
  if (id === 'agua') {
    grains(o, rate, 420, 350, 2400, [3, 16], 0.6, rnd);
    const b = soft(n, 700, rate, rnd, 2), h = soft(n, 6000, rate, rnd);
    for (let i = 0; i < n; i++) o[i] += b[i] * 4 * (0.5 + swell(i, n, 9, 0)) + h[i] * 0.55;
    return level(o, 0.18);
  }
  if (id === 'ronco') {
    // o que passa da suspensão para a chapa: grave, com as notas da carroçaria
    const x = soft(n, 150, rate, rnd, 2), m = [new Mode(41, 16, 1.5, rate), new Mode(67, 20, 1.3, rate), new Mode(96, 26, 1, rate), new Mode(148, 40, 0.7, rate), new Mode(228, 60, 0.35, rate)];
    for (let i = 0; i < n * 2; i++) {
      let y = 0;
      for (const q of m) y += q.step(x[i % n] * (0.6 + 0.8 * swell(i % n, n, 11, seed)));
      if (i >= n) o[i - n] = y;
    }
    return level(o, 0.2);
  }
  if (id === 'raspar') {
    // pneu atravessado a arrastar o chão
    grains(o, rate, 2600, 700, 4200, [0.6, 4], 0.5, rnd);
    grains(o, rate, 120, 180, 600, [6, 20], 1.2, rnd);
    const b = soft(n, 620, rate, rnd, 2), h = soft(n, 3200, rate, rnd);
    for (let i = 0; i < n; i++) o[i] += b[i] * 4.5 + h[i] * 0.5;
    return level(o, 0.18);
  }
  // vento: rajadas graves contra a chapa e um assobio que vagueia
  const lo = soft(n, 120, rate, rnd, 2), mid = soft(n, 650, rate, rnd, 2), hi = soft(n, 2400, rate, rnd);
  for (let i = 0; i < n; i++) o[i] = lo[i] * 8 * (0.4 + swell(i, n, 3, seed) * swell(i, n, 7, 1)) + mid[i] * 2.6 * (0.6 + 0.6 * swell(i, n, 2, seed * 3)) + hi[i] * 0.3;
  return level(o, 0.16);
}

export type HitId = 'seixo' | 'chapa' | 'batente' | 'queda' | 'estouro' | 'engate' | 'valvula' | 'embate';

/** Som curto: `k` muda o feitio para não haver dois iguais. */
export function renderHit(id: HitId, rate: number, k: number): Float32Array {
  const rnd = dice(k * 7919 + id.charCodeAt(0) * 31 + id.charCodeAt(1)), make = (s: number) => new Float32Array(Math.round(rate * s));
  /** Bate num conjunto de ressoadores com um estalo de `ms` e soma tudo. */
  const strike = (o: Float32Array, modes: [number, number, number][], ms: number, bright: number) => {
    const q = modes.map(([f, bw, w]) => new Mode(f * (0.94 + 0.12 * rnd()), bw, w, rate)), t = (ms / 1000) * rate;
    let lp = 0;
    for (let i = 0; i < o.length; i++) {
      lp += ((rnd() * 2 - 1) * Math.exp(-i / t) - lp) * bright;
      for (const m of q) o[i] += m.step(lp * 9);
    }
    return o;
  };
  const fade = (o: Float32Array) => {
    const n = Math.min(o.length, Math.round(rate * 0.02));
    for (let i = 0; i < n; i++) o[o.length - 1 - i] *= i / n;
    return o;
  };
  const top = (o: Float32Array, peak: number) => {
    let m = 1e-9;
    for (const s of o) m = Math.max(m, Math.abs(s));
    for (let i = 0; i < o.length; i++) o[i] = (o[i] / m) * peak;
    return fade(o);
  };
  if (id === 'seixo') return top(strike(make(0.16), [[520 + k * 90, 60, 0.9], [1250 + k * 170, 110, 1], [2700, 260, 0.8], [4600, 500, 0.5]], 0.7, 0.8), 0.7);
  if (id === 'chapa') return top(strike(make(0.5), [[150 + k * 18, 14, 1.2], [330, 20, 1], [610 + k * 40, 34, 0.8], [1180, 60, 0.55], [2350, 140, 0.3]], 2.5, 0.5), 0.8);
  if (id === 'batente') return top(strike(make(0.34), [[58, 20, 1.8], [104 + k * 6, 30, 1.3], [215, 60, 0.7], [520, 160, 0.25]], 7, 0.22), 0.85);
  if (id === 'engate') return top(strike(make(0.2), [[130, 46, 1], [420 + k * 50, 70, 0.9], [1500, 160, 0.7], [3100, 380, 0.45]], 1.6, 0.6), 0.7);
  if (id === 'estouro') {
    // gasolina a arder no escape: um estalo seco com corpo
    const o = strike(make(0.28), [[84 + k * 9, 36, 1.5], [190 + k * 16, 60, 1.3], [430, 150, 0.8], [1200, 500, 0.45]], 2.2 + k * 0.4, 0.45);
    return top(o.map((s) => Math.tanh(s * 3)), 0.8);
  }
  if (id === 'valvula') {
    // o turbo a despejar ao largar o gás
    const o = make(0.42);
    let a = 0, b = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / rate, x = rnd() * 2 - 1, f = 2100 + 3600 * Math.exp(-t * 9), r = f / rate;
      a += (x - a) * Math.min(0.9, TAU * r);
      b += (a - b) * Math.min(0.9, TAU * r * 0.42);
      o[i] = (a - b) * Math.min(1, t / 0.012) * Math.exp(-t * 9) * (1 + 0.5 * Math.sin(TAU * (34 - t * 30) * t));
    }
    return top(o, 0.6);
  }
  // queda e embate: um murro grave que desce, terra a saltar e tudo a chocalhar lá dentro
  const crash = id === 'embate', o = strike(make(crash ? 0.9 : 0.75), crash ? [[72, 22, 1.5], [165, 26, 1.2], [390, 40, 1], [840, 70, 0.7], [1900, 160, 0.4]] : [[46, 16, 1.7], [82, 22, 1.4], [150, 40, 0.8], [310, 90, 0.35]], crash ? 9 : 14, crash ? 0.5 : 0.16);
  top(o, 0.6);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / rate;
    ph += (TAU * (34 + 46 * Math.exp(-t * 16))) / rate;
    o[i] += Math.sin(ph) * 0.75 * Math.exp(-t * 9) * Math.min(1, t / 0.003);
  }
  const loose = make(o.length / rate);
  for (let r = 0; r < (crash ? 22 : 12); r++) {
    const x = strike(new Float32Array(Math.round(rate * 0.07)), [[700 + rnd() * 2200, 130, 1], [3200 + rnd() * 1500, 420, 0.6]], 0.8, 0.8), at = Math.floor((0.015 + rnd() ** 1.6 * 0.5) * rate), g = (crash ? 0.5 : 0.22) * rnd() * (1 - at / o.length);
    for (let i = 0; i < x.length && at + i < loose.length; i++) loose[at + i] += x[i] * g;
  }
  add(o, loose, 1);
  return top(o.map((s) => Math.tanh(s * 1.3)), 0.95);
}

/** Resposta do espaço: `cabina` é uma caixa de chapa; `deserto` é chão aberto, com um eco longínquo e curto. */
export function renderSpace(id: 'cabina' | 'deserto', rate: number, seed: number): Float32Array {
  const rnd = dice(seed * 41 + 5), cab = id === 'cabina', n = Math.round(rate * (cab ? 0.16 : 1.1)), o = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, k = cab ? 0.35 : 0.5 * Math.exp(-t * 3) + 0.05;
    lp += ((rnd() * 2 - 1) - lp) * k;
    o[i] = lp * (cab ? Math.exp(-t * 42) : 0.28 * Math.exp(-t * 5.2) * Math.min(1, t / 0.03));
  }
  for (let r = 0; r < (cab ? 9 : 5); r++) o[Math.floor((cab ? 0.0012 + rnd() * 0.012 : 0.011 + rnd() * 0.07) * rate)] += (rnd() < 0.5 ? -1 : 1) * (cab ? 0.5 : 0.35) * (0.4 + rnd() * 0.6);
  if (cab) for (const [f, bw, w] of [[58, 16, 1.4], [92, 20, 1.2], [137, 26, 1], [205, 40, 0.6]] as const) {
    const m = new Mode(f * (0.97 + 0.06 * rnd()), bw, w, rate);
    for (let i = 0; i < n; i++) o[i] += m.step(i === 0 ? 26 : 0) * (1 - i / n);
  }
  let e = 0;
  for (const s of o) e += s * s;
  return o.map((s) => s / Math.sqrt(e + 1e-12));
}
