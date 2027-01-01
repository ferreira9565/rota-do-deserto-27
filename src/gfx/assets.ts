import * as THREE from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export interface Assets {
  /** Cor (rgb, média 0,25 linear) e altura (a) das cinco camadas do chão. */
  groundColor: THREE.Texture;
  /** Normal (rg), rugosidade (b) e oclusão (a). */
  groundRelief: THREE.Texture;
  dust: [THREE.Texture, THREE.Texture];
  props: GLTF;
  car: GLTF | null;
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
  for (const q of list) q.dispose();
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
  const [cor, rel, po, props, car] = await Promise.all([
    Promise.all([0, 1, 2, 3, 4].map((i) => tex(`cor${i}`))),
    Promise.all([0, 1, 2, 3, 4].map((i) => tex(`rel${i}`))),
    Promise.all([tex('po_a'), tex('po_b')]),
    step(gltf.loadAsync('./models/cenario.glb')),
    step(gltf.loadAsync('./models/ultimate/vehicle.glb').catch(() => null)),
  ]);
  ktx.dispose();
  return { groundColor: stack(cor, true), groundRelief: stack(rel, false), dust: po as Assets['dust'], props, car };
}
