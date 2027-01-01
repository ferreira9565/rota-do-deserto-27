import type { WebGPURenderer } from 'three/webgpu';

const BIN = 0.5, BINS = 500;

/** Contas do medidor: imagens por segundo agora, em média e no 1 % mais lento. */
export class FrameStats {
  private bins = new Uint32Array(BINS);
  private n = 0;
  private sum = 0;
  private recent: number[] = [];
  private span = 0;

  add(dt: number) {
    // mudar de janela ou carregar a etapa não é falta de placa
    if (dt <= 0 || dt > 1) return;
    this.n++;
    this.sum += dt;
    this.bins[Math.min(BINS - 1, Math.floor((dt * 1000) / BIN))]++;
    this.recent.push(dt);
    this.span += dt;
    while (this.span > 1 && this.recent.length > 1) this.span -= this.recent.shift()!;
  }
  get seconds() {
    return this.sum;
  }
  get now() {
    return this.span ? this.recent.length / this.span : 0;
  }
  get mean() {
    return this.sum ? this.n / this.sum : 0;
  }
  /** Ritmo que só 1 % das imagens não cumpre: é aqui que se veem os solavancos. */
  get low() {
    let left = Math.max(1, Math.ceil(this.n * 0.01));
    for (let i = BINS - 1; i >= 0; i--) if ((left -= this.bins[i]) <= 0 && this.bins[i]) return 1000 / ((i + 0.5) * BIN);
    return 0;
  }
  reset() {
    this.bins.fill(0);
    this.n = this.sum = this.span = 0;
    this.recent.length = 0;
  }
}

/** Nome da placa, quando o browser o diz. */
function card(r: WebGPURenderer): string {
  const b = r.backend as unknown as { isWebGPUBackend?: boolean; gl?: WebGL2RenderingContext; device?: { adapterInfo?: { vendor?: string; architecture?: string; description?: string } } };
  if (b.isWebGPUBackend) {
    const i = b.device?.adapterInfo;
    return `WebGPU, ${i?.description || [i?.vendor, i?.architecture].filter(Boolean).join(' ') || 'placa não indicada'}`;
  }
  const x = b.gl?.getExtension('WEBGL_debug_renderer_info');
  return `WebGL 2, ${x ? String(b.gl!.getParameter(x.UNMASKED_RENDERER_WEBGL)) : 'placa não indicada'}`;
}

/** Medidor de fluidez (F3 ou Opções > Imagem). Conta só a conduzir e guarda o resultado na pausa. */
export class Meter {
  readonly stats = new FrameStats();
  private readonly el = document.createElement('div');
  private readonly card: string;
  private wait = 0;

  constructor(r: WebGPURenderer) {
    this.card = card(r);
    this.el.id = 'medidor';
    this.el.hidden = true;
    document.body.append(this.el);
  }

  set on(v: boolean) {
    this.el.hidden = !v;
    this.stats.reset();
    this.el.textContent = v ? 'Fluidez: a medir quando conduzires' : '';
  }

  tick(dt: number, scale: number, quality: string) {
    if (this.el.hidden) return;
    const s = this.stats;
    s.add(dt);
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.5;
    const f = (v: number) => v.toFixed(0);
    this.el.innerHTML = `<b>${f(s.now)}</b> imagens por segundo<br>média ${f(s.mean)}, 1 % mais lento ${f(s.low)} (${f(s.seconds)} s)<br>resolução ${f(scale * 100)} %, qualidade ${quality.toLowerCase()}<br><small></small>`;
    this.el.lastElementChild!.textContent = this.card;
  }
}
