import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { loadAssets } from './gfx/assets';
import { Pacer } from './gfx/pacer';
import { Post, QUALITIES, type Quality } from './gfx/post';
import { loadBrands } from './vehicle/skin';
import './ui/style.css';
import './ui/menus.css';
import { Sound } from './audio/sound';
import { Input } from './core/input';
import { bindTouch, panelScale } from './core/touch';
import { DIFFICULTIES } from './data/difficulty';
import { rivalsFor } from './data/rivals';
import { STAGES, type StageData } from './data/stages';
import { vehicleById, type VehicleId } from './data/vehicles';
import { Garage } from './game/garage';
import { Session, type SessionOpts } from './game/session';
import type { GhostInfo } from './rally/ghosts';
import {
  abandonTimes, finishStage, isSpecial, KIT_SIZE, newRally, nextDay, PLAYER, repairPart, rivalsToday, rowTotal, simulateRivals, startOrder, today, useKit, type CarState, type KitItem, type Rally, type Row,
} from './rally/rally';
import { Save } from './save/storage';
import { bivouacScreen, dayScreen, finalScreen, KEYS, optionsScreen, resultScreen, setupScreen, singleScreen, titleScreen } from './ui/screens';
import { $, Hud } from './ui/hud';
import { Meter } from './ui/meter';
import { nearest } from './ui/roam';
import { header, photo, stageCard, strip, vehicleCard, waiting } from './ui/showroom';
import type { Part } from './vehicle/damage';
import { stagePalette, TRAINING_PALETTE } from './world/palette';
import { StageTerrain } from './world/stageTerrain';
import { TestTrack } from './world/testTrack';
import { TrainingTerrain } from './world/training';

/** Segundos entre partidas, à escala do jogo. */
const START_GAP = 12;
type Kind = 'rali' | 'etapa' | 'treino';

function field(order: string[], rows: Row[], cat: VehicleId): SessionOpts['field'] {
  const me = order.indexOf(PLAYER), info = new Map(rivalsFor(cat).map((r) => [r.id, r])), ghosts: GhostInfo[] = [];
  order.forEach((id, i) => {
    const r = info.get(id), row = rows.find((q) => q.id === id);
    if (!r || !row || Math.abs(i - me) > 2) return;
    ghosts.push({ nome: r.nome, total: rowTotal(row), gap: (me - i) * START_GAP, stop: row.out ? 0.3 + r.nav * 0.5 : undefined, livery: { base: r.cor[0], accent: r.cor[1], trim: '#33322f', num: r.num } });
  });
  return { ghosts, opened: me, rivals: rows };
}

async function boot() {
  const params = new URLSearchParams(location.search), save = new Save(), opt = save.loadOptions();
  // WebGPU quando existe; senão o mesmo código corre em WebGL 2 (?webgl força-o)
  const renderer = new WebGPURenderer({ canvas: $<HTMLCanvasElement>('cena'), antialias: false, powerPreference: 'high-performance', forceWebGL: params.has('webgl') });
  await renderer.init();
  // placa que perde o dispositivo WebGPU: recomeça em WebGL 2, com a gravação intacta
  renderer.onDeviceLost = () => {
    if (params.has('webgl')) return;
    params.set('webgl', '');
    location.search = params.toString();
  };
  renderer.shadowMap.enabled = opt.sombras;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pacer = new Pacer(), meter = new Meter(renderer);
  meter.on = opt.medidor;
  const post = new Post(renderer, matchMedia('(pointer: coarse)').matches ? (Math.min(opt.qualidade, 1) as Quality) : opt.qualidade);
  post.motion = opt.arrasto;
  post.vivid = opt.cor;
  /** Ecrã de espera por cima de tudo. */
  const wait = (h: string, sub: string, s: StageData, tag = '') => {
    for (const id of ['m-topo', 'm-ficha', 'm-faixa']) $(id).innerHTML = '';
    $('menu').className = 'a-esperar';
    $('folha').className = 'folha';
    $('folha').innerHTML = waiting(h, sub, photo(s), tag);
  };
  wait('Rota do Deserto 27', 'Prólogo e doze etapas, do Algarve a Marraquexe.', STAGES.find((s) => s.id === '6')!);
  const brands = loadBrands(), fonts = Promise.all(['800 20px Saira', "600 20px 'Saira Semi Condensed'"].map((f) => document.fonts.load(f))).catch(() => []);
  const assets = await loadAssets(renderer, (k) => {
    const bar = document.getElementById('carga');
    if (bar) bar.style.width = `${Math.round(Math.min(1, k) * 100)}%`;
  });
  const hud = new Hud(), sound = new Sound(), input = new Input();
  sound.volume = opt.som;
  const touch = matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('tatil', touch);
  let session: Session | null = null, state: 'menu' | 'drive' | 'pause' = 'menu', busy = false;
  let kind: Kind = 'rali', rally: Rally | null = save.loadRally(), stage: StageData = STAGES.find((s) => s.id === '5')!, onDone: SessionOpts['onFinish'], place: 'circuito' | 'testes' = params.has('testes') ? 'testes' : 'circuito';

  await Promise.all([brands, fonts]);
  const garage = new Garage(renderer, assets);
  Object.assign(window, { __jogo: { session, renderer, post, pacer, garage } });
  const release = bindTouch(input);
  const resize = () => {
    const { e, m } = panelScale(innerWidth, innerHeight, touch, opt.painel), css = document.documentElement.style;
    css.setProperty('--e', e.toFixed(3));
    css.setProperty('--m', `${m.toFixed(0)}px`);
    hud.compact = touch;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * (opt.dinamica ? pacer.scale : 1));
    renderer.setSize(innerWidth, innerHeight, false);
    css.setProperty('--em', Math.min(2.2, Math.max(1, Math.min(innerWidth / 1280, innerHeight / 720))).toFixed(3));
    garage.resize(innerWidth / innerHeight);
    if (!session) return;
    session.rig.cam.aspect = innerWidth / innerHeight;
    session.rig.cam.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  const assist = () => {
    input.manual = !opt.caixa;
    input.vibrate = opt.vibracao;
    session?.setAids({ abs: opt.abs, tc: opt.tracao, esc: opt.estabilidade, auto: opt.caixa });
    session?.setDamage(opt.danos);
  };

  /** Prepara uma sessão nova; o ecrã de espera é pintado antes do trabalho pesado. */
  const load = async (more: Partial<SessionOpts> = {}, cat = opt.cat) => {
    busy = true;
    const training = kind === 'treino';
    wait(training ? 'Treino de condução' : stage.percurso, training ? 'A preparar a pista…' : stage.terreno, stage, training ? 'Treino' : stage.nome);
    $('menu').hidden = false;
    $('hud').hidden = $('toque').hidden = true;
    state = 'menu';
    await new Promise((r) => setTimeout(r, 30));
    asked++;
    garage.show(null);
    post.reset(1);
    session?.dispose();
    session = null;
    hud.reset();
    const train = kind === 'treino', level = DIFFICULTIES[rally && kind === 'rali' ? rally.level : opt.level];
    const o: SessionOpts = {
      spec: vehicleById(cat), level, voice: opt.voz, voiceVolume: opt.vozVolume, auto: params.has('auto'), startAt: params.has('s') ? Number(params.get('s')) : undefined, assets, quality: post.quality,
      terrain: train ? (place === 'testes' ? new TestTrack() : new TrainingTerrain()) : new StageTerrain(stage), palette: train ? TRAINING_PALETTE : stagePalette(stage),
      best: train ? save.best(`${place === 'testes' ? 'testes' : 'treino'}.${cat}`) : null, onLap: (t) => save.record(`${place === 'testes' ? 'testes' : 'treino'}.${cat}`, t), onFinish: (run, sim) => onDone?.(run, sim), ...more,
    };
    const noise = sound.prepare(o.spec).catch((e) => console.warn('Som por preparar', e));
    // as texturas da região só se descarregam quando a etapa as pede; se falharem, ficam as anteriores
    if (o.terrain.houses.length) await assets.useWalls().catch((e) => console.warn('Paredes por carregar', e));
    await assets.useGround(o.palette.layers).catch((e) => console.warn('Chão da região por carregar', e));
    // sem modelo joga-se com um bloco, e tenta-se outra vez na etapa seguinte
    await assets.useCar(o.spec.id).catch((e) => console.warn('Modelo por carregar', e));
    // no menu o som calcula-se por trás; antes de conduzir espera-se por ele
    if (train || more.field) await noise;
    session = await Session.create(o, hud, sound, input);
    session.attach(renderer);
    post.reset(session.exposure);
    meter.stats.reset();
    assist();
    resize();
    Object.assign(window, { __jogo: { session, renderer, post, pacer, garage } });
    busy = false;
  };

  const setState = (s: typeof state) => {
    state = s;
    release();
    $('menu').hidden = s === 'drive';
    $('hud').hidden = s === 'menu';
    document.body.classList.toggle('parado', s !== 'drive');
    $('toque').hidden = !(s === 'drive' && touch);
    if (s === 'drive') sound.start();
    session?.setRunning(s === 'drive');
  };
  /** Escreve um ecrã. Com `side`, mostra também a ficha à direita e a faixa de veículos. */
  const paper = (html: string, on: Record<string, () => void>, wide = false, side?: { name: string; card: string; strip?: string }) => {
    const f = $('folha'), keep = document.activeElement?.id, at = f.scrollTop;
    const name = side?.name ?? ({ rali: 'Rali', etapa: 'Etapa única', treino: 'Treino' } as const)[kind];
    $('menu').className = `${session ? 'na-pista' : 'na-oficina'}${side?.strip ? ' com-faixa' : ''}`;
    $('m-topo').innerHTML = header(name, kind === 'rali' || name === 'Oficina' || name === 'Opções' ? rally : null, opt.level, STAGES.filter((s) => s.gen && save.best(`${s.id}.${opt.cat}`)).length);
    $('m-ficha').innerHTML = side?.card ?? '';
    const band = $('m-faixa'), slid = band.scrollLeft;
    band.innerHTML = side?.strip ?? '';
    band.scrollLeft = slid;
    f.className = wide ? 'folha larga-f' : 'folha';
    f.innerHTML = html;
    f.scrollTop = at;
    for (const [id, fn] of Object.entries(on)) document.getElementById(id)?.addEventListener('click', () => !busy && fn());
    const back = keep && document.getElementById(keep), chosen = f.querySelector<HTMLElement>('.lista [aria-pressed="true"]');
    (back && f.contains(back) && !(back as HTMLButtonElement).disabled ? back : (chosen ?? f.querySelector<HTMLElement>('#b-ir, .bt, .op')))?.focus({ preventScroll: true });
    // a escolha em vigor fica à vista dentro da sua lista
    for (const b of [f, band].map((q) => q.querySelector('.etapas [aria-pressed="true"], .carta[aria-pressed="true"]'))) b?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  /** Botões com dados: `each('data-v', fn)`. */
  const each = (attr: string, fn: (value: string, el: HTMLElement) => void) => {
    for (const b of $('menu').querySelectorAll<HTMLElement>(`[${attr}]`)) b.addEventListener('click', () => !busy && fn(b.getAttribute(attr)!, b));
  };

  // -------------------------------------------------------------------- menus
  /** Conta os pedidos de veículo: um modelo que chegue tarde já não se mostra. */
  let asked = 0;
  /** Volta à oficina com este veículo. Larga a etapa que estiver aberta. */
  const workshop = (cat: VehicleId, dirt = 0.3) => {
    if (session) {
      session.dispose();
      session = null;
      hud.reset();
      post.reset(1);
      resize();
      Object.assign(window, { __jogo: { session, renderer, post, pacer, garage } });
    }
    const n = ++asked;
    if (garage.shown !== cat || garage.dirt !== dirt) void assets.useCar(cat).catch(() => undefined).then(() => n === asked && !session && !busy && garage.show(vehicleById(cat), dirt));
  };
  /** Troca de veículo na faixa de baixo. */
  const pick = (draw: () => void) =>
    each('data-v', (v) => {
      opt.cat = v as VehicleId;
      save.saveOptions(opt);
      draw();
      $('m-faixa').querySelector<HTMLElement>(`[data-v="${v}"]`)?.focus({ preventScroll: true });
    });
  const title = () => {
    setState('menu');
    workshop(opt.cat);
    paper(titleScreen(rally, opt.cat), {
      'b-continuar': () => void resume(), 'b-rali': () => setup('rali'), 'b-etapa': () => setup('etapa'), 'b-treino': () => setup('treino'), 'b-opcoes': () => options(title),
    }, false, { name: 'Oficina', card: vehicleCard(opt.cat), strip: strip(opt.cat, rally) });
    pick(title);
  };

  const options = (back: () => void) => {
    paper(optionsScreen(opt), { 'b-voltar': back }, true, { name: 'Opções', card: '' });
    const wire = (id: string, fn: (e: HTMLInputElement) => void) =>
      $(id).addEventListener('input', () => {
        fn($<HTMLInputElement>(id));
        save.saveOptions(opt);
        sound.volume = opt.som;
        if (session) Object.assign(session.copilot, { voiceOn: opt.voz, volume: opt.vozVolume });
      });
    wire('o-som', (e) => (opt.som = Number(e.value)));
    wire('o-voz', (e) => (opt.vozVolume = Number(e.value)));
    wire('o-vozon', (e) => (opt.voz = e.checked));
    for (const k of ['abs', 'tracao', 'estabilidade', 'caixa', 'vibracao', 'danos'] as const) 
      wire(`o-${k}`, (e) => {
        opt[k] = e.checked;
        assist();
        const all = [opt.abs, opt.tracao, opt.estabilidade, opt.caixa];
        $('o-sim').setAttribute('aria-pressed', String(!all.some(Boolean)));
        $('o-assist').setAttribute('aria-pressed', String(all.every(Boolean)));
      });
    for (const on of [true, false])
      $(on ? 'o-assist' : 'o-sim').addEventListener('click', () => {
        opt.abs = opt.tracao = opt.estabilidade = opt.caixa = on;
        save.saveOptions(opt);
        assist();
        options(back);
      });
    wire('o-qualidade', (e) => {
      post.quality = opt.qualidade = Number(e.value) as Quality;
      pacer.reset();
      meter.stats.reset();
      resize();
    });
    wire('o-dinamica', (e) => {
      opt.dinamica = e.checked;
      pacer.reset();
      resize();
    });
    wire('o-medidor', (e) => (meter.on = opt.medidor = e.checked));
    wire('o-cor', (e) => (post.vivid = opt.cor = Number(e.value)));
    wire('o-papel', (e) => $('hud').classList.toggle('papel', (opt.papel = e.checked)));
    wire('o-painel', (e) => {
      opt.painel = Number(e.value);
      resize();
    });
    wire('o-arrasto', (e) => (post.motion = opt.arrasto = e.checked));
    wire('o-sombras', (e) => {
      opt.sombras = e.checked;
      renderer.shadowMap.enabled = e.checked;
      (session?.scene ?? garage.scene).traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (m && !Array.isArray(m)) m.needsUpdate = true;
      });
    });
  };

  const setup = (k: Kind) => {
    kind = k;
    const draw = () => {
      workshop(opt.cat);
      const best = (id: string) => save.best(`${id}.${opt.cat}`);
      paper(setupScreen(k, opt.cat, opt.level, stage.id, rally, best, place), { 'b-ir': () => void go(), 'b-voltar': title }, false, {
        name: { rali: 'Novo rali', etapa: 'Etapa única', treino: 'Treino' }[k], card: k === 'etapa' ? stageCard(stage, best(stage.id)) : vehicleCard(opt.cat), strip: strip(opt.cat, rally),
      });
      pick(draw);
      each('data-s', (v) => {
        stage = STAGES.find((q) => q.id === v)!;
        redraw(`[data-s="${v}"]`);
      });
      each('data-l', (v) => {
        place = v as typeof place;
        redraw(`[data-l="${v}"]`);
      });
      each('data-d', (d) => {
        opt.level = d as typeof opt.level;
        redraw(`[data-d="${d}"]`);
      });
    };
    const redraw = (focus: string) => {
      save.saveOptions(opt);
      draw();
      $('folha').querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
    };
    const go = async () => {
      if (k === 'treino') {
        await load();
        setState('drive');
      } else if (k === 'etapa') await single();
      else {
        rally = newRally(opt.cat, opt.level, Math.floor(Math.random() * 1e9));
        save.saveRally(rally);
        await day();
      }
    };
    draw();
  };

  // ------------------------------------------------------------- etapa única
  const single = async () => {
    const s = stage, cat = opt.cat, rows = simulateRivals(s, cat, opt.level, s.gen!.seed), order = rivalsFor(cat).map((r) => r.id);
    order.splice(6, 0, PLAYER);
    onDone = (run) => {
      const me = { id: PLAYER, t: run.time, p: run.penaltyTotal }, record = save.record(`${s.id}.${cat}`, run.total);
      show(resultScreen({ stage: s, cat, time: run.time, penalties: run.penalties, rows: [...rows, me], record, best: run.total, rally: null }), {
        'b-ir': leave, 'b-repetir': () => void single(),
      });
    };
    await load({ field: field(order, rows, cat), wearSeed: s.gen!.seed });
    paper(singleScreen(s), { 'b-ir': () => setState('drive'), 'b-voltar': title }, true);
  };

  // --------------------------------------------------------------------- rali
  const show = (html: string, on: Record<string, () => void>) => {
    setState('pause');
    $('hud').hidden = true;
    paper(html, on, true);
  };

  const day = async () => {
    const r = rally!, s = today(r);
    kind = 'rali';
    if (isSpecial(s)) {
      stage = s;
      const rows = rivalsToday(r);
      onDone = (run, sim) => close({ t: run.time, p: run.penaltyTotal }, { parts: { ...sim.damage.parts }, tyres: [...sim.damage.tyres] }, run.penalties);
      await load({ field: field(startOrder(r), rows, r.cat), car: r.car, wearSeed: r.seed + r.day }, r.cat);
    } else workshop(r.cat);
    paper(dayScreen(r), {
      'b-ir': () => {
        if (isSpecial(s)) return setState('drive');
        advance();
      },
      'b-voltar': title,
    }, true);
  };

  /** Fecha a especial: classificação, gravação e bivouac. */
  const close = (me: { t: number; p: number }, car: CarState, penalties: { motivo: string; segundos: number }[], abandoned = false) => {
    const r = rally!, s = today(r);
    finishStage(r, me, car);
    save.saveRally(r);
    const total = me.t + me.p, record = !abandoned && save.record(`${s.id}.${r.cat}`, total);
    show(resultScreen({ stage: s, cat: r.cat, time: me.t, penalties, rows: r.results[r.results.length - 1].rows, record, best: total, rally: r, abandoned }), { 'b-ir': bivouac });
  };

  const advance = () => {
    nextDay(rally!);
    save.saveRally(rally!);
    if (rally!.fase === 'fim') final();
    else void day();
  };

  const bivouac = () => {
    const r = rally!, worn = Object.values(r.car.parts).reduce((a, b) => a + b, 0) / 3;
    setState('menu');
    workshop(r.cat, 0.55 + 0.4 * Math.min(1, worn));
    const again = () => {
      save.saveRally(r);
      bivouac();
    };
    paper(bivouacScreen(r), { 'b-ir': advance, 'b-voltar': leave, 'b-limpar': () => ((r.kit = []), again()) }, true);
    each('data-r', (p, b) => (repairPart(r, p as Part, Number(b.dataset.m)), again()));
    each('data-u', (k) => (useKit(r, k as KitItem), again()));
    each('data-k', (k) => {
      if (r.kit.length < KIT_SIZE) r.kit.push(k as KitItem);
      again();
    });
  };

  const final = () => {
    setState('menu');
    workshop(rally!.cat, 0.8);
    paper(finalScreen(rally!), { 'b-voltar': leave }, true);
  };

  const resume = async () => {
    kind = 'rali';
    if (rally!.fase === 'antes') return day();
    if (rally!.fase === 'fim') final();
    else bivouac();
  };

  // ------------------------------------------------------------- pausa e saída
  const pause = () => {
    setState('pause');
    const special = kind !== 'treino';
    paper(
      `<div class="duas"><div><small class="sobre">${special ? stage.nome : 'Treino'}</small><h1>Pausa</h1><button class="bt" id="b-ir">Continuar</button>${kind === 'rali' ? '<button class="bt sec" id="b-abandonar">Abandonar a especial</button>' : special ? '<button class="bt sec" id="b-repetir">Recomeçar a etapa</button>' : ''}
      <button class="bt sec" id="b-opcoes">Opções</button><button class="bt sec" id="b-sair">Sair para o menu</button>
      ${kind === 'rali' ? '<p class="linha">Se saíres, esta especial recomeça do princípio.</p>' : ''}</div><div><h2>Comandos</h2>${KEYS}</div></div>`,
      { 'b-ir': () => setState('drive'), 'b-sair': leave, 'b-opcoes': () => options(pause), 'b-abandonar': giveUp, 'b-repetir': () => void single() }, true,
    );
  };
  const giveUp = () =>
    paper('<h1>Abandonar?</h1><p class="sub">Ficas com o tempo máximo da especial e mais 300 s, mas continuas em prova. A assistência recolhe a máquina.</p><button class="bt" id="b-ir">Voltar à especial</button><button class="bt sec" id="b-sim">Abandonar a especial</button>', {
      'b-ir': () => setState('drive'),
      'b-sim': () => {
        const r = rally!, m = abandonTimes(today(r), r.cat), d = session!.sim.damage;
        close(m, { parts: { ...d.parts }, tyres: d.tyres.map((t) => Math.max(t, 0.5)) }, [{ motivo: 'Abandono da especial', segundos: m.p }], true);
      },
    });

  const leave = () => {
    rally = save.loadRally() ?? rally;
    title();
  };

  input.onAction = (a) => {
    if (a === 'pause') {
      if (state === 'drive') pause();
      else if (state === 'pause' && !session?.run?.finished && document.getElementById('b-sair')) setState('drive');
    } else if (a === 'paper') {
      opt.papel = $('hud').classList.toggle('papel');
      save.saveOptions(opt);
    } else if (state === 'drive') session?.action(a);
  };
  input.onMenu = (a) => {
    if (state === 'drive' || busy) return;
    const on = document.activeElement as HTMLElement | null;
    if (a === 'ok') return on?.click();
    if (a === 'back') return document.getElementById('b-voltar')?.click();
    const all = [...$('menu').querySelectorAll<HTMLElement>('button:not(:disabled), select, input')].filter((e) => e.offsetParent), i = all.indexOf(on!);
    const dx = a === 'left' ? -1 : a === 'right' ? 1 : 0, dy = a === 'up' ? -1 : a === 'down' ? 1 : 0;
    if (dx && on instanceof HTMLInputElement && on.type === 'range') {
      on[dx > 0 ? 'stepUp' : 'stepDown'](2);
      on.dispatchEvent(new Event('input'));
      return;
    }
    const to = i < 0 ? 0 : nearest(all.map((e) => e.getBoundingClientRect()), i, dx, dy);
    all[to]?.focus({ preventScroll: true });
    all[to]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  // setas, e Esc para voltar; as listas de escolha e os cursores ficam com as teclas deles
  $('menu').addEventListener('keydown', (e) => {
    const own = (e.target as HTMLElement).matches('select') || ((e.target as HTMLElement).matches('input[type="range"]') && /Left|Right/.test(e.code));
    if (e.code === 'Escape' && state === 'menu') input.onMenu('back');
    else if (/^Arrow/.test(e.code) && !own) {
      e.preventDefault();
      input.onMenu(e.code.slice(5).toLowerCase() as 'up');
    }
  });
  for (const b of document.querySelectorAll<HTMLElement>('#toque [data-a]'))
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.onAction(b.dataset.a as never);
    });
  for (const id of ['roadbook', 'notas']) $(id).addEventListener('pointerdown', () => input.onAction('sync'));
  $('hud').classList.toggle('papel', opt.papel);
  // a escolha segue o rato, como segue as setas: há sempre uma só linha acesa
  $('menu').addEventListener('pointerover', (e) => {
    const b = e.pointerType === 'mouse' && (e.target as HTMLElement).closest<HTMLElement>('.op, .bt');
    if (b && !(b as HTMLButtonElement).disabled) b.focus({ preventScroll: true });
  });
  // na oficina, arrastar roda o veículo
  $('cena').addEventListener('pointerdown', (e) => {
    if (session) return;
    let x = e.clientX;
    const move = (q: PointerEvent) => (garage.turn((q.clientX - x) * 0.008), (x = q.clientX)), end = () => {
      removeEventListener('pointermove', move);
      for (const n of ['pointerup', 'pointercancel']) removeEventListener(n, end);
    };
    addEventListener('pointermove', move);
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, end);
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'F3' || e.repeat) return;
    e.preventDefault();
    meter.on = opt.medidor = !opt.medidor;
    save.saveOptions(opt);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'drive') pause();
  });

  resize();
  title();
  let then = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), raw = (now - then) / 1000;
    then = now;
    if (busy) return;
    input.pollMenu(state !== 'drive');
    if (!session) {
      garage.frame(Math.min(raw, 0.1));
      garage.render(post, Math.min(raw, 0.1));
      return;
    }
    session.frame(Math.min(raw, 0.1), state, renderer.domElement.height);
    if (!session) return;
    session.render(post, Math.min(raw, 0.1));
    if (state === 'drive') meter.tick(raw, opt.dinamica ? pacer.scale : 1, QUALITIES[post.quality]);
    // se a placa não chega aos 60 fps, baixa primeiro a resolução e só depois a qualidade
    const todo = state === 'drive' && opt.dinamica ? pacer.tick(raw) : null;
    if (todo === 'qualidade' && post.quality > 0) {
      post.quality--;
      pacer.reset();
      hud.say('Qualidade gráfica reduzida para manter a fluidez', 2.4);
    }
    if (todo) resize();
  });
}

boot().catch((e) => {
  console.error(e);
  $('folha').innerHTML = '<h1>Não foi possível iniciar</h1><p class="sub">O jogo precisa de WebGPU ou WebGL 2, e de WebAssembly. Experimenta num browser recente.</p>';
});
