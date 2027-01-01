/**
 * Motores por modelo físico, sem gravações: cada explosão é um impulso de pressão que percorre coletor, tubo e silenciador.
 * Aqui só há contas, sem Web Audio: o mesmo código corre no jogo e nos testes.
 *
 * Cada regime dá um anel com um número inteiro de ciclos. O jogo toca vários anéis ao mesmo tempo, sempre na mesma fase
 * da cambota, e cruza-os com a rotação e com a carga, como nos jogos que usam gravações.
 */

export interface EngineVoice {
  /** Ângulo da cambota (graus, 0 a 720) a que cada cilindro explode, e a que banco de escape pertence. */
  fire: [number, number][];
  /** Litros por cilindro: pulsos maiores e mais graves. */
  litres: number;
  /** Comprimento de cada banco até à junção e do resto do escape (m). */
  pipes: number[];
  tail: number;
  /** Ressonâncias do silenciador e da panela: frequência (Hz), largura (Hz) e peso. */
  body: [number, number, number][];
  /** Quanto o escape deixa passar (0 = silencioso, 1 = direto). */
  open: number;
  /** Batida do gasóleo: 0 = gasolina. */
  knock: number;
  /** Válvulas, corrente e engrenagens do motor. */
  clatter: number;
  /** Aspiração: força e ressonância da caixa de ar (Hz). */
  intake: [number, number];
  /** Irregularidade entre explosões. */
  rough: number;
  /**
   * Quanto se ouve a ponta do escape a ladrar (agudos) face ao ronco que sai do silenciador: 1 = escape de competição.
   * Com pouco grave e muito disto, qualquer motor parece uma motosserra.
   */
  jet: number;
  /** Corpo do som: duas ressonâncias largas, mais graves quanto maior o carro. */
  chest: [number, number, number][];
  /** Diferença entre cilindros, 0 a 1: enche o espaço entre as notas e dá o resfolegar de um motor de trabalho. */
  uneven: number;
  /** Ruído da combustão e do gás no escape, face ao som limpo das explosões. */
  grit: number;
  /** Tom do bloco: 1 = liga leve, menos = ferro, com a batida mais grave e surda. */
  iron: number;
}

const TAU = Math.PI * 2;

/** Gerador determinístico: o mesmo motor soa sempre igual. */
export function dice(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Ressoador de dois polos com ganho normalizado no pico. */
export class Mode {
  private y1 = 0;
  private y2 = 0;
  private a1: number;
  private a2: number;
  private g: number;
  constructor(f: number, bw: number, private w: number, rate: number) {
    const r = Math.exp((-Math.PI * bw) / rate), c = Math.cos((TAU * Math.min(f, rate * 0.45)) / rate);
    this.a1 = 2 * r * c;
    this.a2 = -r * r;
    this.g = (1 - r) * Math.sqrt(1 - 2 * r * (2 * c * c - 1) + r * r);
  }
  step(x: number) {
    const y = this.g * x + this.a1 * this.y1 + this.a2 * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y * this.w;
  }
}

/** Tubo aberto na ponta: a onda reflete-se invertida e perde agudos em cada ida e volta. */
class Pipe {
  private buf: Float32Array;
  private i = 0;
  private lp = 0;
  private frac: number;
  constructor(metres: number, private back: number, private dull: number, rate: number) {
    // gases quentes: cerca de 520 m/s
    const d = Math.max(4, (2 * metres * rate) / 520);
    this.buf = new Float32Array(Math.ceil(d) + 2);
    this.frac = Math.ceil(d) - d;
  }
  step(x: number) {
    const b = this.buf, n = b.length, a = b[(this.i + 2) % n], c = b[(this.i + 3) % n];
    const r = a + (c - a) * this.frac;
    this.lp += (r - this.lp) * this.dull;
    const y = x - this.back * this.lp;
    b[this.i] = y;
    this.i = (this.i + 1) % n;
    return y;
  }
}

/** Impulso de escape: sobe de repente quando a válvula abre, cai, e deixa uma pequena depressão. */
function pulse(t: number, rise: number, fall: number) {
  if (t < 0) return 0;
  const u = t / rise, w = t / fall;
  return (u < 1 ? u * u * (3 - 2 * u) : 1) * (Math.exp(-w) * 1.25 - 0.25 * Math.exp(-w * 0.35));
}

export interface Loop { data: Float32Array; rpm: number }

/**
 * Um anel de motor a `rpm` constantes. `load`: 1 a fundo, 0 a cortar.
 * O filtro roda duas voltas e guarda a segunda: o fim liga ao princípio sem estalo.
 */
export function renderEngine(v: EngineVoice, rpm: number, load: number, rate: number, seconds = 1.5, seed = 7): Loop {
  const cycle = 120 / rpm, cycles = Math.max(4, Math.round(seconds / cycle)), n = Math.round(cycles * cycle * rate), rnd = dice(seed + Math.round(rpm) * 3 + (load > 0.5 ? 1 : 0));
  const banks = v.pipes.length, ex = Array.from({ length: banks }, () => new Float32Array(n)), air = new Float32Array(n), hit = new Float32Array(n), flow = new Float32Array(n);
  const size = Math.sqrt(v.litres / 0.5), deg = cycle / 720;
  // o impulso alarga com o cilindro e estreita com a rotação, mas nunca menos do que a válvula permite
  const rise = (0.00022 + 5 * deg) * size ** 0.3, fall = (0.0007 + 24 * deg) * size ** 0.5;
  const idle = Math.max(0, 1 - rpm / 1800), wander = v.rough * (1 + idle * 1.5 + (1 - load) * 1.2);
  for (let c = 0; c < cycles; c++)
    v.fire.forEach(([at, bank], k) => {
      // cada cilindro tem o seu feitio e cada explosão sai um pouco diferente
      const own = 1 + (v.rough * 0.9 + v.uneven) * Math.sin(k * 2.4 + 0.7), amp = own * (1 + (rnd() - 0.5) * 2 * wander) * (0.2 + 0.8 * load);
      const t0 = (c + (at + v.uneven * 16 * Math.sin(k * 4.1 + 1)) / 720) * cycle + (rnd() - 0.5) * 2 * deg * (1 + 5 * wander), long = fall * 7;
      const add = (buf: Float32Array, from: number, len: number, f: (t: number) => number) => {
        const a = Math.floor(from * rate), m = Math.ceil(len * rate);
        for (let i = 0; i < m; i++) buf[(((a + i) % n) + n) % n] += f((a + i) / rate - from);
      };
      add(ex[bank], t0, long, (t) => amp * size * pulse(t, rise, fall));
      // turbulência do gás enquanto a válvula está aberta
      add(flow, t0, long, (t) => amp * Math.exp(-t / (fall * 1.4)) * Math.min(1, t / rise));
      // admissão do mesmo cilindro, 360° antes
      const ti = t0 - 360 * deg, ta = 190 * deg;
      add(air, ti, ta, (t) => -(0.25 + 0.75 * load) * Math.sin((Math.PI * t) / ta) ** 2);
      // batida: a frente de chama do gasóleo e o fecho das válvulas
      const knock = v.knock * (0.35 + 0.65 * load) * (1 + idle) * (0.7 + 0.6 * rnd());
      add(hit, t0 - 120 * deg, 0.0016, (t) => knock * Math.exp(-t / 0.00022));
      add(hit, t0 + 95 * deg, 0.001, (t) => v.clatter * 0.3 * (0.6 + 0.8 * rnd()) * Math.exp(-t / 0.00012));
    });
  const pipes = v.pipes.map((m) => new Pipe(m, 0.52, 0.5, rate)), tail = new Pipe(v.tail, 0.62 + 0.1 * v.open, 0.22 + 0.25 * v.open, rate);
  const body = v.body.map(([f, bw, w]) => new Mode(f, bw, w, rate)), box = [new Mode(v.intake[1], v.intake[1] * 0.35, 1, rate), new Mode(v.intake[1] * 2.3, v.intake[1] * 0.9, 0.5, rate)];
  const chest = v.chest.map(([f, bw, w]) => new Mode(f, bw, w, rate));
  const block = ([[780, 260, 0.9], [1650, 420, 1], [2900, 700, 0.8], [4300, 1100, 0.45]] as const).map(([f, bw, w], i) => new Mode(f * v.iron, bw * v.iron, w * v.iron ** (i * 1.2), rate));
  const out = new Float32Array(n), cut = 1 - Math.exp((-TAU * (900 * (0.55 + 0.45 * v.jet) + 3000 * v.open * v.jet * (0.3 + 0.7 * load) + rpm * 0.2 * v.jet)) / rate), slow = 1 - Math.exp((-TAU * 26) / rate);
  let lp = 0, lp2 = 0, dc = 0, hiss = 0, last = 0, out1 = 0;
  /** A ponta do escape irradia a variação do caudal, e não o caudal: ganho 1 a 260 Hz e mais 6 dB por oitava acima. */
  const radiate = rate / (TAU * 260);
  const noise = Float32Array.from({ length: n }, () => rnd() * 2 - 1);
  for (let lap = 0; lap < 2; lap++)
    for (let i = 0; i < n; i++) {
      let x = 0;
      for (let b = 0; b < banks; b++) x += pipes[b].step(ex[b][i]);
      hiss += (noise[i] - hiss) * 0.45;
      x += flow[i] * hiss * v.grit * (0.1 + 0.12 * load) * (0.5 + rpm / 12000);
      // as ondas fortes empinam-se no tubo: é daí que vem o ladrar a fundo
      const steep = x + (x - last) * (1.5 + 5 * load * v.open);
      last = x;
      let y = tail.step(Math.tanh(steep * (0.55 + 0.75 * load)) * 1.1);
      const jet = Math.tanh((y - out1) * radiate * 0.8) * 1.25;
      out1 = y;
      let m = 0;
      for (const q of body) m += q.step(y * (1 - 0.65 * v.jet) + jet * 0.65 * v.jet);
      // o corpo do som está entre 150 e 900 Hz: é aí que o ouvido sente o tamanho do motor, mesmo em colunas pequenas
      const out2 = y * (1 - v.jet) + jet * v.jet;
      y = jet * (0.3 + 0.4 * v.open) * v.jet + y * 0.1 + m;
      for (const q of chest) y += q.step(out2);
      lp += (y - lp) * cut;
      lp2 += (lp - lp2) * cut;
      // aspiração, com o ar a raspar na caixa
      let a = 0;
      const suck = air[i] * (1 + noise[(i * 7 + 13) % n] * 0.5);
      for (const q of box) a += q.step(suck);
      let h = 0;
      const tick = hit[i] + noise[(i * 3 + 5) % n] * v.clatter * 0.05 * (0.3 + rpm / 5000);
      for (const q of block) h += q.step(tick);
      const s = lp2 + a * v.intake[0] * (0.3 + 1.2 * load) + h * 2.2;
      dc += (s - dc) * slow;
      if (lap) out[i] = s - dc;
    }
  // sonoridade: sobe com a rotação e com a carga, e não depende do feitio de cada motor
  let e = 0;
  for (const s of out) e += s * s;
  const g = (0.2 * (0.55 + 0.45 * load)) / Math.sqrt(e / n + 1e-12);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g * 1.25) / 1.25;
  return { data: out, rpm: (cycles * 120 * rate) / n };
}

/** Regimes a gravar: mais juntos em baixo, onde o ouvido distingue melhor. */
export function steps(idle: number, redline: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => idle * 0.95 * ((redline * 1.04) / (idle * 0.95)) ** (i / (count - 1)));
}

const even = (n: number, bank: (k: number) => number = () => 0): [number, number][] => Array.from({ length: n }, (_, k) => [(720 / n) * k, bank(k)]);

/** Uma voz por classe. Valores escolhidos pelo tipo de motor de cada uma; não imitam nenhum modelo real. */
export const VOICES = {
  // V6 biturbo, dois bancos de comprimentos diferentes: é o desencontro que lhe dá o rosnar
  ultimate: { fire: even(6, (k) => k % 2), litres: 0.58, pipes: [0.72, 1.06], tail: 1.7, body: [[88, 60, 0.9], [190, 90, 0.9], [360, 150, 0.85], [710, 300, 0.7], [1500, 700, 0.5]], open: 0.8, knock: 0.05, clatter: 0.35, intake: [0.8, 245], rough: 0.1, uneven: 0.12, grit: 1.8, jet: 0.72, chest: [[250, 150, 1.6], [520, 320, 1.3]], iron: 0.9 },
  // quatro cilindros turbodiesel
  stock: { fire: even(4, (k) => k >> 1), litres: 0.7, pipes: [0.7, 1.3], tail: 2.9, body: [[75, 80, 0.7], [150, 140, 0.7], [290, 220, 0.9], [540, 340, 0.8], [1050, 700, 0.4]], open: 0.25, knock: 3.6, clatter: 0.7, intake: [0.5, 170], rough: 0.17, uneven: 0.38, grit: 5, jet: 0.42, chest: [[210, 260, 1], [430, 380, 1.3]], iron: 0.62 },
  // três cilindros turbo
  challenger: { fire: even(3), litres: 0.34, pipes: [0.62], tail: 1.2, body: [[112, 70, 0.85], [240, 110, 0.95], [470, 200, 0.9], [930, 400, 0.75], [1900, 800, 0.5]], open: 0.85, knock: 0.05, clatter: 0.5, intake: [0.95, 330], rough: 0.1, uneven: 0.08, grit: 1.4, jet: 0.85, chest: [[300, 180, 1.5], [620, 370, 1.4]], iron: 1 },
  ssv: { fire: even(3), litres: 0.33, pipes: [0.5], tail: 0.95, body: [[128, 80, 0.8], [280, 130, 0.95], [560, 240, 0.9], [1100, 480, 0.7], [2200, 900, 0.45]], open: 0.7, knock: 0.05, clatter: 0.75, intake: [1.1, 380], rough: 0.13, uneven: 0.08, grit: 1.4, jet: 0.9, chest: [[320, 190, 1.5], [640, 380, 1.5]], iron: 1 },
  // seis cilindros em linha, 13 litros; a ordem 1-5-3-6-2-4 alterna os dois coletores
  camiao: { fire: even(6, (k) => k % 2), litres: 2.15, pipes: [1.1, 1.35], tail: 3.1, body: [[55, 60, 0.8], [115, 110, 0.8], [220, 170, 0.9], [430, 280, 0.85], [880, 560, 0.45]], open: 0.38, knock: 4, clatter: 0.9, intake: [0.6, 130], rough: 0.14, uneven: 0.26, grit: 6, jet: 0.47, chest: [[170, 210, 1], [350, 320, 1.4]], iron: 0.6 },
  // monocilindro: uma pancada a cada duas voltas
  mota: { fire: even(1), litres: 0.45, pipes: [0.78], tail: 0.9, body: [[98, 70, 1], [230, 110, 1.05], [450, 200, 0.95], [980, 420, 0.75], [2000, 900, 0.5]], open: 0.95, knock: 0.08, clatter: 0.7, intake: [0.9, 300], rough: 0.07, uneven: 0, grit: 1, jet: 1, chest: [[330, 190, 1.5], [640, 380, 1.5]], iron: 1 },
} satisfies Record<string, EngineVoice>;
