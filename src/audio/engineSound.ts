import { clamp01 } from '../core/math';
import { S, SURFACES } from '../data/surfaces';
import type { VehicleSim } from '../vehicle/vehicleSim';

/** Motor, piso, vento e avisos, tudo sintetizado. */
export class EngineSound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private osc: { o: OscillatorNode; k: number }[] = [];
  private tone!: BiquadFilterNode;
  private engine!: GainNode;
  private roll!: GainNode;
  private rollF!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private grit!: GainNode;
  private wind!: GainNode;
  private windF!: BiquadFilterNode;
  private splash!: GainNode;
  /** Volume geral, 0 a 1. */
  volume = 0.8;
  private crackle = 0;

  /** Só pode arrancar depois de um gesto do utilizador. */
  start() {
    if (this.ctx) return void this.ctx.resume();
    try {
      const c = (this.ctx = new AudioContext());
      this.master = c.createGain();
      this.master.gain.value = 0;
      const comp = c.createDynamicsCompressor();
      this.master.connect(comp).connect(c.destination);
      this.tone = c.createBiquadFilter();
      this.tone.type = 'lowpass';
      this.engine = c.createGain();
      const shaper = c.createWaveShaper();
      shaper.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.6));
      this.tone.connect(shaper).connect(this.engine).connect(this.master);
      const parts: [OscillatorType, number, number][] = [['sawtooth', 1, 0.5], ['square', 0.5, 0.3], ['sawtooth', 1.503, 0.18], ['triangle', 0.25, 0.4]];
      for (const [type, k, g] of parts) {
        const o = c.createOscillator(), a = c.createGain();
        o.type = type;
        a.gain.value = g;
        o.connect(a).connect(this.tone);
        o.start();
        this.osc.push({ o, k });
      }
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      this.rollF = c.createBiquadFilter();
      this.rollF.type = 'bandpass';
      this.rollF.Q.value = 0.6;
      this.roll = c.createGain();
      this.roll.gain.value = 0;
      n.connect(this.rollF).connect(this.roll).connect(this.master);
      n.start();
      // chapinhar, vento e pedras a bater no fundo, cada um com o seu filtro
      const layer = (type: BiquadFilterType, freq: number, q: number) => {
        const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = this.noise;
        src.loop = true;
        src.playbackRate.value = 0.7 + freq / 9000;
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        g.gain.value = 0;
        src.connect(f).connect(g).connect(this.master);
        src.start();
        return { f, g };
      };
      this.splash = layer('highpass', 2600, 0.4).g;
      this.grit = layer('bandpass', 3400, 1.2).g;
      const w = layer('bandpass', 500, 0.8);
      this.wind = w.g;
      this.windF = w.f;
    } catch {
      this.ctx = undefined; // sem áudio, o jogo continua
    }
  }

  update(sim: VehicleSim, muted: boolean, storm = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime, f = (sim.rpm / 60) * sim.spec.sound.pulses;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.62 * this.volume, t, 0.06);
    for (const { o, k } of this.osc) o.frequency.setTargetAtTime(f * k, t, 0.025);
    this.tone.frequency.setTargetAtTime(260 + (sim.throttle * 1500 + (sim.rpm / sim.spec.engine.redline) * 1040) * sim.spec.sound.bright, t, 0.05);
    this.engine.gain.setTargetAtTime(0.15 + sim.throttle * 0.17, t, 0.05);
    let soft = 0, rough = 0;
    sim.surface.forEach((w, i) => {
      soft += w * SURFACES[i].soft;
      rough += w * SURFACES[i].rough;
    });
    const v = clamp01(sim.speed / 38), slip = clamp01(Math.max(...sim.wheels.map((w) => Math.abs(w.slip) + Math.abs(w.vLat))) / 9);
    const W = sim.surface, air = sim.airTime > 0.05, on = air ? 0 : 1;
    // cada piso tem o seu timbre: grave e abafado na areia, áspero na gravilha, seco na pedra
    const hz = W[S.gravilha] * 1500 + W[S.pedra] * 900 + W[S.areiaDura] * 520 + W[S.areiaMole] * 230 + W[S.duna] * 280 + W[S.agua] * 700;
    this.rollF.frequency.setTargetAtTime(hz + v * 420, t, 0.1);
    this.rollF.Q.setTargetAtTime(0.5 + W[S.pedra] * 0.9 + soft * 0.4, t, 0.1);
    this.roll.gain.setTargetAtTime(on * (v * 0.5 + slip * 0.35) + 0.01, t, 0.05);
    this.grit.gain.setTargetAtTime(on * v * (W[S.gravilha] * 0.2 + W[S.pedra] * 0.07) + slip * on * rough * 2, t, 0.05);
    this.splash.gain.setTargetAtTime(on * W[S.agua] * Math.min(1, v * 3) * 0.6, t, 0.04);
    const open = sim.spec.bike ? 0.3 : 0.12;
    this.wind.gain.setTargetAtTime(v * v * open + storm * 0.5, t, 0.2);
    this.windF.frequency.setTargetAtTime(420 + v * 500 + Math.sin(t * 0.9) * 130 * (storm + 0.2), t, 0.25);
    // pedras soltas a bater no fundo do carro
    if (!muted && on && t > this.crackle && v > 0.12) {
      this.crackle = t + 0.03 + Math.random() * 0.22;
      const k = W[S.pedra] + W[S.gravilha] * 0.5;
      if (Math.random() < k * (0.3 + v)) this.tick(0.05 + 0.13 * k * v, 900 + Math.random() * 2600);
    }
  }

  private tick(gain: number, freq: number) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 5;
    g.gain.setValueAtTime(gain * 3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.8);
    s.stop(t + 0.05);
  }

  beep(freq: number, seconds: number) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    o.connect(g).connect(this.master);
    o.start();
    o.stop(t + seconds);
  }

  thump(strength: number) {
    const c = this.ctx;
    if (!c) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass';
    f.frequency.value = 130 + strength * 160;
    g.gain.setValueAtTime(0.9 * clamp01(strength), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.35);
    s.connect(f).connect(g).connect(this.master);
    s.start();
    s.stop(c.currentTime + 0.4);
  }
}
