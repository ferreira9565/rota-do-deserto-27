import type { Navigator } from '../nav/navigator';
import type { Note } from '../nav/notes';
import { makeTulip, type Tulip } from '../nav/roadbookView';
import type { Track } from '../world/track';
import { FACE, GREEN, RED, YELLOW } from './dash';

const W = 840, H = 268, BIG = 112, GAP = 26, SMALL = 62;
type Tile = { c: string; draw: (x: CanvasRenderingContext2D, n: Note, t: Tulip) => void };

/** As notas do roadbook em pictogramas: a que vem a seguir em grande, a outra em pequeno por baixo. */
export class NoteTiles {
  private x: CanvasRenderingContext2D;
  private tulips: Tulip[];
  private key = '';

  constructor(c: HTMLCanvasElement, track: Track, private nav: Navigator) {
    c.width = W;
    c.height = H;
    this.x = c.getContext('2d')!;
    this.tulips = nav.notes.map((n) => makeTulip(track, n));
  }

  draw() {
    const { nav, x } = this, i = Math.min(nav.index, nav.notes.length - 1), key = String(i);
    if (key === this.key) return;
    this.key = key;
    x.clearRect(0, 0, W, H);
    this.row(i, W / 2, 4, BIG);
    const next = nav.notes[i + 1];
    if (!next) return;
    const d = Math.round((next.s - nav.notes[i].s) / 10) * 10;
    x.globalAlpha = 0.86;
    this.row(i + 1, W / 2, 190, SMALL, d < 1000 ? `+${d} m` : `+${(d / 1000).toFixed(1).replace('.', ',')} km`);
    x.globalAlpha = 1;
  }

  private tiles(n: Note): Tile[] {
    const word = (t: string): Tile['draw'] => (x) => {
      x.font = `800 ${t.length > 3 ? 32 : 38}px ${FACE}`;
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(t, 0, 3);
    };
    const out: Tile[] = [];
    if (n.kind === 'partida') out.push({ c: YELLOW, draw: word('PART') });
    else if (n.kind === 'chegada') out.push({ c: YELLOW, draw: flag });
    else if (n.wp) out.push({ c: YELLOW, draw: word(`WP${n.wp}`) });
    if (n.kind !== 'chegada') out.push({ c: GREEN, draw: (x, q, t) => arrow(x, q, t) });
    if (n.danger) out.push({ c: RED, draw: (x) => bangs(x, n.danger) });
    if (n.hazard) out.push({ c: RED, draw: (x) => hazard(x, n) });
    if (n.limit) out.push({ c: RED, draw: (x) => limit(x, n.limit!) });
    else if (n.kind === 'fz') out.push({ c: GREEN, draw: word('FIM') });
    return out;
  }

  private row(i: number, cx: number, y: number, size: number, label = '') {
    const x = this.x, n = this.nav.notes[i], all = this.tiles(n), k = size / BIG, gap = GAP * k;
    x.font = `700 30px ${FACE}`;
    const head = label ? x.measureText(label).width + 20 : 0, w = head + all.length * size + (all.length - 1) * gap;
    let px = cx - w / 2;
    if (label) {
      x.fillStyle = 'rgb(38 44 50 / 0.82)';
      x.fillRect(px - 12, y + size / 2 - 22, head, 44);
      x.fillStyle = '#fff';
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      x.fillText(label, px - 3, y + size / 2 + 2);
      px += head;
    }
    const turns = n.kind === 'cruzamento' || n.kind === 'rumo' || n.kind === 'partida';
    for (const t of all) {
      x.fillStyle = 'rgb(38 44 50 / 0.85)';
      x.fillRect(px, y, size, size);
      x.strokeStyle = t.c;
      x.lineWidth = 7 * k + 1;
      x.strokeRect(px + x.lineWidth / 2, y + x.lineWidth / 2, size - x.lineWidth, size - x.lineWidth);
      x.save();
      x.beginPath();
      x.rect(px + 5 * k, y + 5 * k, size - 10 * k, size - 10 * k);
      x.clip();
      x.translate(px + size / 2, y + size / 2);
      x.scale(k, k);
      x.lineJoin = 'round';
      x.lineCap = 'butt';
      t.draw(x, n, this.tulips[i]);
      x.restore();
      // rumo a tomar depois da nota, por baixo da seta
      if (t.c === GREEN && turns && !label) {
        x.font = `800 30px ${FACE}`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillStyle = 'rgb(38 44 50 / 0.85)';
        x.fillRect(px - 8, y + size + 6, size + 16, 40);
        x.fillStyle = '#fff';
        x.fillText(`▸ ${String(n.cap).padStart(3, '0')}°`, px + size / 2, y + size + 28);
      }
      px += size + gap;
    }
  }
}

function arrow(x: CanvasRenderingContext2D, n: Note, t: Tulip) {
  const K = 40, path = (l: [number, number][]) => {
    x.beginPath();
    l.forEach(([a, b], i) => (i ? x.lineTo(a * K, -b * K) : x.moveTo(a * K, -b * K)));
    x.stroke();
  };
  x.strokeStyle = 'rgb(255 255 255 / 0.6)';
  x.lineWidth = 5;
  t.side.forEach(path);
  x.strokeStyle = x.fillStyle = GREEN;
  x.lineWidth = 10;
  x.setLineDash(n.offroad ? [11, 7] : []);
  path(t.main);
  x.setLineDash([]);
  const m = t.main, e = m[m.length - 1], f = m[Math.max(0, m.length - 4)], a = Math.atan2(-(e[1] - f[1]), e[0] - f[0]), ex = e[0] * K, ey = -e[1] * K;
  x.beginPath();
  for (const [r, d] of [[13, 0], [18, 2.4], [18, -2.4]]) x.lineTo(ex + Math.cos(a + d) * r, ey + Math.sin(a + d) * r);
  x.fill();
}

function bangs(x: CanvasRenderingContext2D, n: number) {
  x.fillStyle = RED;
  for (let i = 0; i < n; i++) {
    const c = (i - (n - 1) / 2) * 27;
    x.beginPath();
    x.moveTo(c - 8, -36);
    x.lineTo(c + 8, -36);
    x.lineTo(c + 4.5, 12);
    x.lineTo(c - 4.5, 12);
    x.fill();
    x.beginPath();
    x.arc(c, 27, 8, 0, 7);
    x.fill();
  }
}

function hazard(x: CanvasRenderingContext2D, n: Note) {
  const h = n.hazard!;
  x.strokeStyle = x.fillStyle = h === 'agua' ? '#4db8ff' : RED;
  x.lineWidth = 9;
  x.beginPath();
  if (h === 'vala' || h === 'lomba') {
    const s = h === 'vala' ? 1 : -1;
    x.moveTo(-40, -8 * s);
    x.lineTo(-24, -8 * s);
    x.bezierCurveTo(-16, 24 * s, 16, 24 * s, 24, -8 * s);
    x.lineTo(40, -8 * s);
    x.stroke();
  } else if (h === 'duna') {
    x.moveTo(-42, 24);
    x.quadraticCurveTo(-4, 16, 10, -24);
    x.lineTo(42, 24);
    x.stroke();
  } else if (h === 'pedras') {
    for (const [a, b, r] of [[-22, 12, 15], [4, -12, 12], [24, 15, 13]]) {
      x.beginPath();
      for (let i = 0; i < 7; i++) x.lineTo(a + Math.cos(i * 0.9) * r * (i % 2 ? 0.8 : 1.05), b + Math.sin(i * 0.9) * r * (i % 2 ? 1 : 0.85));
      x.fill();
    }
  } else
    for (const y of [-14, 14]) {
      x.beginPath();
      for (let i = -38; i <= 38; i += 3) x.lineTo(i, y + Math.sin(i / 8) * 7);
      x.stroke();
    }
}

function limit(x: CanvasRenderingContext2D, v: number) {
  x.fillStyle = '#fff';
  x.strokeStyle = RED;
  x.lineWidth = 8;
  x.beginPath();
  x.arc(0, 0, 36, 0, 7);
  x.fill();
  x.stroke();
  x.fillStyle = '#16130f';
  x.font = `800 38px ${FACE}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(String(v), 0, 3);
}

function flag(x: CanvasRenderingContext2D) {
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 4; j++) {
      x.fillStyle = (i + j) % 2 ? '#fff' : '#16130f';
      x.fillRect(-35 + i * 14, -28 + j * 14, 14, 14);
    }
}
