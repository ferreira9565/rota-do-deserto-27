"""Descarrega as texturas CC0 da Poly Haven e empacota-as para o terreno; gera também o pó.
Uso: python recursos.py <pasta de trabalho> [terreno|paredes|po] [primeira camada]      (precisa de numpy, scipy e pillow)
Saída em PNG; `ktx2.mjs` comprime-os para public/texturas."""
import io, json, os, sys, urllib.request as u
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
# cada região escolhe cinco destas, por número (`GROUND_SETS` em src/world/palette.ts)
LAYERS = ['rocky_trail', 'rock_face_03', 'gravelly_sand', 'sand_02', 'dry_ground_rocks',
          'red_dirt_mud_01', 'rock_ground', 'gray_rocks', 'red_mud_stones', 'coast_sand_01', 'forrest_ground_01']
# paredes e telhados das aldeias: taipa, taipa com pedra, cal, telha
WALLS = ['rough_plaster_broken', 'plaster_stone_wall_01', 'white_rough_plaster', 'clay_roof_tiles_02']
N = 1024
FIRST = int(sys.argv[3]) if len(sys.argv) > 3 else 0

def get(url):
    return u.urlopen(u.Request(url, headers={'User-Agent': 'curl/8'}), timeout=90).read()

def maps(name):
    f = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
    def one(*keys):
        k = next((q for q in f for w in keys if q.lower().startswith(w)), None)
        if not k: return None
        im = Image.open(io.BytesIO(get(f[k]['1k']['jpg']['url'])))
        a = np.asarray(im).astype(np.float32)
        a = a / (65535 if a.max() > 255 else 255)
        return a if a.ndim == 3 else a[..., None].repeat(3, 2)
    return one('diff', 'col'), one('nor_gl'), one('rough'), one('ao'), one('disp')

lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055)
png = lambda a, n: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{n}.png')

def terrain(names=LAYERS, tag='', keep=.8):
    for i, n in enumerate(names):
        if i < FIRST: continue
        col, nor, rough, ao, disp = maps(n)
        c = lin(col[..., :3])
        # tira as manchas largas, que denunciam a repetição, e normaliza o tom: a cor vem da região
        wide = np.stack([gaussian_filter(c[..., k], 150, mode='wrap') for k in range(3)], -1)
        c = c / wide
        grey = c.mean(-1, keepdims=True)
        c = grey + (c - grey) * keep
        h = disp[..., 0] if disp is not None else grey[..., 0]
        h = h - gaussian_filter(h, 120, mode='wrap')
        lo, hi = np.percentile(h, [1, 99])
        h = (h - lo) / (hi - lo)
        o = ao[..., 0] if ao is not None else np.clip(.6 + h * .5, 0, 1)
        png(np.dstack([srgb(c * .25), h]), f'cor{tag}{i}')
        png(np.dstack([nor[..., 0], nor[..., 1], rough[..., 0], o]), f'rel{tag}{i}')
        print(n, 'contraste', grey.std().round(3))

def noise3(n, cells, rng):
    g = rng.random((cells + 1,) * 3)
    return zoom(g, n / (cells + 1), order=3, mode='nearest', grid_mode=True)

def dust():
    """Atlas 4x4 de nuvens de pó, com a luz vinda de seis lados calculada por marcha no volume."""
    S, G = 128, 256
    A, B = np.zeros((4 * G, 4 * G, 4)), np.zeros((4 * G, 4 * G, 4))
    ax = np.linspace(-1, 1, S)
    X, Y, Z = np.meshgrid(ax, ax, ax, indexing='ij')
    for v in range(16):
        rng = np.random.default_rng(100 + v)
        f = sum(noise3(S, c, rng) * w for c, w in ((3, .5), (7, .28), (15, .16), (31, .1))) / 1.04
        r = np.sqrt(X ** 2 + (Y * 1.08) ** 2 + Z ** 2)
        d = np.clip((f - .5) * 3.2 + (1 - r * 1.3) * 2.4 + .1, 0, 1) * np.clip((.97 - r) * 6, 0, 1)
        t = d * 9 / S * 2
        def light(axis, flip):
            q = np.flip(t, axis) if flip else t
            s = np.exp(-(np.cumsum(q, axis) - q) * .8)
            return np.flip(s, axis) if flip else s
        front = np.exp(-(np.flip(np.cumsum(np.flip(t, 2), 2), 2) - t))
        w = front * (1 - np.exp(-t))
        a = w.sum(2)
        side = lambda ax_, fl: (light(ax_, fl) * w).sum(2) / np.maximum(a, 1e-4)
        put = lambda m: zoom(np.flip(m.T, 0), 2, order=1)
        y, x = v // 4 * G, v % 4 * G
        for M, c in ((A, (side(0, True), side(1, True), side(2, True))), (B, (side(0, False), side(1, False), side(2, False)))):
            for k in range(3): M[y:y + G, x:x + G, k] = put(c[k])
            M[y:y + G, x:x + G, 3] = put(a)
    png(A, 'po_a')
    png(B, 'po_b')

if len(sys.argv) < 3 or sys.argv[2] == 'terreno': terrain()
if len(sys.argv) < 3 or sys.argv[2] == 'po': dust()
if len(sys.argv) < 3 or sys.argv[2] == 'paredes': terrain(WALLS, 'p', 1)
