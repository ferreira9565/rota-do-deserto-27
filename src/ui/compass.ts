import { angleDiff } from '../nav/notes';
import { $ } from './hud';

const PTS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
const FONT = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif';
let last = -1;

/** Fita de bússola: ±62° à volta do rumo atual, a desvanecer para os lados. */
export function drawCompass(heading: number) {
  const h = Math.round(heading * 2) / 2;
  if (h === last) return;
  last = h;
  const c = $<HTMLCanvasElement>('bussola'), x = c.getContext('2d')!, W = c.width;
  x.clearRect(0, 0, W, c.height);
  x.textAlign = 'center';
  x.font = `700 32px ${FONT}`;
  for (let a = 0; a < 360; a += 5) {
    const d = angleDiff(a, h);
    if (Math.abs(d) > 62) continue;
    const px = W / 2 + d * 4.4, big = a % 45 === 0;
    x.fillStyle = `rgb(255 255 255 / ${(1 - (Math.abs(d) / 62) ** 2) * (big ? 1 : 0.7)})`;
    if (big) x.fillText(PTS[a], px, 68);
    x.fillRect(px - 1.5, 4, 3, big ? 26 : a % 15 === 0 ? 18 : 9);
  }
  x.fillStyle = '#ffd834';
  x.beginPath();
  x.moveTo(W / 2 - 9, 0);
  x.lineTo(W / 2 + 9, 0);
  x.lineTo(W / 2, 15);
  x.fill();
}

let dial = '';
/** Conta-rotações em arco: escala até ao limite, zona vermelha e ponteiro que enche. */
export function drawTacho(rpm: number, redline: number) {
  const top = Math.ceil((redline * 1.06) / 500) * 500, f = Math.min(1, rpm / top), id = `${top}|${Math.round(f * 220)}`;
  if (id === dial) return;
  dial = id;
  const c = $<HTMLCanvasElement>('contarot'), x = c.getContext('2d')!, C = 210, R = 184, A0 = Math.PI * 0.78, A1 = Math.PI * 2.22, at = (q: number) => A0 + (A1 - A0) * q, red = redline / top;
  x.clearRect(0, 0, 420, 420);
  const arc = (a: number, b: number, w: number, color: string, r = R) => {
    x.beginPath();
    x.arc(C, C, r, at(a), at(b));
    x.lineWidth = w;
    x.strokeStyle = color;
    x.stroke();
  };
  arc(0, 1, 16, 'rgb(255 255 255 / 0.16)');
  arc(red, 1, 16, 'rgb(226 64 32 / 0.75)');
  arc(0, f, 16, f > red * 0.97 ? '#ff4a24' : f > red * 0.86 ? '#ffd834' : '#ffffff');
  const each = top > 4000 ? 1000 : 500;
  x.font = `700 26px ${FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let r = 0; r <= top; r += each / 2) {
    const q = at(r / top), whole = r % each === 0, k = whole ? 22 : 11, cs = Math.cos(q), sn = Math.sin(q);
    x.strokeStyle = x.fillStyle = r >= redline ? '#ff6a48' : 'rgb(255 255 255 / 0.9)';
    x.lineWidth = whole ? 4 : 2.5;
    x.beginPath();
    x.moveTo(C + cs * 172, C + sn * 172);
    x.lineTo(C + cs * (172 - k), C + sn * (172 - k));
    x.stroke();
    if (whole && (top <= 8000 || r % 2000 === 0)) x.fillText(String(top > 4000 ? r / 1000 : r / 100), C + cs * 130, C + sn * 130);
  }
}
