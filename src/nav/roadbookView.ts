import type { Track } from '../world/track';
import type { Navigator } from './navigator';
import { noteText, type Note } from './notes';

const INK = '#16130f', PAPER = '#fbf7ec', MARK = '#ffd834', RED = '#cf2f12';
const FONT = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif';
export const RB_W = 720, RB_H = 860;
const HEAD = 116, ROW = 248;

type Line = [number, number][];
export interface Tulip { main: Line; side: Line[] }

/** Desenho do cruzamento a partir da pista gerada: entrada em baixo, saída com seta. */
export function makeTulip(track: Track, n: Note): Tulip {
  const R = 62, a = track.pointAt(n.s - 40), c = track.pointAt(n.s);
  // roda para que o rumo de chegada aponte para cima
  const rot = (x: number, z: number): [number, number] => {
    const rx = x - c.x, rz = z - c.z;
    return [(rx * -a.dz + rz * a.dx) / R, (rx * a.dx + rz * a.dz) / R];
  };
  const main: Line = [];
  for (let d = -R; d <= R; d += 6) {
    const s = n.s + d;
    if (s < 0 || s > track.length) continue;
    const p = track.pointAt(s);
    main.push(rot(p.x, p.z));
  }
  const side = n.branches.map((b) => {
    const l: Line = [];
    for (let d = 0; d <= R * 0.86; d += 6) {
      const p = b.pointAt(d);
      l.push(rot(p.x, p.z));
    }
    return l;
  });
  return { main, side };
}

export class RoadbookView {
  readonly canvas: HTMLCanvasElement;
  private x: CanvasRenderingContext2D;
  private tulips: Tulip[];
  private key = '';
  private headKey = '';

  constructor(track: Track, private nav: Navigator, canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.width = RB_W;
    canvas.height = RB_H;
    this.x = canvas.getContext('2d')!;
    this.tulips = nav.notes.map((n) => makeTulip(track, n));
  }

  /** Redesenha só o que mudou; devolve true se mexeu no papel. */
  draw(wpState: string[]): boolean {
    const { nav, x } = this;
    const head = `${Math.floor(nav.odo / 10)}|${Math.max(-99, Math.floor(nav.toNext / 10))}`;
    const key = `${nav.index}|${wpState.join('')}`;
    if (head === this.headKey && key === this.key) return false;
    if (key !== this.key) {
      this.key = key;
      x.fillStyle = PAPER;
      x.fillRect(0, HEAD, RB_W, RB_H - HEAD);
      for (let i = 0; i < 3; i++) {
        const k = nav.index + i;
        if (k < nav.notes.length) this.row(k, HEAD + i * ROW, i === 0, wpState);
      }
      x.fillStyle = INK;
      for (let i = 0; i <= 3; i++) x.fillRect(0, HEAD + i * ROW - 3, RB_W, 6);
      x.fillRect(190, HEAD, 5, 3 * ROW);
      x.fillRect(462, HEAD, 5, 3 * ROW);
    }
    this.headKey = head;
    x.fillStyle = INK;
    x.fillRect(0, 0, RB_W, HEAD - 3);
    x.fillStyle = PAPER;
    x.textBaseline = 'middle';
    x.textAlign = 'left';
    x.font = `900 88px ${FONT}`;
    x.fillText((nav.odo / 1000).toFixed(2).replace('.', ','), 24, 62);
    x.font = `700 32px ${FONT}`;
    x.fillText('km', 212, 76);
    x.textAlign = 'right';
    const left = Math.round(nav.toNext / 10) * 10;
    x.fillStyle = left < 60 ? MARK : PAPER;
    x.font = `900 80px ${FONT}`;
    x.fillText(`${left} m`, RB_W - 24, 62);
    return true;
  }

  private row(k: number, y: number, current: boolean, wpState: string[]) {
    const x = this.x, n = this.nav.notes[k], prev = this.nav.notes[k - 1];
    if (current) {
      x.fillStyle = MARK;
      x.fillRect(0, y, 190, ROW);
    }
    x.fillStyle = INK;
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    x.font = `900 68px ${FONT}`;
    x.fillText((n.s / 1000).toFixed(2).replace('.', ','), 96, y + 70);
    if (prev) {
      x.strokeStyle = INK;
      x.lineWidth = 5;
      x.strokeRect(22, y + 128, 148, 62);
      x.font = `700 46px ${FONT}`;
      x.fillText(((n.s - prev.s) / 1000).toFixed(2).replace('.', ','), 96, y + 161);
    }
    x.font = `400 26px ${FONT}`;
    x.fillText(String(k), 96, y + 220);
    this.tulip(n, this.tulips[k], 328, y + ROW / 2);

    x.textAlign = 'left';
    const showCap = n.kind === 'cruzamento' || n.kind === 'rumo' || n.kind === 'partida';
    if (showCap) {
      x.fillStyle = INK;
      x.font = `700 30px ${FONT}`;
      x.fillText('CAP', 486, y + 42);
      x.font = `900 62px ${FONT}`;
      x.fillText(`${String(n.cap).padStart(3, '0')}°`, 556, y + 48);
    }
    if (n.danger) {
      x.fillStyle = RED;
      x.font = `900 ${showCap ? 84 : 120}px ${FONT}`;
      x.fillText('!'.repeat(n.danger), 486, y + (showCap ? 130 : 84));
    }
    if (n.limit) {
      x.strokeStyle = RED;
      x.lineWidth = 13;
      x.beginPath();
      x.arc(590, y + 92, 62, 0, 7);
      x.stroke();
      x.fillStyle = INK;
      x.textAlign = 'center';
      x.font = `900 66px ${FONT}`;
      x.fillText(String(n.limit), 590, y + 96);
      x.textAlign = 'left';
    }
    if (n.wp) {
      const st = wpState[n.wp - 1];
      x.fillStyle = st === 'validado' ? INK : st === 'falhado' ? RED : PAPER;
      x.strokeStyle = INK;
      x.lineWidth = 5;
      x.beginPath();
      x.arc(660, y + 134, 36, 0, 7);
      x.fill();
      x.stroke();
      x.fillStyle = st === 'porValidar' ? INK : PAPER;
      x.textAlign = 'center';
      x.font = `900 30px ${FONT}`;
      x.fillText(`W${n.wp}`, 660, y + 136);
      x.textAlign = 'left';
    }
    x.fillStyle = INK;
    x.font = `700 32px ${FONT}`;
    const words = noteText(n).split(' '), lines = [''];
    for (const w of words) {
      const t = `${lines[lines.length - 1]} ${w}`.trim();
      if (x.measureText(t).width > 222) lines.push(w);
      else lines[lines.length - 1] = t;
    }
    lines.slice(0, 2).forEach((l, i) => x.fillText(l, 486, y + (lines.length > 1 ? 192 : 208) + i * 34));
  }

  private tulip(n: Note, t: Tulip, cx: number, cy: number) {
    const x = this.x, K = 94;
    const path = (l: Line) => {
      x.beginPath();
      l.forEach(([a, b], i) => (i ? x.lineTo(cx + a * K, cy - b * K) : x.moveTo(cx + a * K, cy - b * K)));
      x.stroke();
    };
    x.strokeStyle = INK;
    x.fillStyle = INK;
    x.lineJoin = 'round';
    x.lineCap = 'butt';
    x.lineWidth = 6;
    t.side.forEach(path);
    x.lineWidth = 13;
    x.setLineDash(n.offroad ? [20, 13] : []);
    path(t.main);
    x.setLineDash([]);
    const m = t.main, e = m[m.length - 1], f = m[Math.max(0, m.length - 4)];
    if (n.kind === 'chegada') {
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(cx - 60 + i * 20, cy - 36 + j * 20, 20, 20);
      x.lineWidth = 4;
      x.strokeRect(cx - 60, cy - 36, 120, 40);
    } else {
      const a = Math.atan2(-(e[1] - f[1]), e[0] - f[0]), ex = cx + e[0] * K, ey = cy - e[1] * K;
      x.beginPath();
      for (const [r, d] of [[24, 0], [26, 2.45], [26, -2.45]]) x.lineTo(ex + Math.cos(a + d) * r, ey + Math.sin(a + d) * r);
      x.fill();
    }
    if (n.kind !== 'partida') {
      x.beginPath();
      x.arc(cx + m[0][0] * K, cy - m[0][1] * K, 14, 0, 7);
      x.fill();
    }
    if (n.hazard) this.hazard(n, cx, cy);
  }

  private hazard(n: Note, cx: number, cy: number) {
    const x = this.x;
    x.lineWidth = 9;
    x.strokeStyle = RED;
    const wave = (y: number) => {
      x.beginPath();
      for (let i = -44; i <= 44; i += 4) x.lineTo(cx + i, y + Math.sin(i / 9) * 7);
      x.stroke();
    };
    x.beginPath();
    if (n.hazard === 'vala') x.arc(cx, cy - 22, 40, 0.45, Math.PI - 0.45);
    else if (n.hazard === 'lomba') x.arc(cx, cy + 22, 40, Math.PI + 0.45, -0.45);
    else if (n.hazard === 'duna') {
      x.moveTo(cx - 46, cy + 18);
      x.quadraticCurveTo(cx - 4, cy + 8, cx + 14, cy - 22);
      x.lineTo(cx + 44, cy + 18);
    } else if (n.hazard === 'pedras')
      for (const [a, b] of [[-32, 6], [0, -10], [30, 8]]) {
        x.moveTo(cx + a + 11, cy + b);
        x.arc(cx + a, cy + b, 11, 0, 7);
      }
    if (n.hazard === 'oued' || n.hazard === 'agua') {
      if (n.hazard === 'agua') x.strokeStyle = '#1f6f9c';
      wave(cy - 11);
      wave(cy + 11);
    } else x.stroke();
  }
}
