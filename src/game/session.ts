import * as THREE from 'three';
import type { EngineSound } from '../audio/engineSound';
import { CameraRig, CAMERAS } from '../core/cameras';
import type { Action, Input } from '../core/input';
import type { Difficulty } from '../data/difficulty';
import { PRESSURES, SURFACES, type Pressure } from '../data/surfaces';
import type { VehicleSpec } from '../data/vehicles';
import { Dust } from '../fx/dust';
import { Trails } from '../fx/trails';
import { Copilot } from '../nav/copilot';
import { Navigator } from '../nav/navigator';
import { angleDiff, bearing, spokenNote } from '../nav/notes';
import { RoadbookView } from '../nav/roadbookView';
import { PENALTY, StageRun } from '../rally/stageRun';
import { LapTimer } from '../training/lap';
import { DigGame } from '../ui/dig';
import { $, formatTime, type Hud } from '../ui/hud';
import { Autopilot } from '../vehicle/autopilot';
import type { Repair } from '../vehicle/damage';
import { FIXED_DT, PhysicsWorld } from '../vehicle/physicsWorld';
import { UltimateModel } from '../vehicle/ultimateModel';
import { NO_INPUT, VehicleSim } from '../vehicle/vehicleSim';
import { stageLandmarks } from '../world/landmarks';
import type { Palette } from '../world/palette';
import { Scatter } from '../world/scatter';
import { Sky } from '../world/sky';
import { StageTerrain } from '../world/stageTerrain';
import { trainingMarkers } from '../world/stakes';
import type { Terrain } from '../world/terrain';
import { TerrainView } from '../world/terrainView';

export interface SessionOpts {
  terrain: Terrain;
  palette: Palette;
  spec: VehicleSpec;
  level: Difficulty;
  voice: boolean;
  /** Piloto automático (demonstração e testes). */
  auto?: boolean;
  startAt?: number;
  best?: number | null;
  onLap?(time: number): void;
  onFinish?(run: StageRun, sim: VehicleSim): void;
}

const TRAIN_PENALTY = 10;

/** Uma especial ou um treino em curso: simulação, desenho e regras. */
export class Session {
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  readonly sim: VehicleSim;
  readonly run: StageRun | null = null;
  readonly nav: Navigator | null = null;
  readonly copilot: Copilot;
  readonly ground: TerrainView;
  running = false;
  /** Contagem decrescente da partida (s). */
  countdown = 0;
  private readonly stage: StageTerrain | null;
  private readonly lap: LapTimer | null = null;
  private readonly phys: PhysicsWorld;
  private readonly model: UltimateModel;
  private readonly sky: Sky;
  private readonly scatter: Scatter;
  private readonly dust = new Dust();
  private readonly trails: Trails;
  private readonly dig: DigGame;
  private readonly auto: Autopilot | null;
  private readonly road: RoadbookView | null = null;
  private roadTex: THREE.CanvasTexture | null = null;
  private repair: { job: Repair; left: number } | null = null;
  private near = { dist: 0, s: 0, side: 0 };
  private lastS = 0;
  private acc = 0;
  private menuT = 0;
  private digHinted = false;
  private lostWarn = -1;
  private best: number | null;
  private last: number | null = null;
  private start: { x: number; z: number; dx: number; dz: number };
  private qa = new THREE.Quaternion();
  private qb = new THREE.Quaternion();
  private dustCol: THREE.Color;
  private rockDust = new THREE.Color('#b8a48c');
  private tint = new THREE.Color();

  static async create(o: SessionOpts, hud: Hud, sound: EngineSound, input: Input) {
    return new Session(o, hud, sound, input, await PhysicsWorld.create(o.terrain));
  }

  private constructor(private o: SessionOpts, private hud: Hud, private sound: EngineSound, private input: Input, phys: PhysicsWorld) {
    const { terrain, palette, spec } = o, track = terrain.track;
    this.phys = phys;
    this.stage = terrain instanceof StageTerrain ? terrain : null;
    this.best = o.best ?? null;
    this.sim = new VehicleSim(phys, spec);
    this.sim.damage.enabled = !!this.stage;
    this.sim.damage.severity = o.level.damage;
    const s0 = o.startAt ?? (this.stage ? 6 : -9);
    this.start = track.pointAt(s0);
    this.lastS = Math.max(0, s0);
    this.sim.place(this.start.x, this.start.z, this.start.dx, this.start.dz);

    this.sky = new Sky(this.scene, palette);
    this.ground = new TerrainView(terrain, palette);
    this.scatter = new Scatter(terrain);
    this.model = new UltimateModel(spec, this.sim.hardpointY);
    this.trails = new Trails(this.sim.wheels.length, spec.wheelWidth);
    this.rig = new CameraRig(terrain);
    this.dustCol = new THREE.Color(palette.dust);
    this.scene.add(this.sky.group, this.ground.group, this.scatter.group, this.model.root, this.dust.points, this.trails.group);
    this.scene.add(this.stage ? stageLandmarks(this.stage) : trainingMarkers(terrain));

    if (this.stage) {
      this.run = new StageRun(this.stage);
      this.nav = new Navigator(this.stage.notes);
      this.nav.setTo(this.lastS);
      this.road = new RoadbookView(track, this.nav, $<HTMLCanvasElement>('roadbook'));
      this.roadTex = new THREE.CanvasTexture(this.road.canvas);
      this.roadTex.colorSpace = THREE.SRGBColorSpace;
      this.roadTex.anisotropy = 4;
      this.model.mountRoadbook(this.roadTex);
      this.countdown = 4;
      this.road.draw(this.run.state);
    } else this.lap = new LapTimer(track.length);
    $('hud').classList.toggle('etapa', !!this.stage);
    this.copilot = new Copilot((t) => hud.caption(t), o.voice);
    this.auto = o.auto ? new Autopilot(track, this.sim, 0.92, (s) => this.stage?.safeSpeed(s) ?? Infinity) : null;
    this.dig = new DigGame(() => {
      this.sim.dugOut();
      hud.say('Livre. Arranca com suavidade.');
    });

    this.pose(1);
    this.rig.snap(this.model.root);
    this.rig.cam.position.copy(this.model.root.position);
    this.ground.prime(this.rig.cam.position);
    this.scatter.update(this.model.root.position.x, this.model.root.position.z);
  }

  /** Copiloto a bordo: todos menos a mota, e sempre no nível Fácil. */
  private get hasCopilot() {
    return !!this.stage && (this.o.level.copilot || this.o.spec.copilot);
  }

  setRunning(on: boolean) {
    this.running = on;
    if (!on) this.copilot.stop();
    this.model.setInterior(on && this.rig.mode === 2);
    $('hud').classList.toggle('interior', this.rig.mode === 2);
  }

  private pose(alpha: number) {
    const a = this.sim.prev, b = this.sim.curr, r = this.model.root;
    r.position.set(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha, a.z + (b.z - a.z) * alpha);
    r.quaternion.copy(this.qa.set(a.qx, a.qy, a.qz, a.qw)).slerp(this.qb.set(b.qx, b.qy, b.qz, b.qw), alpha);
  }

  action(a: Action) {
    const { hud, sim, nav } = this;
    if (a === 'camera') {
      this.rig.mode = (this.rig.mode + 1) % CAMERAS.length;
      this.setRunning(true);
      this.rig.snap(this.model.root);
      hud.say(CAMERAS[this.rig.mode], 1);
    } else if (a === 'recover') this.recover();
    else if (a === 'dig') {
      if (this.dig.active) this.dig.hit();
      else if (sim.stuck) this.dig.open();
    } else if (a === 'repair') this.toggleRepair();
    else if (a === 'voice') {
      this.copilot.voiceOn = !this.copilot.voiceOn;
      this.copilot.stop();
      hud.say(this.copilot.voiceOn ? 'Voz do copiloto ligada' : 'Voz desligada: ficam as legendas');
    } else if (a === 'sync' || a === 'odoMinus' || a === 'odoPlus') {
      if (!nav) return;
      if (a === 'sync') {
        const n = nav.sync();
        hud.say(`Conta-quilómetros acertado: ${(n.s / 1000).toFixed(2).replace('.', ',')}`, 1.6);
      } else nav.trim(a === 'odoPlus' ? 10 : -10);
    } else if (a === 'pressDown' || a === 'pressUp') {
      const p = Math.max(0, Math.min(2, sim.pressure + (a === 'pressUp' ? 1 : -1))) as Pressure;
      if (p === sim.pressure) return;
      if (sim.setPressure(p)) hud.say(`Pressão ${PRESSURES[p].nome.toLowerCase()}: ${PRESSURES[p].bar.toFixed(1).replace('.', ',')} bar`, 1.6);
      else hud.say('Abranda para menos de 20 km/h para mexer na pressão');
    }
  }

  private recover() {
    if (this.countdown > 0) return;
    this.dig.close();
    this.cancelRepair();
    const p = this.o.terrain.track.pointAt(this.lastS);
    this.sim.place(p.x, p.z, p.dx, p.dz);
    this.pose(1);
    this.rig.snap(this.model.root);
    const pen = this.run ? PENALTY.recover : TRAIN_PENALTY;
    this.run?.penalize('Recuperação', pen);
    this.lap?.penalize(pen);
    if (this.nav) {
      this.nav.setTo(this.lastS);
      this.nav.rewindSpeech();
    }
    this.hud.say(`De volta à pista: +${pen} s`);
  }

  private toggleRepair() {
    if (this.repair) return this.cancelRepair();
    const job = this.sim.damage.nextRepair();
    if (!job) {
      const flat = this.sim.damage.tyres.some((t) => t <= 0);
      return this.hud.say(flat ? 'Já não há suplentes: segue devagar até à chegada' : 'Nada urgente para reparar');
    }
    if (this.sim.speed > 1) return this.hud.say('Para o veículo para reparar');
    this.repair = { job, left: job.seconds };
    $('reparar').hidden = false;
    $('reparar-txt').textContent = job.label;
  }

  private cancelRepair() {
    this.repair = null;
    $('reparar').hidden = true;
  }

  private emitDust(dt: number) {
    const v = this.sim.body.linvel(), go = Math.hypot(v.x, v.z), r = Math.random;
    for (const w of this.sim.wheels) {
      if (!w.grounded || w.dust === 0) continue;
      const work = Math.abs(w.slip) * 0.9 + Math.abs(w.vLat) * 0.8;
      if (go < 2 && work < 1.5) continue;
      for (let n = Math.min(5, (go * 1.7 + work * 7) * w.dust * dt); r() < n; n--) {
        this.tint.copy(this.rockDust).lerp(this.dustCol, Math.min(1, w.dust + w.soft * 0.3));
        const k = 0.18 + r() * 0.2;
        this.dust.emit(
          w.contact.x + (r() - 0.5) * 0.4, w.contact.y + 0.15, w.contact.z + (r() - 0.5) * 0.4,
          v.x * k + (r() - 0.5) * 1.6, 0.7 + r() * 1.3 + work * 0.16, v.z * k + (r() - 0.5) * 1.6,
          1.6 + go * 0.075 + r() * 1.4, 1.6 + r() * 1.8, 0.42, this.tint,
        );
      }
    }
  }

  private simulate(dt: number) {
    const { sim, phys, hud, run, nav } = this;
    if (this.countdown > 0) {
      const was = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== was) {
        if (now > 0) hud.big(String(now));
        else hud.big('Partida', 1.1);
        this.sound.beep(now > 0 ? 520 : 880, now > 0 ? 0.12 : 0.4);
      }
    }
    const blocked = this.countdown > 0 || this.dig.active || !!this.repair;
    const drive = blocked ? { ...NO_INPUT, handbrake: !this.dig.active } : this.auto ? this.auto.drive() : this.input.read(dt);
    this.dig.update(dt);
    this.acc += dt;
    while (this.acc >= FIXED_DT) {
      this.acc -= FIXED_DT;
      phys.update(sim.curr.x, sim.curr.z);
      sim.step(drive);
      phys.step();
      sim.afterStep();
    }
    this.model.setBrake((drive.brake > 0.1 && sim.gear >= 0) || drive.handbrake);
    const track = this.o.terrain.track;
    track.nearest(sim.curr.x, sim.curr.z, this.near);
    const on = this.near.dist < Infinity;
    if (on && (!run || Math.abs(this.near.s - this.lastS) < 400)) this.lastS = this.near.s;

    if (this.lap) {
      const done = this.lap.update(on ? this.near.s : NaN, dt, sim.speed > 0.8);
      if (done !== null) {
        this.last = done;
        const record = this.best === null || done < this.best;
        if (record) {
          this.best = done;
          this.o.onLap?.(done);
        }
        hud.say(`Volta: ${formatTime(done)}${record ? ', a tua melhor' : ''}`, 5);
      }
    }
    if (run && nav && this.countdown <= 0 && !run.finished) {
      nav.advance(sim.forwardSpeed * dt);
      for (const e of run.update(sim.curr.x, sim.curr.z, sim.speed * 3.6, dt)) {
        if (e.tipo === 'waypoint') {
          hud.say(`Waypoint ${e.n} de ${e.total} validado`, 1.8);
          this.sound.beep(980, 0.14);
          if (this.o.level.autoSync) nav.setTo(this.stage!.waypoints[e.n - 1].s);
        } else if (e.tipo === 'falhado') hud.say(`Waypoint ${e.n} falhado: +${PENALTY.waypoint} s`, 3.5, true);
        else if (e.tipo === 'zona') hud.say(`${e.nome}: máximo ${e.limite} km/h`, 3);
        else if (e.tipo === 'fimZona') hud.say(e.segundos ? `Excesso de ${e.excesso} km/h: +${e.segundos} s` : 'Fim de zona', e.segundos ? 3.5 : 1.4, e.segundos > 0);
        else if (e.tipo === 'chegada') {
          this.copilot.say('Chegada! Bom trabalho.', true);
          this.o.onFinish?.(run, sim);
          return;
        }
      }
      const talk = nav.toSpeak(sim.speed);
      if (talk && this.hasCopilot) this.copilot.say(spokenNote(talk.note, talk.dist), talk.note.danger === 3);
      // o copiloto dá conta de um waypoint que ficou para trás
      const w = this.stage!.waypoints[run.next];
      if (w && this.hasCopilot && nav.odo > w.s + 130 && this.lostWarn !== run.next) {
        this.lostWarn = run.next;
        this.copilot.say(`Passámos o waypoint ${run.next + 1} sem validar. Volta atrás.`, true);
      }
    }
    if (this.repair) {
      this.repair.left -= dt;
      const { job, left } = this.repair;
      $('reparar-barra').style.width = `${100 * (1 - left / job.seconds)}%`;
      if (left <= 0) {
        job.apply();
        this.cancelRepair();
        hud.say(`${job.label}: feito`);
      }
    }
    for (const e of sim.damage.takeEvents()) hud.say(e + (e.startsWith('Furo') ? '. Para e carrega em G' : ''), 3, true);
    const hit = sim.takeImpact();
    if (hit > 1.5) {
      this.rig.bump(hit / 7);
      this.sound.thump(hit / 8);
      const p = sim.curr, r = Math.random;
      for (let i = 0; i < Math.min(hit, 12) * 2; i++)
        this.dust.emit(p.x + (r() - 0.5) * 3, p.y - 0.2, p.z + (r() - 0.5) * 4, (r() - 0.5) * 6, 1 + r() * 2, (r() - 0.5) * 6, 2.4, 1.6, 0.35, this.dustCol);
    }
    if (hit > 5 && !this.stage) hud.say(hit > 8 ? 'Aterragem violenta: numa etapa partias a suspensão' : 'Aterragem dura', 2.4, hit > 8);
    if (sim.stuck && !this.dig.active && !this.digHinted) {
      this.dig.open();
      this.digHinted = true;
    }
    if (!sim.stuck) this.digHinted = false;
    if (sim.upsideDown > 1.5) hud.say('Capotaste. Recupera com R ou com o botão', 1, true);
    this.emitDust(dt);
    this.trails.update(sim);
  }

  /** Um fotograma. `state` = 'menu' orbita o carro parado. */
  frame(dt: number, state: 'menu' | 'drive' | 'pause', height: number) {
    const { rig, model, sim, hud } = this;
    if (state === 'drive') this.simulate(dt);
    if (state !== 'pause') this.dust.update(dt);
    this.pose(this.acc / FIXED_DT);
    model.update(sim, dt);
    if (state === 'menu') {
      this.menuT += dt;
      const a = Math.atan2(-this.start.dx, -this.start.dz) + Math.PI + 0.75 + Math.sin(this.menuT * 0.12) * 0.25;
      const c = model.root.position, wide = rig.cam.aspect > 1.3 ? 1 : 0;
      rig.cam.position.set(c.x + Math.sin(a) * 6.4, c.y + 1.25, c.z + Math.cos(a) * 6.4);
      rig.cam.lookAt(c.x + Math.cos(a) * -2.3 * wide, c.y + 0.75, c.z + Math.sin(a) * 2.3 * wide);
    } else if (state === 'drive') {
      let rough = 0;
      if (sim.airTime === 0) sim.surface.forEach((w, i) => (rough += w * SURFACES[i].rough));
      rig.update(model.root, sim.body.linvel(), sim.speed, rough, dt);
    }
    this.ground.update(rig.cam.position, 2);
    this.scatter.update(rig.cam.position.x, rig.cam.position.z);
    this.sky.update(rig.cam.position, model.root.position);
    this.dust.resize(height, rig.cam.fov);
    if (state !== 'menu') {
      const info = this.run
        ? this.run.penaltyTotal ? `Penalizações +${this.run.penaltyTotal} s` : 'Sem penalizações'
        : [this.best !== null && `Melhor ${formatTime(this.best)}`, this.last !== null && `Última ${formatTime(this.last)}`].filter(Boolean).join('  ') || 'Primeira volta';
      hud.update(sim, this.run?.time ?? this.lap!.time, info, dt);
      if (this.run) {
        hud.damage(sim.damage);
        hud.limit(this.run.zone?.limit ?? null, sim.speed * 3.6);
        const w = this.stage!.waypoints[this.run.next];
        const d = w ? Math.hypot(w.x - sim.curr.x, w.z - sim.curr.z) : Infinity;
        hud.arrow(d < this.o.level.arrow ? angleDiff(bearing(w.x - sim.curr.x, w.z - sim.curr.z), sim.heading) : null, d, this.run.next + 1);
        if (this.road!.draw(this.run.state)) this.roadTex!.needsUpdate = true;
      }
      model.drawScreen(Math.round(Math.abs(sim.forwardSpeed) * 3.6), Math.round(sim.heading) % 360, sim.gear < 0 ? 'R' : String(sim.gear + 1));
    }
    this.sound.update(sim, state !== 'drive');
  }

  dispose() {
    this.copilot.stop();
    this.dig.dispose();
    this.cancelRepair();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const k of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
        (k as THREE.MeshLambertMaterial).map?.dispose();
        k.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.DirectionalLight) o.shadow.dispose();
    });
    this.roadTex?.dispose();
    this.phys.dispose();
  }
}
