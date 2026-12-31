import { clamp01 } from '../core/math';
import { SURFACES } from '../data/surfaces';
import type { VehicleSim } from '../vehicle/vehicleSim';

/** Som provisório da fase 1: motor e rolamento sintetizados. */
export class EngineSound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private osc: { o: OscillatorNode; k: number }[] = [];
  private tone!: BiquadFilterNode;
  private engine!: GainNode;
  private roll!: GainNode;
  private rollF!: BiquadFilterNode;
  private noise!: AudioBuffer;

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
      shaper.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.4));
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
    } catch {
      this.ctx = undefined; // sem áudio, o jogo continua
    }
  }

  update(sim: VehicleSim, muted: boolean) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime, f = (sim.rpm / 60) * 3; // V6: três explosões por volta
    this.master.gain.setTargetAtTime(muted ? 0 : 0.5, t, 0.06);
    for (const { o, k } of this.osc) o.frequency.setTargetAtTime(f * k, t, 0.025);
    this.tone.frequency.setTargetAtTime(260 + sim.throttle * 1500 + sim.rpm * 0.16, t, 0.05);
    this.engine.gain.setTargetAtTime(0.15 + sim.throttle * 0.17, t, 0.05);
    let soft = 0, rough = 0;
    sim.surface.forEach((w, i) => {
      soft += w * SURFACES[i].soft;
      rough += w * SURFACES[i].rough;
    });
    const v = clamp01(sim.speed / 38), slip = clamp01(Math.max(...sim.wheels.map((w) => Math.abs(w.slip) + Math.abs(w.vLat))) / 9);
    this.rollF.frequency.setTargetAtTime(420 + rough * 9000 - soft * 170 + v * 500, t, 0.1);
    this.roll.gain.setTargetAtTime(sim.airTime > 0.05 ? 0.02 : v * 0.55 + slip * 0.35, t, 0.05);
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
