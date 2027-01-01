import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Assets {
  /** Cor (rgb, média 0,25 linear) e altura (a) das cinco camadas do chão da região. */
  groundColor: THREE.Texture;
  /** Normal (rg), rugosidade (b) e oclusão (a). */
  groundRelief: THREE.Texture;
  dust: [THREE.Texture, THREE.Texture];
  props: GLTF;
  flora: GLTF;
  /** Modelos de veículos já lidos, por classe. */
  cars: Map<string, GLTF>;
  /** Lê o modelo de uma classe na primeira vez que é preciso. */
  useCar(id: string): Promise<void>;
  /** Troca as camadas do chão pelas da região; só descarrega as que ainda faltam. */
  useGround(layers: number[]): Promise<void>;
  /** Paredes e telhados das aldeias: cor com altura, e relevo. Camadas: taipa, taipa com pedra, cal, telha. */
  walls: readonly [THREE.Texture, THREE.Texture] | null;
  /** Lê as paredes na primeira etapa que tem casas. */
  useWalls(): Promise<void>;
}

/** Na versão de ficheiro único, os recursos vêm embutidos na página. */
const packed = (globalThis as { __recursos?: Record<string, string> }).__recursos;
export function assetUrl(path: string, type = ''): string {
  const b = packed?.[path];
  if (!b) return `./${path}`;
  const s = atob(b), d = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i);
  return URL.createObjectURL(new Blob([d], { type }));
}

const pictures = new Map<string, string>();
/** Endereço de uma imagem da interface, sempre o mesmo. */
export function pictureUrl(path: string): string {
  let u = pictures.get(path);
  if (!u) pictures.set(path, (u = assetUrl(path, 'image/webp')));
  return u;
}

/** Junta texturas comprimidas iguais num só conjunto de camadas. */
function stack(list: THREE.CompressedTexture[], color: boolean): THREE.Texture {
  const a = list[0], mips = a.mipmaps!.map((m, i) => {
    const size = m.data.byteLength, data = new Uint8Array(size * list.length);
    list.forEach((t, k) => {
      const d = t.mipmaps![i].data;
      data.set(new Uint8Array(d.buffer as ArrayBuffer, d.byteOffset, d.byteLength), size * k);
    });
    return { data, width: m.width, height: m.height };
  });
  const t = new THREE.CompressedArrayTexture(mips as never, a.image.width, a.image.height, list.length, a.format as THREE.CompressedPixelFormat, a.type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export async function loadAssets(renderer: WebGPURenderer, progress: (k: number) => void): Promise<Assets> {
  let done = 0;
  const total = 14, step = <V>(p: Promise<V>) => p.then((v) => (progress(++done / total), v));
  const man = new THREE.LoadingManager();
  if (packed) man.setURLModifier((u) => (u.startsWith('blob:') || u.startsWith('data:') ? u : assetUrl(u.includes('basis_') ? u.slice(u.lastIndexOf('/') + 1) : u.replace(/^\.\//, ''))));
  const ktx = new KTX2Loader(man).setWorkerLimit(4).detectSupport(renderer as never);
  const tex = (n: string) => step(ktx.loadAsync(`./texturas/${n}.ktx2`) as Promise<THREE.CompressedTexture>);
  const gltf = new GLTFLoader(man).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  // camadas já lidas, por número: partilhadas entre regiões
  const layers = new Map<number, Promise<[THREE.CompressedTexture, THREE.CompressedTexture]>>();
  const layer = (i: number) => {
    let l = layers.get(i);
    if (!l) {
      l = Promise.all([tex(`cor${i}`), tex(`rel${i}`)]);
      l.catch(() => layers.delete(i)); // sem rede: volta a tentar na etapa seguinte
      layers.set(i, l);
    }
    return l;
  };
  const ground = async (set: number[]) => {
    const l = await Promise.all(set.map(layer));
    return [stack(l.map((q) => q[0]), true), stack(l.map((q) => q[1]), false)] as const;
  };
  let current = [0, 1, 2, 3, 4];
  const [[cor, rel], po, props, flora] = await Promise.all([
    ground(current),
    Promise.all([tex('po_a'), tex('po_b')]),
    step(gltf.loadAsync('./models/cenario.glb')),
    step(gltf.loadAsync('./models/vegetacao.glb')),
  ]);
  const out: Assets = {
    groundColor: cor, groundRelief: rel, dust: po as Assets['dust'], props, flora, cars: new Map(), walls: null,
    async useWalls() {
      if (out.walls) return;
      const [c, r] = await Promise.all(['corp', 'relp'].map((n) => Promise.all([0, 1, 2, 3].map((i) => tex(`${n}${i}`)))));
      out.walls = [stack(c, true), stack(r, false)];
    },
    async useCar(id) {
      if (!out.cars.has(id)) out.cars.set(id, await gltf.loadAsync(`./models/${id}/vehicle.glb`));
    },
    async useGround(set) {
      if (set.join() === current.join()) return;
      const [c, r] = await ground(set);
      out.groundColor.dispose();
      out.groundRelief.dispose();
      out.groundColor = c;
      out.groundRelief = r;
      current = [...set];
    },
  };
  return out;
}
