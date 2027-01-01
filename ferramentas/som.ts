/** Corre no Chromium de `som.cjs`: conduz uma especial e mistura, em diferido, o que o jogo tocaria. */
import { Sound } from '../src/audio/sound';
import { STAGES } from '../src/data/stages';
import { vehicleById, type VehicleId } from '../src/data/vehicles';
import { createSim } from '../src/physics';
import type { Sim } from '../src/physics/sim';
import { Autopilot } from '../src/vehicle/autopilot';
import { PhysicsWorld } from '../src/vehicle/physicsWorld';
import { StageTerrain } from '../src/world/stageTerrain';

interface Ask { carro: VehicleId; etapa: string; de: number; seg: number; vista: number }

async function gravar(o: Ask) {
  const spec = vehicleById(o.carro), t = new StageTerrain(STAGES.find((s) => s.id === o.etapa)!), phys = await PhysicsWorld.create(t);
  const car = createSim(phys, spec), p = t.track.pointAt(Math.max(4, o.de)), ai = new Autopilot(t.track, car, 1.05, (s) => t.safeSpeed(s));
  car.place(p.x, p.z, p.dx, p.dz);
  // primeiro a condução, fotograma a fotograma; no fim larga-se o gás, para se ouvir o motor a cortar
  const frames: { sim: Sim; hit: number }[] = [], total = o.seg * 60;
  for (let k = 0; k < total; k++) {
    for (let j = 0; j < 2; j++) {
      phys.update(car.curr.x, car.curr.z);
      const d = ai.drive();
      car.step(total - k < 90 ? { ...d, throttle: 0, brake: 0.3 } : d);
      phys.step();
      car.afterStep();
    }
    const { rpm, gear, throttle, speed, forwardSpeed, airTime } = car;
    frames.push({ sim: { spec, rpm, gear, throttle, speed, forwardSpeed, airTime, wheels: car.wheels.map((w) => ({ ...w })), surface: car.surface.slice() } as unknown as Sim, hit: car.takeImpact() });
  }
  const R = 48000, c = new OfflineAudioContext(2, R * o.seg, R), sound = new Sound(), t0 = performance.now();
  await sound.prepare(spec);
  const ms = Math.round(performance.now() - t0);
  sound.start(c);
  frames.forEach((f, i) => void c.suspend(Math.max(128 / R, i / 60)).then(() => {
    sound.update(f.sim, false, 0, o.vista);
    if (f.hit > 1.5) sound.thump(f.hit / 8);
    void c.resume();
  }));
  const b = await c.startRendering(), ch = [b.getChannelData(0), b.getChannelData(1)], pcm = new Int16Array(b.length * 2);
  let clip = 0;
  ch.forEach((d, k) => d.forEach((x, i) => {
    if (Math.abs(x) > 0.999) clip++;
    pcm[i * 2 + k] = Math.max(-1, Math.min(1, x)) * 32767;
  }));
  phys.dispose();
  let z = '';
  const u = new Uint8Array(pcm.buffer);
  for (let i = 0; i < u.length; i += 32768) z += String.fromCharCode(...u.subarray(i, i + 32768));
  return { pcm: btoa(z), ms, clip, kmh: frames.filter((_, i) => i % 60 === 0).map((f) => Math.round(f.sim.speed * 3.6)) };
}
Object.assign(window, { gravar });
