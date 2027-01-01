import { clamp, clamp01, smoothstep } from '../core/math';
import { S } from '../data/surfaces';
import type { VehicleId, VehicleSpec } from '../data/vehicles';
import type { Sim } from '../physics/sim';
import { makeCommon, makeEngine, RATE, type CommonBank, type EngineBank } from './bank';
import type { GroundId, HitId } from './groundSynth';

/** Peso de cada camada por classe: turbo, engrenagens, estouros no escape, cabina fechada (0 = ao ar livre), ordem do grave (vezes a rotação), ladrar do escape a 1,9 kHz (dB) e frequência do corpo (Hz). */
const MIX: Record<VehicleId, { turbo: number; gears: number; teeth: number; pops: number; closed: number; sub: number; bark: number; low: number }> = {
  ultimate: { turbo: 0.5, gears: 1, teeth: 13, pops: 1, closed: 1, sub: 1.5, bark: 5, low: 300 },
  stock: { turbo: 0.55, gears: 0.3, teeth: 9, pops: 0, closed: 1, sub: 1, bark: -3, low: 210 },
  challenger: { turbo: 0.6, gears: 1, teeth: 11, pops: 0.9, closed: 0.85, sub: 0.75, bark: 7, low: 400 },
  ssv: { turbo: 0.45, gears: 0.75, teeth: 8, pops: 0.45, closed: 0.25, sub: 0.75, bark: 7, low: 420 },
  camiao: { turbo: 1, gears: 0.5, teeth: 7, pops: 0, closed: 1, sub: 3, bark: -3, low: 160 },
  mota: { turbo: 0, gears: 0.35, teeth: 13, pops: 0.7, closed: 0, sub: 0.5, bark: 8, low: 420 },
};

interface Layer { src: AudioBufferSourceNode; g: GainNode; rpm: number }
interface Ground { src: AudioBufferSourceNode; g: GainNode; pan: StereoPannerNode }

/** Muda a frequência de amostragem de uma resposta de espaço, mantendo-lhe a energia. */
function resample(d: Float32Array, k: number): Float32Array {
  return Float32Array.from({ length: Math.floor((d.length - 1) * k) }, (_, i) => {
    const at = i / k, j = Math.floor(at);
    return (d[j] + (d[j + 1] - d[j]) * (at - j)) / k;
  });
}

/** Mesa de mistura: motor, transmissão, pisos, pancadas e vento, com a acústica da câmara escolhida. */
export class Sound {
  /** Volume geral, 0 a 1. */
  volume = 0.8;
  private ctx?: BaseAudioContext;
  private engines = new Map<VehicleId, Promise<EngineBank>>();
  private ready = new Map<VehicleId, EngineBank>();
  private commonP?: Promise<CommonBank>;
  private common?: CommonBank;
  private hits = new Map<HitId, AudioBuffer[]>();
  private grounds = new Map<GroundId, Ground>();
  private layers: { on: Layer[]; off: Layer[] } | null = null;
  private loaded: VehicleId | null = null;
  // barramentos
  private master!: GainNode;
  private engine!: GainNode;
  private tone!: BiquadFilterNode;
  private bark!: BiquadFilterNode;
  private chassis!: GainNode;
  private outside!: GainNode;
  private outsideF!: BiquadFilterNode;
  private cabin!: GainNode;
  private open!: GainNode;
  private whine: { o: OscillatorNode; g: GainNode; k: number }[] = [];
  private sub!: { o: OscillatorNode; g: GainNode };
  private whistle!: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode; air: GainNode };
  // memória de um fotograma para o seguinte
  private last = { t: 0, gear: 0, throttle: 0, air: 0, len: [0, 0, 0, 0], quiet: [0, 0, 0, 0] };
  private spool = 0;
  private load = 0;
  private overrun = 0;
  private stones = 0;
  private cut = 0;

  /** Calcula os sons de uma classe; chama-se ao carregar a etapa, antes de haver contexto de áudio. */
  prepare(spec: VehicleSpec): Promise<unknown> {
    const { idle, redline } = spec.phys.engine;
    if (!this.engines.has(spec.id)) this.engines.set(spec.id, makeEngine(spec.id, idle, redline).then((b) => (this.ready.set(spec.id, b), b)));
    this.commonP ??= makeCommon().then((c) => (this.common = c));
    return Promise.all([this.engines.get(spec.id), this.commonP]);
  }

  /** Só pode arrancar depois de um gesto do utilizador. Os ensaios passam um contexto próprio. */
  start(ctx?: BaseAudioContext) {
    if (this.ctx) return void (this.ctx as AudioContext).resume?.();
    try {
      this.wire((this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive' })));
    } catch {
      this.ctx = undefined; // sem áudio, o jogo continua
    }
  }

  private gain(v: number, ...to: AudioNode[]) {
    const g = this.ctx!.createGain();
    g.gain.value = v;
    for (const t of to) g.connect(t);
    return g;
  }
  private filter(type: BiquadFilterType, f: number, q: number, gain = 0) {
    const n = this.ctx!.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    n.gain.value = gain;
    return n;
  }
  private shaper(k: number) {
    const n = this.ctx!.createWaveShaper();
    n.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k) / Math.tanh(k));
    n.oversample = '2x';
    return n;
  }
  private buffer(ch: Float32Array[], rate: number) {
    const b = this.ctx!.createBuffer(ch.length, ch[0].length, rate);
    ch.forEach((d, i) => b.copyToChannel(d as Float32Array<ArrayBuffer>, i));
    return b;
  }
  private loop(b: AudioBuffer, to: AudioNode) {
    const src = this.ctx!.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.connect(to);
    return src;
  }

  /** Cadeia final: junta tudo, arredonda o grave, segura os picos e nunca satura a saída. */
  private wire(c: BaseAudioContext) {
    const limit = this.shaper(1), trim = this.gain(0.62, limit), comp = c.createDynamicsCompressor(), low = this.filter('lowshelf', 95, 0.7, 4), air = this.filter('highshelf', 4200, 0.7, 3);
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.012;
    comp.release.value = 0.2;
    this.master = this.gain(0, low);
    low.connect(air).connect(comp).connect(trim);
    limit.connect(c.destination);
    // cá fora: o que o escape e as rodas mandam para o ar; lá dentro: o que a chapa deixa passar e faz vibrar
    this.outsideF = this.filter('lowpass', 18000, 0.5);
    this.outsideF.connect(this.master);
    this.outside = this.gain(1, this.outsideF);
    this.cabin = this.gain(0);
    this.open = this.gain(0);
    this.chassis = this.gain(1, this.master, this.cabin);
    // motor: um pouco de saturação dá-lhe peso a fundo
    this.tone = this.filter('peaking', 420, 0.6, 3);
    this.engine = this.gain(0, this.tone);
    this.bark = this.filter('peaking', 1900, 0.55, 0);
    this.tone.connect(this.shaper(2.2)).connect(this.bark).connect(this.outside);
    this.outside.connect(this.open);
    this.outside.connect(this.cabin);
    // grave do motor: sente-se mais do que se ouve
    this.sub = { o: c.createOscillator(), g: this.gain(0, this.chassis) };
    this.sub.o.type = 'triangle';
    this.sub.o.connect(this.filter('lowpass', 150, 0.6)).connect(this.sub.g);
    this.sub.o.start();
    // engrenagens: dois dentes que cantam com a velocidade, mais o primário com a rotação
    for (const [k, v, type] of [[1, 1, 'triangle'], [2.01, 0.4, 'sine'], [0, 0.55, 'triangle']] as const) {
      const o = c.createOscillator(), g = this.gain(0, this.chassis);
      o.type = type;
      o.connect(this.gain(v, g));
      o.start();
      this.whine.push({ o, g, k });
    }
    // turbo: assobio afinado e ar
    const o = c.createOscillator(), o2 = c.createOscillator(), g = this.gain(0, this.outside), f = this.filter('bandpass', 3000, 2.4), breath = this.gain(0, this.outside);
    o.connect(g);
    o2.connect(this.gain(0.35, g));
    o.start();
    o2.start();
    f.connect(breath);
    this.whistle = { o, o2, g, f, air: breath };
  }

  /** Liga os sons comuns assim que estiverem calculados. */
  private fit(b: CommonBank) {
    const c = this.ctx!, R = RATE.ground;
    for (const [h, list] of b.hits) this.hits.set(h, list.map((d) => this.buffer([d], R)));
    for (const [id, ch] of b.ground) {
      const pan = c.createStereoPanner(), g = this.gain(0, pan), src = this.loop(this.buffer(ch, R), g);
      pan.connect(id === 'ronco' || id === 'vento' ? this.master : this.outside);
      if (id === 'vento') src.connect(this.whistle.f);
      src.start(0, Math.random() * 2);
      this.grounds.set(id, { src, g, pan });
    }
    for (const [id, from] of [['cabina', this.cabin], ['deserto', this.open]] as const) {
      const v = c.createConvolver();
      v.normalize = false;
      // o convolutor só aceita a frequência da própria placa
      v.buffer = this.buffer(b.space[id].map((d) => resample(d, c.sampleRate / R)), c.sampleRate);
      from.connect(v).connect(this.gain(id === 'cabina' ? 0.5 : 0.42, this.master));
    }
    this.common = undefined;
  }

  /** Troca os anéis de motor. Arrancam todos no mesmo instante e andam à mesma rotação: ficam sempre em fase. */
  private mount(b: EngineBank) {
    for (const l of this.layers ? [...this.layers.on, ...this.layers.off] : []) {
      l.src.stop();
      l.g.disconnect();
    }
    const at = this.ctx!.currentTime + 0.02, make = (loops: EngineBank['on']) =>
      loops.map(({ data, rpm }) => {
        const g = this.gain(0, this.engine), src = this.loop(this.buffer([data], RATE.engine), g);
        src.start(at);
        return { src, g, rpm };
      });
    this.layers = { on: make(b.on), off: make(b.off) };
    this.loaded = b.id;
    this.bark.gain.value = MIX[b.id].bark;
    this.tone.frequency.value = MIX[b.id].low;
  }

  /** Toca uma pancada. `where`: por que lado se ouve (−1 a 1). */
  private play(id: HitId, gain: number, rate = 1, where = 0, to: AudioNode = this.chassis) {
    const c = this.ctx, list = this.hits.get(id);
    if (!c || !list || gain < 0.004) return;
    const s = c.createBufferSource(), p = c.createStereoPanner();
    s.buffer = list[Math.floor(Math.random() * list.length)];
    s.playbackRate.value = rate;
    p.pan.value = clamp(where, -1, 1);
    s.connect(this.gain(Math.min(1.4, gain), p));
    p.connect(to);
    s.start();
  }

  /** `view`: 0 perseguição, 1 capô, 2 interior. */
  update(sim: Sim, muted: boolean, storm = 0, view = 0) {
    const c = this.ctx;
    if (!c) return;
    if (this.common) this.fit(this.common);
    const { spec } = sim, bank = this.ready.get(spec.id), m = MIX[spec.id], t = c.currentTime, dt = clamp(t - this.last.t, 0, 0.1), L = this.last;
    if (bank && this.loaded !== spec.id) this.mount(bank);
    const set = (p: AudioParam, v: number, k = 0.04) => p.setTargetAtTime(v, t, k);
    set(this.master.gain, muted ? 0 : 0.42 * this.volume, 0.07);
    const e = spec.phys.engine, rpm = Math.max(sim.rpm, e.idle * 0.7), rel = clamp01((rpm - e.idle) / (e.redline - e.idle)), v = clamp01(sim.speed / 38);
    const inside = view === 2 ? m.closed : 0, near = view === 0 ? 0 : 1, real = sim.wheels, n = real.length, air = sim.airTime > 0.05, on = air ? 0 : 1;

    // --- motor: dois regimes vizinhos, a fundo e a cortar ---
    this.load += (clamp01(sim.throttle * 1.15) - this.load) * (1 - Math.exp(-dt * 14));
    const up = sim.gear !== L.gear;
    if (up && L.throttle > 0.3) this.cut = 0.07;
    this.cut = Math.max(0, this.cut - dt);
    const load = this.cut > 0 ? this.load * 0.25 : this.load;
    if (this.layers) {
      const { on: A, off: B } = this.layers;
      let i = 0;
      while (i < A.length - 2 && A[i + 1].rpm < rpm) i++;
      const x = clamp01(Math.log(rpm / A[i].rpm) / Math.log(A[i + 1].rpm / A[i].rpm));
      for (let k = 0; k < A.length; k++) {
        // em fase, as amplitudes somam-se direitas
        const w = k === i ? 1 - x : k === i + 1 ? x : 0;
        set(A[k].src.playbackRate, rpm / A[k].rpm, 0.018);
        set(B[k].src.playbackRate, rpm / B[k].rpm, 0.018);
        set(A[k].g.gain, w * load, 0.018);
        set(B[k].g.gain, w * (1 - load), 0.018);
      }
      set(this.engine.gain, (0.6 + 0.5 * rel + 0.35 * load) * [1, 0.95, 0.8][view]);
    }
    set(this.sub.o.frequency, (rpm / 60) * m.sub, 0.018);
    set(this.sub.g.gain, (0.14 + 0.24 * load) * [0.8, 0.75, 0.6][view], 0.03);
    // por trás ouve-se o escape inteiro; lá dentro, a chapa come os agudos e devolve grave
    set(this.outsideF.frequency, 18000 - inside * 14400, 0.1);
    set(this.tone.gain, 3 + 1.5 * inside, 0.1);
    set(this.cabin.gain, inside * 0.9, 0.1);
    set(this.open.gain, 0.5 * (1 - inside) * (view === 0 ? 1 : 0.5), 0.1);

    // --- transmissão e turbo ---
    const turn = real.reduce((a, w) => a + Math.abs(w.vLong + w.slip), 0) / n / spec.wheelRadius / (2 * Math.PI), mesh = turn * spec.phys.gearbox.final * m.teeth;
    const sing = m.gears * (0.25 + 0.75 * load) * smoothstep(40, 420, mesh) * [0.02, 0.045, 0.075][view];
    for (const { o, g, k } of this.whine) {
      set(o.frequency, Math.min(9000, k ? mesh * k : (rpm / 60) * 19), 0.03);
      set(g.gain, k ? sing : m.gears * 0.3 * sing * rel, 0.05);
    }
    const aim = load * smoothstep(0.12, 0.6, rel);
    this.spool += (aim - this.spool) * (1 - Math.exp(-dt * (aim > this.spool ? 2.6 : 3.4)));
    const pitch = (spec.id === 'camiao' ? 1500 : 2300) + 5200 * this.spool;
    set(this.whistle.o.frequency, pitch);
    set(this.whistle.o2.frequency, pitch * 1.94);
    set(this.whistle.f.frequency, pitch * 0.9);
    set(this.whistle.g.gain, m.turbo * this.spool ** 2 * (0.016 + 0.012 * near), 0.06);
    set(this.whistle.air.gain, m.turbo * this.spool * 0.5, 0.06);

    if (!muted && dt > 0) {
      // largar o gás: a válvula despeja, e a gasolina que sobra estoira no escape
      if (sim.throttle < L.throttle - 0.02 && L.throttle > 0.5 && sim.throttle <= 0.5 && this.spool > 0.35) this.play('valvula', m.turbo * this.spool * 0.5, 0.9 + Math.random() * 0.2, 0, this.outside);
      this.overrun = sim.throttle < 0.08 && rel > 0.38 ? this.overrun + dt : 0;
      if (this.overrun > 0.08 && Math.random() < dt * 11 * m.pops * Math.exp(-this.overrun * 1.3) * rel) this.play('estouro', 0.25 + Math.random() * 0.5, 0.8 + Math.random() * 0.5, 0, this.outside);
      if (up) {
        this.play('engate', spec.phys.gearbox.cvt ? 0 : 0.16 + 0.3 * near, 0.9 + Math.random() * 0.2);
        if (L.throttle > 0.6 && rel > 0.4) this.play('estouro', 0.45 * m.pops, 0.9 + Math.random() * 0.3, 0, this.outside);
      }
      this.knocks(sim, v, on, dt, near, inside);
    }

    // --- pisos: cada roda conta com o chão que pisa e com a carga que leva ---
    const W = sim.surface, still = smoothstep(0.02, 0.2, v), nominal = (spec.phys.mass.dry * 9.81) / n;
    let scrape = 0, left = 0, right = 0, work = 0;
    for (const w of real) {
      const s = w.grounded ? clamp01((Math.abs(w.slip) + Math.abs(w.vLat) * 1.1 - 0.6) / 8) : 0;
      scrape += s / n;
      work += Math.min(1.5, Math.abs(w.load - nominal) / nominal) / n;
      if (w.x < 0) left += s + v;
      else right += s + v;
    }
    const side = clamp((right - left) / (left + right + 0.1), -0.5, 0.5), roll = still * (0.16 + 0.84 * v ** 0.8) * on;
    const mix: [GroundId, number, number][] = [
      ['gravilha', W[S.gravilha] * roll * 1.5, 0.72 + 0.55 * v],
      ['pedra', W[S.pedra] * roll * 1.6, 0.7 + 0.6 * v],
      ['areia', (W[S.areiaDura] * 0.8 + W[S.areiaMole] + W[S.duna]) * roll * 1.35, 0.75 + 0.5 * v],
      ['agua', W[S.agua] * on * Math.min(1, v * 4) * 1.3, 0.85 + 0.4 * v],
      ['raspar', scrape * (1 - W[S.agua]) * (0.5 + 0.5 * (W[S.gravilha] + W[S.pedra])) * 1.25, 0.75 + 0.5 * v],
      ['ronco', still * on * (0.25 * v + 0.55 * work * Math.min(1, v * 3)) * (0.55 + 0.45 * near + 0.5 * inside), 0.85 + 0.4 * v],
      ['vento', v * v * (view === 0 ? 0.32 : 0.55 - 0.3 * inside) + storm * 0.75, 0.8 + 0.4 * v],
    ];
    for (const [id, g, r] of mix) {
      const q = this.grounds.get(id);
      if (!q) continue;
      set(q.g.gain, g, 0.05);
      set(q.src.playbackRate, r, 0.12);
      if (id !== 'ronco' && id !== 'vento') set(q.pan.pan, side, 0.1);
    }
    L.t = t;
    L.gear = sim.gear;
    L.throttle = sim.throttle;
    L.air = sim.airTime;
  }

  /** Pedras no fundo do carro, batentes e aterragens. */
  private knocks(sim: Sim, v: number, on: number, dt: number, near: number, inside: number) {
    const L = this.last, W = sim.surface, hard = W[S.gravilha] + W[S.pedra] * 1.3, loud = 0.5 + 0.35 * near + 0.3 * inside;
    this.stones -= dt;
    if (on && v > 0.1 && this.stones < 0) {
      this.stones = (0.03 + Math.random() * 0.16) / (0.25 + v * 1.6);
      if (Math.random() < hard) this.play(Math.random() < 0.82 ? 'seixo' : 'chapa', loud * (0.06 + 0.42 * v * Math.random() ** 2.2), 0.65 + Math.random() * 1.1, Math.random() * 1.6 - 0.8);
    }
    sim.wheels.forEach((w, i) => {
      // pancada seca: o cubo a subir depressa
      const rate = (L.len[i] - w.len) / dt;
      L.len[i] = w.len;
      L.quiet[i] -= dt;
      if (w.grounded && rate > 1 && L.quiet[i] < 0) {
        L.quiet[i] = 0.11;
        this.play('batente', loud * clamp01((rate - 0.8) / 3.2) * 0.95, (sim.spec.id === 'camiao' ? 0.7 : 0.95) + Math.random() * 0.25, w.x < 0 ? -0.4 : 0.4);
      }
    });
    if (L.air > 0.22 && sim.airTime === 0) this.play('queda', clamp(L.air * 1.1, 0.25, 1.1), (sim.spec.id === 'camiao' ? 0.78 : sim.spec.bike ? 1.3 : 1) * (0.95 + Math.random() * 0.1));
  }

  beep(freq: number, seconds: number) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator(), g = this.gain(0, this.master), t = c.currentTime;
    o.type = 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    o.connect(g);
    o.start();
    o.stop(t + seconds);
  }

  /** Embate no chassis, com a força de 0 a 1. */
  thump(strength: number) {
    this.play('embate', 0.35 + 0.8 * clamp01(strength), 1.05 - 0.25 * clamp01(strength));
  }
}
