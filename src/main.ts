import * as THREE from 'three';
import './ui/style.css';
import { EngineSound } from './audio/engineSound';
import { Input } from './core/input';
import { DIFFICULTIES } from './data/difficulty';
import { STAGES, targetSeconds } from './data/stages';
import { ULTIMATE } from './data/vehicles';
import { Session, type SessionOpts } from './game/session';
import { $, formatTime, Hud } from './ui/hud';
import { CHEGAGA, TRAINING_PALETTE } from './world/palette';
import { StageTerrain } from './world/stageTerrain';
import { TrainingTerrain } from './world/training';

const get = (k: string) => {
  try {
    const v = Number(localStorage.getItem(k));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
};
const put = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* sem armazenamento: o recorde dura só esta sessão */
  }
};
const TRAIN = 'rd27.treino.melhor', BEST5 = 'rd27.etapa5.melhor';

async function boot() {
  const params = new URLSearchParams(location.search);
  const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('cena'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  let ratio = Math.min(devicePixelRatio, 1.5);
  const hud = new Hud(), sound = new EngineSound(), input = new Input();
  const touch = matchMedia('(pointer: coarse)').matches;
  document.body.classList.toggle('tatil', touch);
  let session: Session | null = null, state: 'menu' | 'drive' | 'pause' = 'menu', mode: 'treino' | 'etapa' = 'etapa', busy = false;
  const S5 = STAGES.find((s) => s.id === '5')!;

  const resize = () => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    if (!session) return;
    session.rig.cam.aspect = innerWidth / innerHeight;
    session.rig.cam.updateProjectionMatrix();
  };
  addEventListener('resize', resize);

  const load = async (m: typeof mode) => {
    mode = m;
    session?.dispose();
    session = null;
    hud.reset();
    const common = { spec: ULTIMATE, level: DIFFICULTIES.normal, voice: true, auto: params.has('auto'), startAt: params.has('s') ? Number(params.get('s')) : undefined };
    const o: SessionOpts =
      m === 'treino'
        ? { ...common, terrain: new TrainingTerrain(), palette: TRAINING_PALETTE, best: get(TRAIN), onLap: (t) => put(TRAIN, t) }
        : { ...common, terrain: new StageTerrain(S5), palette: CHEGAGA, onFinish: (run) => result(run.time, run.penalties, run.total) };
    session = await Session.create(o, hud, sound, input);
    resize();
    Object.assign(window, { __jogo: { session, renderer } });
  };

  const setState = (s: typeof state) => {
    state = s;
    $('menu').hidden = s === 'drive';
    $('hud').hidden = s === 'menu';
    $('toque').hidden = !(s === 'drive' && touch);
    if (s === 'drive') sound.start();
    session?.setRunning(s === 'drive');
  };
  const paper = (html: string, on: Record<string, () => void>) => {
    $('folha').innerHTML = html;
    for (const [id, f] of Object.entries(on))
      $(id).addEventListener('click', () => {
        if (!busy) f();
      });
  };
  const begin = async (m: typeof mode) => {
    busy = true;
    if (!session || mode !== m || state !== 'menu') await load(m);
    busy = false;
    setState('drive');
  };
  const KEYS = `<table class="teclas">
    <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>Conduzir (ou setas), <kbd>Espaço</kbd> trava de mão</td></tr>
    <tr><td><kbd>F</kbd> <kbd>Z</kbd> <kbd>X</kbd></td><td>Acertar o conta-quilómetros à nota, −10 m, +10 m</td></tr>
    <tr><td><kbd>Q</kbd> <kbd>T</kbd></td><td>Pressão dos pneus (até 20 km/h)</td></tr>
    <tr><td><kbd>G</kbd> <kbd>E</kbd></td><td>Reparar parado, cavar atascado</td></tr>
    <tr><td><kbd>R</kbd></td><td>Recuperar para a pista, com penalização</td></tr>
    <tr><td><kbd>C</kbd> <kbd>V</kbd> <kbd>P</kbd></td><td>Câmara, voz do copiloto, pausa</td></tr></table>`;

  const title = () => {
    setState('menu');
    const best = get(BEST5);
    paper(
      `<h1>Rota do Deserto 27</h1><p class="sub">${S5.nome}: ${S5.percurso}. ${S5.terreno}.${best ? ` O teu melhor: ${formatTime(best)}.` : ''}</p>
      <button class="bt" id="b-etapa">Correr a etapa 5</button><button class="bt sec" id="b-treino">Treino de condução</button>${KEYS}
      <p class="dica"><mark>Lê o roadbook:</mark> quem ignora os perigos !! e !!! parte o carro.</p><p class="nota">Projeto de fãs não oficial.</p>`,
      { 'b-etapa': () => void begin('etapa'), 'b-treino': () => void begin('treino') },
    );
  };
  const pause = () => {
    setState('pause');
    paper(`<h1>Pausa</h1><button class="bt" id="b-ir">Continuar</button><button class="bt sec" id="b-sair">Sair para o menu</button>${KEYS}`, {
      'b-ir': () => setState('drive'),
      'b-sair': () => void leave(),
    });
  };
  const leave = async () => {
    busy = true;
    await load('etapa');
    busy = false;
    title();
  };
  const result = (time: number, pens: { motivo: string; segundos: number }[], total: number) => {
    const best = get(BEST5), record = !best || total < best;
    if (record) put(BEST5, total);
    setState('pause');
    $('hud').hidden = true;
    paper(
      `<h1>Etapa concluída</h1><p class="sub">Tempo-alvo: ${formatTime(targetSeconds(S5))}.${record ? ' É o teu melhor resultado.' : ` O teu melhor: ${formatTime(best!)}.`}</p>
      <table class="larga"><tr><td>Tempo na especial</td><td class="num">${formatTime(time)}</td></tr>
      ${pens.map((p) => `<tr><td>${p.motivo}</td><td class="num">+${p.segundos} s</td></tr>`).join('')}
      <tr class="soma"><td>Total</td><td class="num">${formatTime(total)}</td></tr></table>
      <button class="bt" id="b-ok">Voltar ao menu</button>`,
      { 'b-ok': () => void leave() },
    );
  };

  input.onAction = (a) => {
    if (a === 'pause') {
      if (state === 'drive') pause();
      else if (state === 'pause' && !session?.run?.finished) setState('drive');
    } else if (state === 'drive') session?.action(a);
  };
  for (const b of document.querySelectorAll<HTMLElement>('#toque button')) {
    const t = b.dataset.t as keyof typeof input.touch | undefined;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (t) {
        input.touch[t] = true;
        b.setPointerCapture(e.pointerId);
      } else input.onAction(b.dataset.a as never);
    });
    if (t) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => (input.touch[t] = false));
  }
  $('roadbook').addEventListener('pointerdown', () => input.onAction('sync'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'drive') pause();
  });

  await load('etapa');
  title();
  let then = performance.now(), slow = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), raw = (now - then) / 1000;
    then = now;
    if (!session || busy) return;
    session.frame(Math.min(raw, 0.1), state, renderer.domElement.height);
    renderer.render(session.scene, session.rig.cam);
    slow = state === 'drive' && raw > 0.021 && raw < 0.2 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 90 && ratio > 0.7) {
      ratio = Math.max(0.7, ratio - 0.2);
      slow = 0;
      resize();
    }
  });
}

boot().catch((e) => {
  console.error(e);
  $('folha').innerHTML = '<h1>Não foi possível iniciar</h1><p class="sub">O jogo precisa de WebGL 2 e WebAssembly. Experimenta num browser recente.</p>';
});
