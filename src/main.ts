import * as THREE from 'three';
import './ui/style.css';
import { EngineSound } from './audio/engineSound';
import { CameraRig, CAMERAS } from './core/cameras';
import { Input, type Action } from './core/input';
import { PRESSURES, SURFACES, type Pressure } from './data/surfaces';
import { ULTIMATE } from './data/vehicles';
import { Dust } from './fx/dust';
import { Trails } from './fx/trails';
import { LapTimer } from './training/lap';
import { $, Hud, formatTime } from './ui/hud';
import { DigGame } from './ui/dig';
import { Autopilot } from './vehicle/autopilot';
import { FIXED_DT, PhysicsWorld } from './vehicle/physicsWorld';
import { UltimateModel } from './vehicle/ultimateModel';
import { NO_INPUT, VehicleSim } from './vehicle/vehicleSim';
import { TRAINING_PALETTE as PAL } from './world/palette';
import { Scatter } from './world/scatter';
import { Sky } from './world/sky';
import { trainingMarkers } from './world/stakes';
import { TerrainView } from './world/terrainView';
import { TrainingTerrain } from './world/training';

const BEST_KEY = 'rd27.treino.melhor';
const RECOVER_PENALTY = 10;
const loadBest = () => {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
};
const saveBest = (t: number) => {
  try {
    localStorage.setItem(BEST_KEY, String(t));
  } catch {
    /* sem armazenamento: o recorde dura só esta sessão */
  }
};

async function boot() {
  const params = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('cena'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  let ratio = Math.min(devicePixelRatio, 1.5);

  const scene = new THREE.Scene();
  const terrain = new TrainingTerrain();
  const track = terrain.track;
  const phys = await PhysicsWorld.create(terrain);
  const sim = new VehicleSim(phys, ULTIMATE);
  const start = track.pointAt(Number(params.get('s') ?? 0) - 9);
  sim.place(start.x, start.z, start.dx, start.dz);

  const sky = new Sky(scene, PAL);
  const ground = new TerrainView(terrain, PAL), scatter = new Scatter(terrain);
  const model = new UltimateModel(ULTIMATE, sim.hardpointY);
  const dust = new Dust(), trails = new Trails(4, ULTIMATE.wheelWidth);
  const rig = new CameraRig(terrain), hud = new Hud(), sound = new EngineSound();
  scene.add(sky.group, ground.group, scatter.group, model.root, dust.points, trails.group, trainingMarkers(terrain));

  const lap = new LapTimer(track.length);
  let best = loadBest(), last: number | null = null;
  let state: 'menu' | 'drive' | 'pause' = 'menu';
  let lastS = 0;
  const near = { dist: 0, s: 0, side: 0 };
  const auto = params.has('auto') ? new Autopilot(track, sim, 0.85) : null;

  const dig = new DigGame(() => {
    sim.dugOut();
    hud.say('Livre. Arranca com suavidade.');
  });

  const setState = (s: typeof state) => {
    state = s;
    $('menu').hidden = s === 'drive';
    $('hud').hidden = s === 'menu';
    $('toque').hidden = !(s === 'drive' && touch);
    $('arrancar').textContent = s === 'pause' ? 'Continuar' : 'Conduzir';
    if (s === 'pause') $('m-sub').textContent = 'Em pausa.';
    if (s === 'drive') {
      sound.start();
      model.setInterior(rig.mode === 2);
    }
  };

  const recover = () => {
    dig.close();
    const p = track.pointAt(lastS);
    sim.place(p.x, p.z, p.dx, p.dz);
    rig.snap(model.root);
    lap.penalize(RECOVER_PENALTY);
    hud.say(`Recuperado: +${RECOVER_PENALTY} s`);
  };

  const action = (a: Action) => {
    if (a === 'pause') return setState(state === 'drive' ? 'pause' : state === 'pause' ? 'drive' : state);
    if (state !== 'drive') return;
    if (a === 'camera') {
      rig.mode = (rig.mode + 1) % CAMERAS.length;
      model.setInterior(rig.mode === 2);
      rig.snap(model.root);
      hud.say(CAMERAS[rig.mode], 1);
    } else if (a === 'recover') recover();
    else if (a === 'dig') dig.active ? dig.hit() : sim.stuck && dig.open();
    else {
      const p = Math.max(0, Math.min(2, sim.pressure + (a === 'pressUp' ? 1 : -1))) as Pressure;
      if (p === sim.pressure) return;
      if (sim.setPressure(p)) hud.say(`Pressão ${PRESSURES[p].nome.toLowerCase()}: ${PRESSURES[p].bar.toFixed(1).replace('.', ',')} bar`, 1.6);
      else hud.say('Abranda para menos de 20 km/h para mexer na pressão');
    }
  };
  const input = new Input(action);

  // toque básico
  const touch = matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('tatil', touch);
  for (const b of document.querySelectorAll<HTMLElement>('#toque button')) {
    const t = b.dataset.t as keyof typeof input.touch | undefined;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (t) {
        input.touch[t] = true;
        b.setPointerCapture(e.pointerId);
      } else action(b.dataset.a as Action);
    });
    if (t) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => (input.touch[t] = false));
  }
  $('arrancar').addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur(); // senão o espaço voltaria a carregar no botão
    setState('drive');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'drive') setState('pause');
  });

  const resize = () => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    rig.cam.aspect = innerWidth / innerHeight;
    rig.cam.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const place = (alpha: number) => {
    const a = sim.prev, b = sim.curr, r = model.root;
    r.position.set(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha, a.z + (b.z - a.z) * alpha);
    r.quaternion.copy(qa.set(a.qx, a.qy, a.qz, a.qw)).slerp(qb.set(b.qx, b.qy, b.qz, b.qw), alpha);
  };
  place(1);
  rig.snap(model.root);
  rig.cam.position.copy(model.root.position);
  ground.prime(rig.cam.position);
  scatter.update(model.root.position.x, model.root.position.z);

  const sandCol = new THREE.Color(PAL.dust), dustCol = new THREE.Color(), rockDust = new THREE.Color('#b8a48c');
  const emitDust = (dt: number) => {
    const v = sim.body.linvel();
    for (const w of sim.wheels) {
      if (!w.grounded || w.dust === 0) continue;
      const go = Math.hypot(v.x, v.z), work = Math.abs(w.slip) * 0.9 + Math.abs(w.vLat) * 0.8;
      if (go < 2 && work < 1.5) continue;
      let count = Math.min(5, (go * 1.7 + work * 7) * w.dust * dt);
      for (; Math.random() < count; count--) puff(w, v, go, work);
    }
  };
  const puff = (w: (typeof sim.wheels)[number], v: { x: number; z: number }, go: number, work: number) => {
      dustCol.copy(rockDust).lerp(sandCol, Math.min(1, w.dust + w.soft * 0.3));
      const k = 0.18 + Math.random() * 0.2, s = 1.6 + go * 0.075 + Math.random() * 1.4;
      dust.emit(
        w.contact.x + (Math.random() - 0.5) * 0.4, w.contact.y + 0.15, w.contact.z + (Math.random() - 0.5) * 0.4,
        v.x * k + (Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 1.3 + work * 0.16, v.z * k + (Math.random() - 0.5) * 1.6,
        s, 1.6 + Math.random() * 1.8, 0.42, dustCol,
      );
  };

  let acc = 0, then = performance.now(), slowFrames = 0, menuT = 0, hinted = false;
  const step = () => {
    const now = performance.now(), raw = (now - then) / 1000, dt = Math.min(raw, 0.1);
    then = now;
    const running = state === 'drive';
    if (running) {
      const drive = dig.active ? NO_INPUT : auto ? auto.drive() : input.read(dt);
      dig.update(dt);
      acc += dt;
      while (acc >= FIXED_DT) {
        acc -= FIXED_DT;
        phys.update(sim.curr.x, sim.curr.z);
        sim.step(drive);
        phys.step();
        sim.afterStep();
      }
      model.setBrake(drive.brake > 0.1 && sim.gear >= 0);
      track.nearest(sim.curr.x, sim.curr.z, near);
      const on = near.dist < Infinity;
      if (on) lastS = near.s;
      const done = lap.update(on ? near.s : NaN, dt, sim.speed > 0.8);
      if (done !== null) {
        last = done;
        const record = best === null || done < best;
        if (record) saveBest((best = done));
        hud.say(`Volta: ${formatTime(done)}${record ? ', a tua melhor' : ''}`, 5);
      }
      const hit = sim.takeImpact();
      if (hit > 1.5) {
        rig.bump(hit / 7);
        sound.thump(hit / 8);
        const p = sim.curr;
        for (let i = 0; i < hit * 2; i++)
          dust.emit(p.x + (Math.random() - 0.5) * 3, p.y - 0.2, p.z + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6, 2.4, 1.6, 0.35, sandCol);
      }
      if (hit > 8) hud.say('Aterragem violenta: isto vai partir a suspensão', 3, true);
      else if (hit > 5) hud.say('Aterragem dura');
      if (sim.stuck && !dig.active && !hinted) {
        dig.open();
        hinted = true;
      }
      if (!sim.stuck) hinted = false;
      if (sim.upsideDown > 1.5) hud.say(touch ? 'Capotaste. Toca em Recuperar' : 'Capotaste. Carrega em R para recuperar', 1);
      emitDust(dt);
      trails.update(sim);
    }
    if (state !== 'pause') dust.update(dt);
    place(acc / FIXED_DT);
    model.update(sim, dt);
    if (state === 'menu') {
      // plano fixo de três quartos, com deriva lenta
      menuT += dt;
      const a = Math.atan2(-start.dx, -start.dz) + Math.PI + 0.75 + Math.sin(menuT * 0.12) * 0.25;
      const c = model.root.position, wide = innerWidth > 900 ? 1 : 0;
      rig.cam.position.set(c.x + Math.sin(a) * 6.4, c.y + 1.25, c.z + Math.cos(a) * 6.4);
      rig.cam.lookAt(c.x + Math.cos(a) * -2.3 * wide, c.y + 0.75, c.z + Math.sin(a) * 2.3 * wide);
    } else if (running) {
      let rough = 0;
      if (sim.airTime === 0) sim.surface.forEach((w, i) => (rough += w * SURFACES[i].rough));
      rig.update(model.root, sim.body.linvel(), sim.speed, rough, dt);
    }
    ground.update(rig.cam.position, 2);
    scatter.update(rig.cam.position.x, rig.cam.position.z);
    sky.update(rig.cam.position, model.root.position);
    dust.resize(renderer.domElement.height, rig.cam.fov);
    if (state !== 'menu') {
      const info = [best !== null && `Melhor ${formatTime(best)}`, last !== null && `Última ${formatTime(last)}`].filter(Boolean).join('  ');
      hud.update(sim, lap.time, info || 'Primeira volta', dt);
      model.drawScreen(Math.round(Math.abs(sim.forwardSpeed) * 3.6), Math.round(sim.heading) % 360, sim.gear < 0 ? 'R' : String(sim.gear + 1));
    }
    sound.update(sim, !running);
    renderer.render(scene, rig.cam);

    // resolução adaptativa: baixa se os fotogramas atrasarem de forma continuada
    slowFrames = running && raw > 0.021 && raw < 0.2 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames > 90 && ratio > 0.7) {
      ratio = Math.max(0.7, ratio - 0.2);
      slowFrames = 0;
      resize();
    }
  };
  renderer.setAnimationLoop(step);
  const b = $<HTMLButtonElement>('arrancar');
  b.disabled = false;
  setState('menu');
  if (import.meta.env.DEV || params.has('auto')) Object.assign(window, { __jogo: { sim, lap, rig, renderer, terrain, ground, action, dig } });
}

boot().catch((e) => {
  console.error(e);
  $('arrancar').textContent = 'Não foi possível iniciar';
  $('m-sub').textContent = 'O jogo precisa de WebGL 2 e WebAssembly. Experimenta num browser recente.';
});
