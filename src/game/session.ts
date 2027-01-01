import * as THREE from 'three';
import type { Sound } from '../audio/sound';
import { CameraRig, CAMERAS } from '../core/cameras';
import type { Action, Input } from '../core/input';
import type { Difficulty } from '../data/difficulty';
import { rivalsFor } from '../data/rivals';
import { PRESSURES, S, SURFACES, type Pressure } from '../data/surfaces';
import type { VehicleSpec } from '../data/vehicles';
import { Debris } from '../fx/debris';
import { Dust, PEBBLE } from '../fx/dust';
import { Trails } from '../fx/trails';
import type { Post } from '../gfx/post';
import { Copilot } from '../nav/copilot';
import { Navigator } from '../nav/navigator';
import { angleDiff, bearing, spokenNote } from '../nav/notes';
import { RoadbookView } from '../nav/roadbookView';
import { earlierTracks, Ghost, PaceProfile, type GhostInfo } from '../rally/ghosts';
import type { CarState, Row } from '../rally/rally';
import { PENALTY, StageRun } from '../rally/stageRun';
import { LapTimer } from '../training/lap';
import { DigGame } from '../ui/dig';
import { $, formatTime, type Hud } from '../ui/hud';
import { NoteTiles } from '../ui/noteTiles';
import { Telemetry } from '../ui/telemetry';
import { Autopilot } from '../vehicle/autopilot';
import type { Repair } from '../vehicle/damage';
import { PhysicsWorld } from '../vehicle/physicsWorld';
import { playerLivery, type VehicleView } from '../vehicle/livery';
import { makeModel } from '../vehicle/models';
import { CarSim, createSim, type BikeSim, type Sim } from '../physics';
import { gearLabel } from '../physics/sim';
import { restartAt } from '../rally/restart';
import { feel } from '../core/feel';
import type { Aids } from '../physics/aids';
import { FixedClock, STEP } from '../physics/clock';
import { NO_INPUT, type DriveInput } from '../physics/types';
import { stageLandmarks } from '../world/landmarks';
import type { Palette } from '../world/palette';
import { Meadow } from '../world/meadow';
import { Scatter } from '../world/scatter';
import { sunDir } from '../world/terrainMaterial';
import { Sky } from '../world/sky';
import type { Assets } from '../gfx/assets';
import type { WebGPURenderer } from 'three/webgpu';
import { SEA, StageTerrain } from '../world/stageTerrain';
import { stationBoards, trainingMarkers } from '../world/stakes';
import { TestTrack } from '../world/testTrack';
import type { Terrain } from '../world/terrain';
import { TerrainView } from '../world/terrainView';
import { Water } from '../world/water';
import { clamp, smoothstep } from '../core/math';
import { makeRng } from '../core/rng';

export interface SessionOpts {
  terrain: Terrain;
  palette: Palette;
  spec: VehicleSpec;
  level: Difficulty;
  voice: boolean;
  voiceVolume?: number;
  /** Estado mecânico à partida. */
  car?: CarState;
  /** Semente do desgaste dos pneus. */
  wearSeed?: number;
  /** Adversários: os que se veem, quantos já passaram e os tempos para os parciais. */
  field?: { ghosts: GhostInfo[]; opened: number; rivals: Row[] };
  /** Piloto automático (demonstração e testes). */
  auto?: boolean;
  startAt?: number;
  /** Resolução do mapa de sombras. */
  assets: Assets;
  /** Qualidade gráfica com que os materiais são construídos. */
  quality: number;
  best?: number | null;
  onLap?(time: number): void;
  onFinish?(run: StageRun, sim: Sim): void;
}

const TRAIN_PENALTY = 10;

/** Uma especial ou um treino em curso: simulação, desenho e regras. */
export class Session {
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  readonly sim: Sim;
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
  private readonly model: VehicleView;
  private readonly ghosts: Ghost[] = [];
  private readonly pace: PaceProfile | null = null;
  private readonly water: Water | null = null;
  /** Intensidade da tempestade de areia, 0 a 1. */
  private storm = 0;
  private stormWarned = false;
  /** Queda de mota: segundos até o piloto voltar a montar. */
  private fallen = 0;
  /** Segundos a escorregar depois de cair. */
  private down = 0;
  private sinceFall = 99;
  private halted = 0;
  private readonly sky: Sky;
  private readonly scatter: Scatter;
  private readonly meadow: Meadow;
  private tiles: NoteTiles | null = null;
  /** Nome e número de cada adversário, para a classificação no ecrã. */
  private names = new Map<string, { nome: string; num: number }>();
  private rankAt = 0;
  private readonly spot = new THREE.Vector3();
  /** Primeiro fotograma: o prado semeia-se todo de uma vez. */
  private fresh = true;
  private readonly dust: Dust;
  private debris: Debris;
  private readonly trails: Trails;
  private readonly dig: DigGame;
  private readonly auto: Autopilot | null;
  private readonly road: RoadbookView | null = null;
  private roadTex: THREE.CanvasTexture | null = null;
  private repair: { job: Repair; left: number } | null = null;
  private near = { dist: 0, s: 0, side: 0 };
  private lastS = 0;
  private readonly clock = new FixedClock();
  private telemetry: Telemetry | null = null;
  private lastDrive: DriveInput = NO_INPUT;
  private menuT = 0;
  private digHinted = false;
  private lostWarn = -1;
  private best: number | null;
  private last: number | null = null;
  private start: { x: number; z: number; dx: number; dz: number };
  private qa = new THREE.Quaternion();
  private qb = new THREE.Quaternion();
  private dustCol: THREE.Color;
  /** Segundos quase parado: é quando recuperar pode fazer falta. */
  private idle = 0;
  private smoke = new THREE.Color();
  private smokeAt = new THREE.Vector3();
  /** Pedrinhas e o pó que sai da pedra, na cor da pedra da região. */
  private pebble = new THREE.Color();
  private rockDust = new THREE.Color();
  private tint = new THREE.Color();
  private heavyTint = new THREE.Color();
  private spray = new THREE.Color('#e4eeee');

  static async create(o: SessionOpts, hud: Hud, sound: Sound, input: Input) {
    return new Session(o, hud, sound, input, await PhysicsWorld.create(o.terrain));
  }

  private constructor(private o: SessionOpts, private hud: Hud, private sound: Sound, private input: Input, phys: PhysicsWorld) {
    const { terrain, palette, spec } = o, track = terrain.track;
    this.phys = phys;
    this.stage = terrain instanceof StageTerrain ? terrain : null;
    this.best = o.best ?? null;
    this.sim = createSim(phys, spec);
    this.sim.damage.enabled = !!this.stage;
    this.sim.damage.severity = o.level.damage;
    if (o.car) {
      Object.assign(this.sim.damage.parts, o.car.parts);
      o.car.tyres.forEach((t, i) => (this.sim.damage.tyres[i] = t));
    }
    if (o.wearSeed !== undefined) this.sim.damage.shuffleWear(makeRng(o.wearSeed));
    const s0 = o.startAt ?? (this.stage ? 6 : -9);
    this.start = track.pointAt(s0);
    this.lastS = Math.max(0, s0);
    this.sim.place(this.start.x, this.start.z, this.start.dx, this.start.dz);

    this.sky = new Sky(this.scene, palette, o.quality);
    this.ground = new TerrainView(terrain, palette, o.assets, o.quality, this.stage?.sea ? SEA : undefined);
    this.scatter = new Scatter(terrain, palette, o.assets, o.quality);
    this.scatter.uSun.value.copy(this.sky.dir);
    sunDir.value.copy(this.sky.dir);
    this.scatter.uBack.value = this.sky.sun.intensity * 0.09;
    this.meadow = new Meadow(terrain, palette, o.quality, this.sky.dir, this.sky.sun.intensity * 0.075);
    this.dust = new Dust(o.assets.dust, o.quality > 0, o.quality > 1);
    this.model = makeModel(spec, this.sim.hardpointY, playerLivery(spec.id), o.assets);
    this.debris = new Debris(this.scene, (x, z) => terrain.height(x, z));
    if (this.model.panels) this.model.panels.onShed = (g) => (this.sound.thump(0.3), this.debris.add(g, this.sim.body.linvel()));
    this.trails = new Trails(spec.bike ? 2 : 4, spec.wheelWidth);
    this.rig = new CameraRig(terrain, spec.camera);
    this.dustCol = new THREE.Color(palette.dust);
    this.pebble.set(palette.stone).lerp(this.dustCol, 0.25);
    this.rockDust.set(palette.stone).lerp(this.dustCol, 0.55);
    this.model.dirtColor.value.set(palette.dust).multiplyScalar(0.82);
    this.ground.uCloud.value = palette.clouds;
    this.scene.add(this.sky.group, this.ground.group, this.scatter.group, this.meadow.group, this.model.root, this.dust.points, this.trails.group);
    this.scene.add(this.stage ? stageLandmarks(this.stage, o.assets) : terrain instanceof TestTrack ? stationBoards(terrain) : trainingMarkers(terrain));

    if (this.stage) {
      this.water = new Water(this.stage);
      this.scene.add(this.water.group);
      if (o.field) {
        const pace = (this.pace = new PaceProfile(this.stage));
        for (const r of rivalsFor(spec.id)) this.names.set(r.id, r);
        const old = earlierTracks(this.stage, o.field.opened, spec);
        if (old) this.scene.add(old);
        o.field.ghosts.forEach((g, i) => {
          const h = new Ghost(g, spec, pace, phys, i % 2 ? 1.2 : -1.1, o.assets);
          // parados ao lado na partida: a sombra da carroçaria e das rodas chega, a de cada peça do interior não se vê
          h.model.root.traverse((m) => {
            if (!m.userData.chapa && !m.userData.roda) m.castShadow = false;
          });
          this.ghosts.push(h);
          this.scene.add(h.model.root);
        });
      }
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
      this.tiles = new NoteTiles($<HTMLCanvasElement>('notas'), track, this.nav);
    } else this.lap = new LapTimer(track.length);
    $('hud').classList.toggle('etapa', !!this.stage);
    hud.stage(this.stage ? { titulo: 'Rota do Deserto 27', etapa: this.stage.stage.nome, length: track.length, waypoints: this.stage.waypoints.map((w) => w.s) } : null);
    $('hud').classList.toggle('mota', !!spec.bike);
    this.copilot = new Copilot((t) => hud.caption(t), o.voice, o.voiceVolume);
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

  setAids(a: Aids) {
    if (this.sim instanceof CarSim) this.sim.aids = { ...a };
  }

  /** Liga ou desliga os danos, também a meio de uma etapa. */
  setDamage(on: boolean) {
    this.sim.damage.off = !on;
    if (!on) this.cancelRepair();
  }

  private toggleTelemetry() {
    if (this.telemetry) {
      this.telemetry.dispose();
      this.telemetry = null;
    } else if (this.sim instanceof CarSim) this.telemetry = new Telemetry(this.sim, this.o.terrain instanceof TestTrack ? (x, z, dx, dz) => this.jump(x, z, dx, dz) : null);
    else this.hud.say('A telemetria só existe no Ultimate, por enquanto');
  }

  /** Leva o carro para outra zona da pista de testes. */
  private jump(x: number, z: number, dx: number, dz: number) {
    this.sim.place(x, z, dx, dz);
    this.pose(1);
    this.rig.snap(this.model.root);
  }

  action(a: Action) {
    const { hud, sim, nav } = this;
    if (a === 'camera') {
      this.rig.mode = (this.rig.mode + 1) % CAMERAS.length;
      this.setRunning(true);
      this.rig.snap(this.model.root);
      hud.say(CAMERAS[this.rig.mode], 1);
    } else if (a === 'telemetry') this.toggleTelemetry();
    else if (a === 'recover') this.recover();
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
    if (this.countdown > 0 || this.fallen > 0) return;
    this.dig.close();
    this.cancelRepair();
    const p = this.o.terrain.track.pointAt(restartAt(this.o.terrain, this.lastS));
    this.sim.place(p.x, p.z, p.dx, p.dz);
    this.pose(1);
    this.rig.snap(this.model.root);
    const pen = !this.run ? TRAIN_PENALTY : this.o.spec.bike ? PENALTY.recoverBike : PENALTY.recover;
    this.run?.penalize('Recuperação', pen);
    this.lap?.penalize(pen);
    if (this.nav) {
      this.nav.setTo(this.lastS);
      this.nav.rewindSpeech();
    }
    this.hud.say(`De volta à pista: +${pen} s`);
  }

  /** Reflexos da região; só depois de haver placa gráfica. */
  attach(renderer: WebGPURenderer) {
    this.sky.bakeEnvironment(renderer, this.scene);
  }

  get exposure() {
    return this.sky.exposure;
  }

  render(post: Post, dt: number) {
    post.light = this.o.palette.light ?? 1;
    post.uWarm.value = this.o.palette.warm ?? 1;
    post.render(this.scene, this.rig.cam, dt, this.running && this.rig.mode === 2);
  }

  /** Chão próximo, vento, nuvens e sujidade do carro. */
  private decorate(dt: number) {
    const { sim, model } = this, at = model.root.position;
    this.ground.uT.value += dt;
    this.sky.uT.value = this.scatter.uT.value = this.meadow.uT.value = this.ground.uT.value;
    this.ground.near.follow(at.x, at.z);
    if (sim.airTime > 0 || !this.running) return;
    const wet = sim.surface[S.agua];
    let dust = 0;
    for (const w of sim.wheels) dust += w.dust / 4;
    const d = model.dirt;
    d.value = Math.max(0.18, Math.min(1, d.value + sim.speed * dt * (dust / 4200 - (wet > 0.4 ? 0.03 : 0))));
  }

  private get mustStop() {
    const d = this.sim.damage;
    return !!d.nextRepair() && (!!d.broken || (d.spares > 0 && d.tyres.some((t) => t <= 0)));
  }

  /** Em demonstração, o piloto automático também cava, repara e recupera. */
  private assist(dt: number) {
    const { sim } = this;
    if (this.dig.active) return this.dig.hit();
    if (this.countdown > 0 || this.repair || this.fallen > 0 || this.down > 0) return;
    this.halted = sim.speed < 1 || this.near.dist > 60 ? this.halted + dt : 0;
    if (this.halted > 6) {
      this.halted = 0;
      this.recover();
    } else if (this.mustStop && sim.speed < 1) this.toggleRepair();
  }

  /** Queda da mota: perde-se tempo e a máquina sofre. */
  private fall() {
    const { sim } = this, c = sim.curr, a = (sim.heading * Math.PI) / 180, k = this.stage ? 0.04 * this.o.level.damage : 0;
    // quem volta a cair logo a seguir leva a mota para a pista
    if (this.sinceFall < 8) {
      const p = this.o.terrain.track.pointAt(restartAt(this.o.terrain, this.lastS));
      sim.place(p.x, p.z, p.dx, p.dz);
    } else sim.place(c.x, c.z, Math.sin(a), -Math.cos(a));
    this.sinceFall = 0;
    if (!sim.damage.off) for (const p of ['direcao', 'suspensao'] as const) sim.damage.parts[p] = Math.min(1, sim.damage.parts[p] + k);
    this.fallen = 7;
    this.cancelRepair();
    this.hud.say('Queda! Levantas a mota: 7 segundos perdidos', 5, true);
  }

  private updateWeather(dt: number) {
    const w = this.stage?.stage.gen?.tempestade;
    if (!w) return;
    const f = this.lastS / this.stage!.track.length, e = 0.05;
    const goal = smoothstep(w[0], w[0] + e, f) * (1 - smoothstep(w[1] - e, w[1], f));
    this.storm += (goal - this.storm) * Math.min(1, dt * 0.5);
    if (goal > 0.05 && !this.stormWarned) {
      this.stormWarned = true;
      this.hud.say('Tempestade de areia: segue o CAP e o conta-quilómetros', 4, true);
    }
    this.sky.setStorm(this.storm);
    if (this.storm < 0.05) return;
    const r = Math.random, c = this.rig.cam.position;
    for (let n = this.storm * 55 * dt; r() < n; n--)
      this.dust.emit(c.x + (r() - 0.7) * 46, c.y + (r() - 0.35) * 7, c.z + (r() - 0.5) * 46, 17 + r() * 8, r() - 0.5, 5, 6 + r() * 5, 1.5, 0.22 * this.storm, this.dustCol);
  }

  private updateRivals(dt: number) {
    if (!this.ghosts.length || !this.run) return;
    const ps = this.near.dist < 60 ? this.near.s : NaN, at = this.model.root.position;
    const t = this.countdown > 0 ? 0 : this.run.time;
    for (const g of this.ghosts) {
      g.update(t, dt, ps, this.near.side, at, this.dust, this.dustCol);
      const d = ps - g.s;
      if (!g.model.root.visible || Math.abs(d) < 6 || Number.isNaN(d)) continue;
      const behind = d > 0;
      if (g.behind !== null && behind !== g.behind && Math.abs(d) < 80) this.hud.say(behind ? `Passaste ${g.info.nome}` : `${g.info.nome} passou por ti`, 2.4);
      g.behind = behind;
    }
  }

  /** Classificação ao ritmo atual: quem vai logo à frente, tu e quem vem logo atrás. */
  private showRank() {
    const f = this.o.field, run = this.run;
    if (!f || !this.pace || !run) return;
    const k = this.pace.frac(Math.max(0, this.near.s)), all = f.rivals.filter((r) => !r.out).map((r) => ({ t: r.t * k, me: false, ...this.names.get(r.id)! }));
    all.push({ t: run.total, me: true, nome: 'Tu', num: playerLivery(this.o.spec.id).num });
    all.sort((a, b) => a.t - b.t);
    const i = all.findIndex((r) => r.me), from = Math.max(0, Math.min(all.length - 3, i - 1));
    this.hud.rank(all.slice(from, from + 3).map((r, q) => ({ pos: from + q + 1, nome: r.nome, num: r.num, me: r.me })));
  }

  /** Classificação virtual num ponto do percurso. */
  private split(s: number): string {
    const f = this.o.field;
    if (!f || !this.pace) return '';
    const k = this.pace.frac(s), mine = this.run!.total, times = f.rivals.filter((r) => !r.out).map((r) => r.t * k).sort((a, b) => a - b);
    const pos = times.filter((t) => t < mine).length + 1, gap = mine - times[0];
    return `. ${pos}.º, ${gap < 0 ? '−' : '+'}${formatTime(Math.abs(gap))}`;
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
    // motor castigado: primeiro vapor branco, depois fumo escuro, a sair pela frente do capô
    const hot = this.sim.damage.off ? 0 : this.sim.damage.parts.motor - 0.5;
    if (hot > 0) {
      const { front, half } = this.o.spec.body;
      for (let n = (5 + hot * 50) * dt; r() < n; n--) {
        const at = this.smokeAt.set((r() - 0.5) * half, 0.75, front * (0.55 + r() * 0.3)).applyMatrix4(this.model.root.matrixWorld);
        this.smoke.setScalar(0.62 - hot * 0.95 * (0.6 + r() * 0.4));
        this.dust.emit(at.x, at.y, at.z, v.x * 0.75 + (r() - 0.5) * 0.6, 1.2 + r(), v.z * 0.75 + (r() - 0.5) * 0.6, 0.9 + r() * 1.5, 1 + r() * 1.4, 0.16 + hot * 0.4, this.smoke);
      }
    }
    const thick = [0.65, 0.85, 1][this.o.quality];
    for (const w of this.sim.wheels) {
      if (!w.grounded) continue;
      if (w.w[S.agua] > 0.4 && go > 2)
        for (let n = Math.min(3, go * 2 * dt); r() < n; n--)
          this.dust.emit(w.contact.x, w.contact.y + 0.2, w.contact.z, v.x * 0.4 + (r() - 0.5) * 5, 2 + go * 0.12 * r(), v.z * 0.4 + (r() - 0.5) * 5, 0.9 + r() * 0.8, 0.7, 0.6, this.spray);
      if (w.dust === 0) continue;
      const work = Math.abs(w.slip) * 0.9 + Math.abs(w.vLat) * 0.8;
      if (go < 2 && work < 1.5) continue;
      // pedrinhas projetadas em piso duro
      const loose = w.w[S.gravilha] + w.w[S.pedra] * 0.7;
      for (let n = Math.min(6, (go * 1.1 + work * 11) * loose * dt); r() < n; n--)
        this.dust.emit(w.contact.x, w.contact.y + 0.08, w.contact.z, v.x * (0.1 + r() * 0.5) + (r() - 0.5) * 4, 1.2 + r() * (1.8 + go * 0.1 + work * 0.2), v.z * (0.1 + r() * 0.5) + (r() - 0.5) * 4, 0.01 + r() * r() * 0.04, 0.5 + r() * 0.5, PEBBLE, this.pebble);
      this.tint.copy(this.rockDust).lerp(this.dustCol, Math.min(1, w.dust + w.soft * 0.3));
      const c = w.contact, d = Math.max(go, 1), ux = v.x / d, uz = v.z / d;
      // areia projetada: cortina densa que sai da roda e cai em poucos metros
      const curtain = Math.min(1, w.soft * 1.2 + loose * 0.35 + 0.1);
      for (let n = Math.min(5, (go * 1.5 + work * 9) * curtain * dt); r() < n; n--) {
        const out = (r() - 0.5) * (2.2 + go * 0.1), k = r() * 0.3;
        this.heavyTint.copy(this.tint).multiplyScalar(0.72 + r() * 0.2);
        this.dust.emit(c.x + (r() - 0.5) * 0.3, c.y + 0.06, c.z + (r() - 0.5) * 0.3, v.x * k - uz * out, 1.1 + r() * (1.4 + go * 0.09 + work * 0.35), v.z * k + ux * out, 0.45 + r() * (0.5 + go * 0.022), 0.4 + r() * 0.55, 0.42 + 0.34 * curtain, this.heavyTint, 0.8);
      }
      // pó fino: alarga, apanha o sol e fica a pairar com o vento
      for (let n = Math.min(5, (go * 1.15 + work * 4) * w.dust * thick * dt); r() < n; n--) {
        const k = 0.04 + r() * 0.2;
        this.dust.emit(c.x + (r() - 0.5) * 0.5, c.y + 0.25, c.z + (r() - 0.5) * 0.5, v.x * k + (r() - 0.5) * 1.8, 0.5 + r() * 1.5 + work * 0.14, v.z * k + (r() - 0.5) * 1.8, 1.4 + go * 0.095 + r() * 2.6, 2.6 + r() * 4.6, 0.27 + 0.18 * r(), this.tint);
      }
    }
  }

  simulate(dt: number) {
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
    this.fallen = Math.max(0, this.fallen - dt);
    if (this.fallen === 0) this.sinceFall += dt;
    const blocked = this.fallen > 0 || this.countdown > 0 || this.dig.active || !!this.repair;
    // lido a cada passo da física: o resultado não depende da taxa de fotogramas
    const read = (): DriveInput => blocked ? { ...NO_INPUT, handbrake: !this.dig.active } : this.auto ? (this.mustStop ? { ...NO_INPUT, brake: this.sim.speed > 0.8 ? 1 : 0, handbrake: this.sim.speed <= 0.8 } : this.auto.drive()) : this.input.read(STEP);
    let drive: DriveInput = this.lastDrive;
    this.dig.update(dt);
    if (this.auto) this.assist(dt);
    this.clock.advance(dt, () => {
      drive = read();
      phys.update(sim.curr.x, sim.curr.z);
      sim.step(drive);
      phys.step();
      sim.afterStep();
    });
    this.lastDrive = drive;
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
          hud.say(`Waypoint ${e.n} de ${e.total}${this.split(this.stage!.waypoints[e.n - 1].s)}`, 2.4);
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
    const [grave, fino] = feel(sim);
    this.input.rumble(Math.min(1, hit / 7) + grave, fino);
    if (hit > 5 && !this.stage) hud.say(hit > 8 ? 'Aterragem violenta: numa etapa partias a suspensão' : 'Aterragem dura', 2.4, hit > 8);
    if (sim.stuck && !this.dig.active && !this.digHinted) {
      this.dig.open();
      this.digHinted = true;
    }
    if (!sim.stuck) this.digHinted = false;
    if (this.o.spec.bike) {
      // a mota escorrega até parar; só depois o piloto a levanta
      this.down = (sim as BikeSim).fallen ? this.down + dt : 0;
      if (this.fallen <= 0 && this.down > 0.5 && (sim.speed < 1.2 || this.down > 2.5)) this.fall();
    } else if (sim.upsideDown > 1.5) hud.say('Capotaste. Recupera com R ou com o botão', 1, true);
    this.emitDust(dt);
    this.updateRivals(dt);
    this.updateWeather(dt);
    this.trails.update(sim);
    this.ground.near.press(sim);
  }

  /** Um fotograma. `state` = 'menu' orbita o carro parado. */
  frame(dt: number, state: 'menu' | 'drive' | 'pause', height: number) {
    const { rig, model, sim, hud } = this;
    if (state === 'drive') this.simulate(dt);
    if (state !== 'pause') {
      this.dust.update(dt);
      this.debris.update(dt);
    }
    this.pose(this.clock.alpha);
    model.update(sim, dt);
    if (state === 'menu') {
      this.menuT += dt;
      const a = Math.atan2(-this.start.dx, -this.start.dz) + Math.PI + 0.75 + Math.sin(this.menuT * 0.12) * 0.25;
      const c = model.root.position, tall = rig.cam.aspect < 1, far = this.o.spec.camera.dist * (tall ? 1.7 : 1.16);
      rig.cam.position.set(c.x + Math.sin(a) * far, c.y + 1.25, c.z + Math.cos(a) * far);
      rig.cam.lookAt(c.x, c.y + (tall ? -0.6 : 0.7), c.z);
    } else if (state === 'drive') {
      let rough = 0;
      if (sim.airTime === 0) sim.surface.forEach((w, i) => (rough += w * SURFACES[i].rough));
      rig.update(model.root, sim.body.linvel(), sim.speed, rough, dt, sim.lean);
    }
    this.decorate(state === 'pause' ? 0 : dt);
    this.water?.update(dt);
    if (this.stage?.sea) this.sky.setMist(this.stage.coast(rig.cam.position.x, rig.cam.position.z));
    this.ground.update(rig.cam.position, 2);
    this.scatter.update(rig.cam.position.x, rig.cam.position.z, rig.cam);
    this.meadow.update(rig.cam, this.fresh);
    this.fresh = false;
    for (const g of this.ghosts) g.model.lod(g.model.root.position.distanceTo(rig.cam.position));
    this.sky.update(rig.cam.position, model.root.position);
    rig.cam.updateMatrixWorld();
    this.dust.aim(height, rig.cam, this.sky.dir, this.sky.sunColor, this.sky.sun.intensity, this.sky.ambient);
    this.sky.lens();
    this.dust.uClear.value = state === 'drive' && rig.mode === 0 ? rig.dist + 3.5 : 3;
    if (state !== 'menu') {
      const info = this.run
        ? ''
        : [this.best !== null && `Melhor ${formatTime(this.best)}`, this.last !== null && `Última ${formatTime(this.last)}`].filter(Boolean).join('  ') || 'Primeira volta';
      const kmh = sim.speed * 3.6;
      this.idle = this.countdown <= 0 && kmh < 8 ? this.idle + dt : 0;
      hud.offer({ pneus: kmh < 20, reparar: kmh < 8 && !!sim.damage.nextRepair(), recuperar: this.idle > 2 || (this.countdown <= 0 && this.near.dist > 25) });
      hud.update(sim, this.run?.time ?? this.lap!.time, info, dt);
      if (this.run) {
        hud.damage(sim.damage);
        hud.limit(this.run.zone?.limit ?? null, sim.speed * 3.6);
        const nav = this.nav!, w = this.stage!.waypoints[this.run.next], prev = nav.notes[Math.max(0, nav.index - 1)];
        hud.nav({ toNext: nav.toNext, odo: nav.odo, part: nav.odo - prev.s, s: this.near.s, next: this.run.state.filter((q) => q === 'validado').length, total: this.run.state.length, penalty: this.run.penaltyTotal, state: this.run.state });
        this.tiles!.draw();
        if ((this.rankAt -= dt) <= 0) {
          this.rankAt = 1;
          this.showRank();
        }
        const d = w ? Math.hypot(w.x - sim.curr.x, w.z - sim.curr.z) : Infinity;
        const shown = d < this.o.level.arrow;
        hud.arrow(shown ? angleDiff(bearing(w.x - sim.curr.x, w.z - sim.curr.z), sim.heading) : null);
        // a baliza assenta no chão do waypoint e fica à vista mesmo atrás de uma crista
        if (shown) this.spot.set(w.x, this.o.terrain.height(w.x, w.z), w.z).project(rig.cam);
        hud.beacon(shown && this.spot.z < 1 && Math.abs(this.spot.x) < 0.96 ? hud.clear((this.spot.x * 0.5 + 0.5) * innerWidth, clamp(0.5 - this.spot.y * 0.5, 0.3, 0.8) * innerHeight) : null, d, this.run.next + 1);
        if (this.road!.draw(this.run.state)) this.roadTex!.needsUpdate = true;
      }
      model.drawScreen(Math.round(Math.abs(sim.forwardSpeed) * 3.6), Math.round(sim.heading) % 360, gearLabel(sim));
    }
    this.telemetry?.update(dt);
    this.sound.update(sim, state !== 'drive', this.storm, rig.mode);
  }

  dispose() {
    this.telemetry?.dispose();
    this.copilot.stop();
    this.dig.dispose();
    this.cancelRepair();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const k of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
        (k as THREE.MeshStandardMaterial).map?.dispose();
        k.dispose();
      }
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.DirectionalLight) o.shadow.dispose();
    });
    this.roadTex?.dispose();
    this.dust.dispose();
    this.ground.dispose();
    this.sky.dispose();
    this.phys.dispose();
  }
}
