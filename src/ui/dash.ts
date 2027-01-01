import type { Damage } from '../vehicle/damage';

export const FACE = '"Segoe UI", "Noto Sans", "Open Sans", Roboto, "Helvetica Neue", Arial, sans-serif';
export const YELLOW = '#ffdf1b', RED = '#ff3b2f', GREEN = '#2fdc6c';
const AMBER = '#ffab1f', DIM = 'rgb(255 255 255 / 0.3)';

export interface DashData {
  kmh: number;
  gear: string;
  rpm: number;
  redline: number;
  throttle: number;
  brake: number;
  /** Conta-quilómetros total e desde a última nota (m); null em circuito. */
  odo: number | null;
  part: number;
  wp: string;
  penalty: number;
  temp: number;
  /** Pressão dos pneus: 0 baixa, 1 média, 2 alta. */
  pressure: number;
  ground: string;
  soft: boolean;
}

/** Cor de um aviso conforme o estrago. */
const tone = (v: number) => (v > 0.75 ? RED : v > 0.4 ? AMBER : v > 0.12 ? '#fff' : DIM);
const km = (m: number) => (Math.max(0, m) / 1000).toFixed(2).replace('.', ',');

/** Painel do carro, em baixo ao centro: distâncias, velocidade, mudança, avisos e manómetros num só desenho. */
export class Dash {
  private x: CanvasRenderingContext2D;
  private key = '';
  private wide = true;

  constructor(private c: HTMLCanvasElement) {
    this.x = c.getContext('2d')!;
    this.compact = false;
  }

  /** Versão estreita, sem avisos laterais, para caber entre os comandos táteis. */
  set compact(v: boolean) {
    this.wide = !v;
    this.c.width = v ? 720 : 1280;
    this.c.height = 224;
    this.key = '';
  }

  draw(d: DashData, dmg: Damage | null) {
    const parts = dmg ? [dmg.parts.suspensao, dmg.parts.motor, dmg.parts.direcao, 1 - Math.min(...dmg.tyres)] : [0, 0, 0, 0];
    const f = Math.min(1, d.rpm / (d.redline * 1.05)), lit = Math.round(f * 54);
    const key = [d.kmh, d.gear, lit, Math.round(d.throttle * 20), Math.round(d.brake * 20), d.odo === null ? '' : Math.round(d.odo / 10), Math.round(d.part / 10), d.wp, d.penalty, Math.round(d.temp), d.pressure, d.ground, d.soft, parts.map((p) => p.toFixed(1)).join(), dmg?.spares].join('|');
    if (key === this.key) return;
    this.key = key;
    const x = this.x, W = this.c.width, H = this.c.height, mid = W / 2, L = mid - 226, R = mid + 226;
    x.clearRect(0, 0, W, H);
    // fundo que se desfaz para os lados
    const bg = x.createLinearGradient(0, 0, W, 0);
    const edge = this.wide ? 0.1 : 0;
    bg.addColorStop(0, 'rgb(20 23 26 / 0)');
    bg.addColorStop(edge + 0.06, 'rgb(20 23 26 / 0.5)');
    bg.addColorStop(0.5, 'rgb(20 23 26 / 0.64)');
    bg.addColorStop(0.94 - edge, 'rgb(20 23 26 / 0.5)');
    bg.addColorStop(1, 'rgb(20 23 26 / 0)');
    x.fillStyle = bg;
    x.fillRect(0, 34, W, H - 38);
    // rotação em traços: branco, amarelo perto da troca, vermelho no limite
    for (let i = 0; i < 54; i++) {
      const q = i / 54;
      x.fillStyle = i < lit ? (q > 0.93 ? RED : q > 0.83 ? YELLOW : '#fff') : q > 0.93 ? 'rgb(255 59 47 / 0.45)' : 'rgb(255 255 255 / 0.24)';
      x.fillRect(L + i * (452 / 54), 8, 5.4, 15);
    }
    // travão e acelerador dos dois lados
    for (const [px, v, c] of [[L - 14, d.brake, RED], [R + 4, d.throttle, '#fff']] as const) {
      x.fillStyle = 'rgb(255 255 255 / 0.2)';
      x.fillRect(px, 38, 10, H - 52);
      x.fillStyle = c;
      x.fillRect(px, 38 + (H - 52) * (1 - v), 10, (H - 52) * v);
    }
    const text = (t: string, px: number, py: number, size: number, color = '#fff', align: CanvasTextAlign = 'left', w = 700) => {
      x.font = `${w} ${size}px ${FACE}`;
      x.textAlign = align;
      x.fillStyle = color;
      x.fillText(t, px, py);
    };
    x.textBaseline = 'alphabetic';
    x.shadowColor = 'rgb(0 0 0 / 0.6)';
    x.shadowBlur = 5;
    const soft = 'rgb(255 255 255 / 0.72)';
    if (d.odo !== null) {
      text('TOTAL KM', L + 10, 64, 18, soft);
      text(km(d.odo), L + 10, 98, 34);
      text('PARCIAL', L + 10, 142, 18, soft);
      text(km(d.part), L + 10, 176, 34);
      text('WP', R - 10, 64, 18, soft, 'right');
      text(d.wp, R - 10, 98, d.wp.length > 4 ? 26 : 34, '#fff', 'right');
      text('PENAL.', R - 10, 142, 18, soft, 'right');
      text(d.penalty ? `+${d.penalty}` : '0', R - 10, 176, d.penalty > 99 ? 26 : 34, d.penalty ? YELLOW : '#fff', 'right');
    }
    text(String(d.kmh), mid + 8, 122, 62, '#fff', 'right', 800);
    text('KM/H', mid + 8, 154, 21, soft, 'right');
    x.fillStyle = 'rgb(255 255 255 / 0.75)';
    x.fillRect(mid + 21, 58, 4, 116);
    text(d.gear, mid + 74, 165, 128, '#fff', 'center', 800);
    if (this.wide) {
      // o que o carro tem partido: suspensão, motor, direção, pneus
      parts.forEach((p, i) => this.icon(i, L - 128 + (i % 2) * 66, 78 + Math.floor(i / 2) * 72, tone(p)));
      if (dmg) text(`${dmg.spares} supl.`, L - 176, 156, 19, dmg.spares ? soft : RED, 'right');
      // temperatura do motor e pressão dos pneus
      const gx = R + 84, hot = Math.min(1, Math.max(0, (d.temp - 60) / 65));
      x.lineWidth = 7;
      for (const [a, b, c] of [[0, 0.72, '#fff'], [0.74, 1, RED]] as const) {
        x.strokeStyle = c;
        x.beginPath();
        x.arc(gx, 102, 42, Math.PI * (1.08 + a * 0.84), Math.PI * (1.08 + b * 0.84));
        x.stroke();
      }
      const a = Math.PI * (1.08 + hot * 0.84);
      x.strokeStyle = hot > 0.72 ? RED : YELLOW;
      x.beginPath();
      x.moveTo(gx, 102);
      x.lineTo(gx + Math.cos(a) * 34, 102 + Math.sin(a) * 34);
      x.stroke();
      text('F', gx - 58, 110, 18, soft, 'center');
      text('Q', gx + 58, 110, 18, hot > 0.72 ? RED : soft, 'center');
      text('MOTOR', gx, 128, 16, soft, 'center');
      for (let i = 0; i < 3; i++) {
        x.fillStyle = i <= d.pressure ? '#fff' : DIM;
        x.fillRect(gx - 44 + i * 31, 146, 26, 9);
      }
      text('PNEUS', gx, 176, 16, soft, 'center');
    }
    text(d.ground.toUpperCase(), mid, 205, 20, d.soft ? YELLOW : 'rgb(255 255 255 / 0.85)', 'center');
    x.shadowBlur = 0;
  }

  /** Avisos desenhados num quadrado de 44, com o centro em (cx, cy). */
  private icon(i: number, cx: number, cy: number, c: string) {
    const x = this.x;
    x.save();
    x.translate(cx, cy);
    x.strokeStyle = x.fillStyle = c;
    x.lineWidth = 4;
    x.lineJoin = x.lineCap = 'round';
    x.beginPath();
    if (i === 0) {
      // mola e amortecedor
      x.moveTo(0, -22);
      for (let k = 0; k < 5; k++) x.lineTo(k % 2 ? 11 : -11, -14 + k * 7);
      x.lineTo(0, 22);
      x.moveTo(-12, -22);
      x.lineTo(12, -22);
      x.moveTo(-12, 22);
      x.lineTo(12, 22);
      x.stroke();
    } else if (i === 1) {
      x.moveTo(-14, -8);
      for (const [a, b] of [[-5, -8], [-5, -15], [7, -15], [7, -8], [14, -8], [14, -1], [21, -1], [21, 12], [14, 12], [14, 16], [-9, 16], [-14, 10]]) x.lineTo(a, b);
      x.closePath();
      x.moveTo(-21, -5);
      x.lineTo(-21, 9);
      x.moveTo(-21, 2);
      x.lineTo(-14, 2);
      x.stroke();
    } else if (i === 2) {
      x.arc(0, 0, 20, 0, 7);
      x.moveTo(6, 0);
      x.arc(0, 0, 6, 0, 7);
      for (const a of [Math.PI / 2, Math.PI * 1.08, -Math.PI * 0.08]) {
        x.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        x.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
      }
      x.stroke();
    } else {
      x.arc(0, 0, 20, 0, 7);
      x.moveTo(10, 0);
      x.arc(0, 0, 10, 0, 7);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        x.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
        x.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
      }
      x.stroke();
    }
    x.restore();
  }
}
